"""배치 작업(batch_job). backend 스케줄러 → ai-api가 행을 넣고, ai-worker가 하나씩 가져간다.

실행 흐름(worker 진입점·공고 처리)은 229다. 여기는 행 넣기·가져가기·끝내기만 둔다.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Any

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb


class BatchJobKind(StrEnum):
    DAILY = "DAILY"  # 정기 배치
    NEAR_DEADLINE = "NEAR_DEADLINE"  # 접수 임박 공고 추가 배치
    REPROCESS = "REPROCESS"  # 재처리


class BatchJobStatus(StrEnum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    DONE = "DONE"
    FAILED = "FAILED"


@dataclass(frozen=True)
class BatchJob:
    batch_job_id: int
    kind: BatchJobKind
    slot_key: str
    status: BatchJobStatus
    requested_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


_COLUMNS = "batch_job_id, kind, slot_key, status, requested_at, started_at, finished_at"
INTERRUPTED_ERROR = "워커가 끊겨 배치를 마치지 못함"


def create_batch_job(conn: psycopg.Connection, kind: BatchJobKind, slot_key: str) -> BatchJob:
    """대기 배치를 하나 넣는다. 같은 `slot_key`가 이미 있으면 새로 넣지 않고 그 행을 돌려준다.

    트리거가 두 번 와도 배치는 한 번만 돈다. 이미 있는 행인지는 `status`·`requested_at`으로 본다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            f"INSERT INTO batch_job (kind, slot_key) VALUES (%s, %s)"
            f" ON CONFLICT (slot_key) DO NOTHING RETURNING {_COLUMNS}",
            (str(kind), slot_key),
        )
        job = cur.fetchone()
        if job is None:
            cur.execute(f"SELECT {_COLUMNS} FROM batch_job WHERE slot_key = %s", (slot_key,))
            job = cur.fetchone()
    assert job is not None
    return _to_batch_job(job)


# 배치 접수를 한 줄로 세우는 트랜잭션 잠금 번호(값 자체는 의미 없음). 권한 없이 쓸 수 있다
_SUBMIT_LOCK_KEY = 294


class BatchJobBusyError(RuntimeError):
    """다른 배치가 대기·실행 중이라 새 배치를 받지 않는다(실패 정책 5절)."""

    def __init__(self, active: BatchJob):
        super().__init__(f"배치 {active.batch_job_id}({active.status})가 진행 중입니다")
        self.active = active


@dataclass(frozen=True)
class BatchJobRequest:
    job: BatchJob
    created: bool  # False면 같은 slot_key의 기존 배치


def create_batch_job_if_idle(
    conn: psycopg.Connection, kind: BatchJobKind, slot_key: str
) -> BatchJobRequest:
    """배치 API 접수(294). 같은 `slot_key`가 있으면 그 행을, 다른 배치가 대기·실행 중이면
    `BatchJobBusyError`를, 아니면 새 대기 배치를 준다.

    접수끼리 확인과 넣기 사이에 끼어들지 않게 트랜잭션 잠금(`pg_advisory_xact_lock`)을 건다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT pg_advisory_xact_lock(%s)", (_SUBMIT_LOCK_KEY,))
        cur.execute(f"SELECT {_COLUMNS} FROM batch_job WHERE slot_key = %s", (slot_key,))
        same = cur.fetchone()
    if same is not None:
        return BatchJobRequest(_to_batch_job(same), created=False)
    active = find_active_batch_job(conn)
    if active is not None:
        raise BatchJobBusyError(active)
    return BatchJobRequest(create_batch_job(conn, kind, slot_key), created=True)


def find_active_batch_job(conn: psycopg.Connection) -> BatchJob | None:
    """대기·실행 중인 배치 중 가장 오래된 것. 없으면 `None`."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            f"SELECT {_COLUMNS} FROM batch_job WHERE status IN ('QUEUED', 'RUNNING')"
            " ORDER BY requested_at, batch_job_id LIMIT 1"
        )
        job = cur.fetchone()
    return None if job is None else _to_batch_job(job)


def start_next_batch_job(conn: psycopg.Connection) -> BatchJob | None:
    """가장 오래된 대기 배치를 실행 중으로 바꿔 가져온다. 없으면 `None`.

    `FOR UPDATE SKIP LOCKED`라 worker가 여러 개 떠도 같은 배치를 두 번 가져가지 않는다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            f"""
            WITH next AS (
                SELECT batch_job_id FROM batch_job
                WHERE status = 'QUEUED'
                ORDER BY requested_at, batch_job_id
                FOR UPDATE SKIP LOCKED
                LIMIT 1
            )
            UPDATE batch_job b SET status = 'RUNNING', started_at = clock_timestamp()
            FROM next WHERE b.batch_job_id = next.batch_job_id
            RETURNING {", ".join(f"b.{c}" for c in _COLUMNS.split(", "))}
            """
        )
        job = cur.fetchone()
    return None if job is None else _to_batch_job(job)


def finish_batch_job(
    conn: psycopg.Connection,
    batch_job_id: int,
    summary: Mapping[str, Any],
    *,
    error: str | None = None,
) -> None:
    """실행 중인 배치를 끝낸다. `error`가 있으면 FAILED(배치 자체 실패), 없으면 DONE.

    공고 일부의 처리 실패는 배치 실패가 아니다. `summary`(처리·실패 공고 수)에 남긴다.
    """
    status = BatchJobStatus.FAILED if error is not None else BatchJobStatus.DONE
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE batch_job SET status = %s, finished_at = clock_timestamp(),"
            " summary_json = %s, error = %s WHERE batch_job_id = %s AND status = 'RUNNING'",
            (str(status), Jsonb(dict(summary)), error, batch_job_id),
        )
        if cur.rowcount != 1:
            raise LookupError(f"실행 중인 배치 {batch_job_id}가 없습니다")


def finish_interrupted_batch_jobs(conn: psycopg.Connection) -> list[int]:
    """워커가 끊겨 실행 중으로 남은 배치를 FAILED로 닫고 그 번호를 돌려준다(391).

    ai-worker가 1개라는 전제다. 시작하는 워커 말고는 배치를 돌리는 프로세스가 없어야 한다. 워커를
    여러 프로세스로 늘리면 돌고 있는 배치까지 닫으므로 이 방식을 바꿔야 한다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            "UPDATE batch_job SET status = 'FAILED', finished_at = clock_timestamp(), error = %s"
            " WHERE status = 'RUNNING' RETURNING batch_job_id",
            (INTERRUPTED_ERROR,),
        )
        return [row["batch_job_id"] for row in cur.fetchall()]


def _to_batch_job(row: Mapping[str, Any]) -> BatchJob:
    return BatchJob(
        batch_job_id=row["batch_job_id"],
        kind=BatchJobKind(row["kind"]),
        slot_key=row["slot_key"],
        status=BatchJobStatus(row["status"]),
        requested_at=row["requested_at"],
        started_at=row["started_at"],
        finished_at=row["finished_at"],
    )

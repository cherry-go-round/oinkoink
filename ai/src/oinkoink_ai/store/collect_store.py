"""수집시도(collect_attempt) 기록. 목록·상세·첨부를 받을 때마다 한 행을 더한다(LH 수집기 279).

실패도 남겨 다음 배치가 다시 시도하고 운영 지표로 본다. 수집 흐름 자체는 `collect/`(279)다.
"""

from __future__ import annotations

from dataclasses import dataclass

import psycopg
from psycopg.rows import tuple_row

from oinkoink_ai.schema.codes import Agency, CollectAttemptResult, CollectTarget


@dataclass(frozen=True)
class CollectAttempt:
    agency: Agency
    target: CollectTarget
    result: CollectAttemptResult
    source_notice_id: str | None = None  # 기관 게시글 식별값. 목록이면 없을 수 있다
    notice_version_id: str | None = None  # 계약 id(NV-…). 판본이 생기기 전 실패면 없다
    source_url: str | None = None  # 인증키 같은 쿼리 비밀값은 지우고 넘긴다
    reason: str | None = None  # FAILED면 필수. 비밀값·개인정보를 넣지 않는다
    attempt_count: int = 1
    batch_job_id: int | None = None


def append_collect_attempt(conn: psycopg.Connection, attempt: CollectAttempt) -> int:
    """수집시도 한 건을 더하고 내부 id를 돌려준다. 없는 공고 버전을 가리키면 `LookupError`."""
    with conn.cursor(row_factory=tuple_row) as cur:
        version_id = None
        if attempt.notice_version_id is not None:
            cur.execute(
                "SELECT notice_version_id FROM notice_version WHERE source_notice_version_id = %s",
                (attempt.notice_version_id,),
            )
            found = cur.fetchone()
            if found is None:
                raise LookupError(f"공고 버전 {attempt.notice_version_id}이 없습니다")
            version_id = found[0]
        cur.execute(
            """
            INSERT INTO collect_attempt (batch_job_id, agency, target, source_notice_id,
                notice_version_id, source_url, result, reason, attempt_count)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING collect_attempt_id
            """,
            (
                attempt.batch_job_id,
                str(attempt.agency),
                str(attempt.target),
                attempt.source_notice_id,
                version_id,
                attempt.source_url,
                str(attempt.result),
                attempt.reason,
                attempt.attempt_count,
            ),
        )
        row = cur.fetchone()
    assert row is not None
    return row[0]

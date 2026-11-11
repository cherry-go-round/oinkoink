"""실제 PostgreSQL에 저장·되읽기(notice_store·jobs·collect_store). `pytest -m db`.

`TEST_DATABASE_URL`이 없으면 건너뛴다(CI에는 DB가 없다). 이름이 `_test`로 끝나는 DB에만 붙고,
처음에 housing 스키마를 지운 뒤 backend 마이그레이션을 다시 적용한다. 각 테스트는 트랜잭션 안에서
돌고 끝에 지연 FK까지 확인한 뒤 되돌린다(`database_url`·`conn` 픽스처는 `tests/conftest.py`).

    docker run -d --name pg-test -p 15432:5432 -e POSTGRES_PASSWORD=test-only-password \\
        -e POSTGRES_DB=oinkoink_test postgres:18.6
    TEST_DATABASE_URL=postgresql://postgres:test-only-password@localhost:15432/oinkoink_test \\
        uv run pytest -m db
"""

import json
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.schema.codes import Agency, CollectAttemptResult, CollectTarget
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.clause_remap import remap_result_clause_ids
from oinkoink_ai.store.collect_store import CollectAttempt, append_collect_attempt
from oinkoink_ai.store.jobs import (
    BatchJobKind,
    BatchJobStatus,
    create_batch_job,
    finish_batch_job,
    start_next_batch_job,
)
from oinkoink_ai.store.notice_store import (
    NoticeRevisionNotFoundError,
    NoticeStoreError,
    get_extraction_result,
    list_clause_hashes,
    save_notice_revision,
)
from oinkoink_ai.store.rows import OBJECT_SPECS

pytestmark = pytest.mark.db

SAMPLES = sorted((Path(__file__).parents[1] / "fixtures" / "extraction_samples").glob("*.json"))
JEJU = next(p for p in SAMPLES if p.stem == "jeju-youth-purchase")


def _load(path: Path) -> ExtractionResult:
    return ExtractionResult.model_validate(json.loads(path.read_text(encoding="utf-8")))


def _count(conn: psycopg.Connection, table: str) -> int:
    return conn.execute(f"SELECT count(*) AS n FROM {table}").fetchone()["n"]


def _with_revision(result: ExtractionResult, revision: int) -> ExtractionResult:
    """같은 원문의 재추출 결과처럼 모든 객체의 차수를 바꾼다(조항은 처음 생긴 차수 그대로)."""
    data = result.model_dump(mode="json")
    for name, rows in data.items():
        if name in ("clause", "document", "change_summary"):
            continue
        for row in rows:
            if "rule_revision" in row:
                row["rule_revision"] = revision
    return ExtractionResult.model_validate(data)


@pytest.mark.parametrize("path", SAMPLES, ids=lambda p: p.stem)
def test_save_and_read_back_sample(conn: psycopg.Connection, path: Path) -> None:
    result = _load(path)
    saved = save_notice_revision(conn, result)

    assert saved.published
    version = conn.execute(
        "SELECT rule_revision FROM notice_version WHERE notice_version_id = %s",
        (saved.notice_version_id,),
    ).fetchone()
    assert version["rule_revision"] == 0
    for spec in OBJECT_SPECS:
        assert _count(conn, spec.table) == len(getattr(result, spec.object_name)), spec.table
    assert _count(conn, "source_evidence") == len(result.clause)

    restored = get_extraction_result(conn, result.notice_version[0].notice_version_id)
    assert restored.model_dump(mode="json") == result.model_dump(mode="json")


def test_new_revision_keeps_previous_rows(conn: psycopg.Connection) -> None:
    first = _load(JEJU)
    version_id = first.notice_version[0].notice_version_id
    save_notice_revision(conn, first)
    second = _with_revision(first, 1)
    save_notice_revision(conn, second)

    assert _count(conn, "assessment_rule") == 2 * len(first.rule)
    assert _count(conn, "source_evidence") == len(first.clause)  # 조항은 다시 넣지 않는다
    assert get_extraction_result(conn, version_id).notice_version[0].rule_revision == 1
    old = get_extraction_result(conn, version_id, rule_revision=0)
    assert old.model_dump(mode="json") == first.model_dump(mode="json")


def test_same_revision_twice_is_rejected(conn: psycopg.Connection) -> None:
    result = _load(JEJU)
    save_notice_revision(conn, result)
    with pytest.raises(NoticeStoreError, match="이미 저장"):
        save_notice_revision(conn, result)


def test_failure_leaves_no_rows(conn: psycopg.Connection) -> None:
    result = _load(JEJU)
    data = result.model_dump(mode="json")
    data["rule"][-1]["apply_track_id"] = "AT-NOT-THERE"
    broken = ExtractionResult.model_validate(data)
    with pytest.raises(NoticeStoreError, match="AT-NOT-THERE"):
        save_notice_revision(conn, broken)
    for table in ("notice", "notice_version", "notice_revision", "assessment_rule"):
        assert _count(conn, table) == 0, table


def test_published_rows_are_immutable(conn: psycopg.Connection) -> None:
    save_notice_revision(conn, _load(JEJU))
    with pytest.raises(psycopg.errors.CheckViolation), conn.transaction():
        conn.execute("UPDATE assessment_rule SET certainty = 'NEEDS_REVIEW'")


def test_changed_clause_text_is_rejected(conn: psycopg.Connection) -> None:
    first = _load(JEJU)
    save_notice_revision(conn, first)
    data = _with_revision(first, 1).model_dump(mode="json")
    data["clause"][0]["text_hash"] = "0" * 64
    with pytest.raises(NoticeStoreError, match="원문이 이전 차수와 다릅니다"):
        save_notice_revision(conn, ExtractionResult.model_validate(data))


def test_changed_clause_text_saves_after_remap(conn: psycopg.Connection) -> None:
    """683: 재추출처럼 저장 전에 DB 조항 해시로 다시 매기면 바뀐 조항만 새 id로 들어간다."""
    first = _load(JEJU)
    version_id = first.notice_version[0].notice_version_id
    save_notice_revision(conn, first)
    hashes = list_clause_hashes(conn, version_id)
    assert hashes == {c.clause_id: c.text_hash for c in first.clause}
    data = _with_revision(first, 1).model_dump(mode="json")
    changed = data["clause"][0]["clause_id"]
    data["clause"][0]["text_hash"] = "0" * 64

    remapped, report = remap_result_clause_ids(
        ExtractionResult.model_validate(data), hashes, revision=1
    )
    save_notice_revision(conn, remapped)

    assert report.mapping == {changed: f"{changed}-n1"}
    assert list_clause_hashes(conn, version_id)[f"{changed}-n1"] == "0" * 64
    assert get_extraction_result(conn, version_id).notice_version[0].rule_revision == 1
    assert list_clause_hashes(conn, "NV-NONE-1") == {}


def test_failed_revision_is_saved_but_not_published(conn: psycopg.Connection) -> None:
    first = _load(JEJU)
    version_id = first.notice_version[0].notice_version_id
    save_notice_revision(conn, first)
    data = _with_revision(first, 1).model_dump(mode="json")
    data["notice_version"][0].update(
        processing_status="FAILED", processing_failure_detail="EXTRACT_FAILED"
    )
    for name in ("rule", "doc_requirement", "schedule_item"):
        data[name] = []
    saved = save_notice_revision(conn, ExtractionResult.model_validate(data))

    assert not saved.published
    assert get_extraction_result(conn, version_id).notice_version[0].rule_revision == 0
    failed = get_extraction_result(conn, version_id, rule_revision=1)
    assert failed.notice_version[0].processing_failure_detail == "EXTRACT_FAILED"


def test_correction_version_and_change_summary(conn: psycopg.Connection) -> None:
    first = _load(JEJU)
    save_notice_revision(conn, first)
    data = first.model_dump(mode="json")
    old_id = data["notice_version"][0]["notice_version_id"]
    new_id = f"{old_id}-R2"

    def rename(value):
        if isinstance(value, dict):
            return {k: rename(v) for k, v in value.items()}
        if isinstance(value, list):
            return [rename(v) for v in value]
        return new_id if value == old_id else value

    data = rename(data)
    data["notice_version"][0].update(
        version_no=2,
        previous_version_id=old_id,
        source_post_key=data["notice_version"][0]["source_post_key"] + "-R2",
        is_revision=True,
        revision_reason="접수기간 연장",
    )
    data["change_summary"] = [
        {
            "change_summary_id": "CS-M08-2",
            "notice_id": data["notice_version"][0]["notice_id"],
            "from_version_id": old_id,
            "to_version_id": new_id,
            "from_rule_revision": 0,
            "to_rule_revision": 0,
            "status": "NOT_COMPUTED",
        }
    ]
    correction = ExtractionResult.model_validate(data)
    save_notice_revision(conn, correction)

    restored = get_extraction_result(conn, new_id)
    assert restored.model_dump(mode="json") == correction.model_dump(mode="json")
    assert not get_extraction_result(conn, old_id).notice_version[0].is_current
    notice = conn.execute(
        "SELECT v.source_notice_version_id FROM notice n"
        " JOIN notice_version v ON v.notice_version_id = n.current_notice_version_id"
    ).fetchone()
    assert notice["source_notice_version_id"] == new_id


def test_missing_previous_version_is_rejected(conn: psycopg.Connection) -> None:
    data = _load(JEJU).model_dump(mode="json")
    data["notice_version"][0].update(
        version_no=2, previous_version_id="NV-NONE-1", is_revision=True, revision_reason="정정"
    )
    with pytest.raises(NoticeStoreError, match="NV-NONE-1"):
        save_notice_revision(conn, ExtractionResult.model_validate(data))


def test_unknown_version_is_not_found(conn: psycopg.Connection) -> None:
    with pytest.raises(NoticeRevisionNotFoundError):
        get_extraction_result(conn, "NV-NONE-1")


def test_batch_job_flow(conn: psycopg.Connection) -> None:
    job = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-30")
    again = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-30")
    assert again.batch_job_id == job.batch_job_id
    assert job.status == BatchJobStatus.QUEUED

    started = start_next_batch_job(conn)
    assert started is not None and started.status == BatchJobStatus.RUNNING
    assert start_next_batch_job(conn) is None
    finish_batch_job(conn, started.batch_job_id, {"processed": 1, "failed": 0})
    status = conn.execute(
        "SELECT status FROM batch_job WHERE batch_job_id = %s", (job.batch_job_id,)
    ).fetchone()
    assert status["status"] == "DONE"
    with pytest.raises(LookupError):
        finish_batch_job(conn, started.batch_job_id, {})


def test_collect_attempt(conn: psycopg.Connection) -> None:
    result = _load(JEJU)
    save_notice_revision(conn, result)
    append_collect_attempt(
        conn, CollectAttempt(Agency.LH, CollectTarget.LIST, CollectAttemptResult.SUCCESS)
    )
    append_collect_attempt(
        conn,
        CollectAttempt(
            Agency.LH,
            CollectTarget.ATTACHMENT,
            CollectAttemptResult.FAILED,
            source_notice_id=result.notice_version[0].source_post_key,
            notice_version_id=result.notice_version[0].notice_version_id,
            reason="HTTP 503",
            attempt_count=2,
        ),
    )
    assert _count(conn, "collect_attempt") == 2
    with pytest.raises(LookupError):
        append_collect_attempt(
            conn,
            CollectAttempt(
                Agency.LH,
                CollectTarget.DETAIL,
                CollectAttemptResult.SUCCESS,
                source_notice_id="x",
                notice_version_id="NV-NONE-1",
            ),
        )


def test_ai_worker_role_can_do_everything_the_worker_needs(conn: psycopg.Connection) -> None:
    """158 계정 권한(ai_worker)으로 저장·공개·되읽기·배치·수집시도가 된다.

    소유자 계정으로만 돌리면 권한이 빠진 곳을 못 잡는다.
    """
    job = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-31")  # ai-api가 넣는 행
    result = _load(JEJU)
    conn.execute("SET ROLE ai_worker")

    saved = save_notice_revision(conn, result)
    assert saved.published
    second = save_notice_revision(conn, _with_revision(result, 1))
    assert second.published
    restored = get_extraction_result(conn, result.notice_version[0].notice_version_id)
    assert restored.notice_version[0].rule_revision == 1
    started = start_next_batch_job(conn)
    assert started is not None and started.batch_job_id == job.batch_job_id
    finish_batch_job(conn, started.batch_job_id, {"processed": 1})
    append_collect_attempt(
        conn, CollectAttempt(Agency.LH, CollectTarget.LIST, CollectAttemptResult.SUCCESS)
    )

    # ai_worker에 없는 권한: 배치 작업 넣기(ai-api 몫), 회원 테이블 읽기
    with pytest.raises(psycopg.errors.InsufficientPrivilege), conn.transaction():
        create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-11-01")
    with pytest.raises(psycopg.errors.InsufficientPrivilege), conn.transaction():
        conn.execute("SELECT count(*) FROM member")
    conn.execute("RESET ROLE")

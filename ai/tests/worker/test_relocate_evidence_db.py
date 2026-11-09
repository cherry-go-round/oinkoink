"""위치를 옮긴 근거 조항을 다음 차수로 저장·되읽기(S15P31A303-615). `pytest -m db`.

DB 준비는 `tests/store/test_notice_store_db.py` 머리말과 같다.
"""

import psycopg
import pytest

from oinkoink_ai.store.notice_store import (
    NoticeRevisionNotFoundError,
    get_extraction_result,
    get_latest_rule_revision,
    save_notice_revision,
)
from oinkoink_ai.worker.relocate_evidence import relocate_evidence

from .test_relocate_evidence import OLD_IDS, _load, _Parse, _shifted, _store

pytestmark = pytest.mark.db


def test_relocated_revision_is_saved_and_read_back(conn: psycopg.Connection) -> None:
    first = _load()
    version_id = first.notice_version[0].notice_version_id
    save_notice_revision(conn, first)
    count = conn.execute("SELECT count(*) AS n FROM source_evidence").fetchone()["n"]
    stored = get_extraction_result(conn, version_id)
    revision = get_latest_rule_revision(conn, version_id) + 1

    relocation = relocate_evidence(
        stored, revision=revision, store=_store(), parse=_Parse(_shifted(stored))
    )
    assert relocation.result is not None
    save_notice_revision(conn, relocation.result)

    assert revision == 1
    after = conn.execute("SELECT count(*) AS n FROM source_evidence").fetchone()["n"]
    assert after == count + len(OLD_IDS)
    current = get_extraction_result(conn, version_id)
    assert current.notice_version[0].rule_revision == 1
    evidence = {i for r in current.rule for i in r.evidence_clause_ids}
    assert {f"{old}-n1" for old in OLD_IDS} <= evidence
    assert not evidence & set(OLD_IDS)
    moved = next(c for c in current.clause if c.clause_id == "C-52279bd5-0012-n1")
    assert (moved.page_index, moved.bbox) == (2, [0.1, 0.1, 0.9, 0.2])
    assert len(current.rule) == len(first.rule)
    # 이전 차수는 옛 근거 그대로다. 문서 행은 버전 단위라 바뀐 파싱 결과 키가 함께 보인다
    old = get_extraction_result(conn, version_id, rule_revision=0)
    assert old.model_dump(mode="json", exclude={"document"}) == stored.model_dump(
        mode="json", exclude={"document"}
    )
    # 다시 돌리면 이미 PDF로 파싱한 문서라 건너뛴다
    again = relocate_evidence(current, revision=2, store=_store(), parse=_Parse([]))
    assert again.result is None and again.documents == []


def test_latest_revision_of_unknown_version_is_not_found(conn: psycopg.Connection) -> None:
    with pytest.raises(NoticeRevisionNotFoundError):
        get_latest_rule_revision(conn, "NV-NONE-1")

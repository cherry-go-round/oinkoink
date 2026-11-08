"""재적재 때 조항 id 다시 매기기(S15P31A303-525). DB 없이 순수 함수만 본다."""

import pytest

from oinkoink_ai.store.clause_remap import remap_clause_ids


def _clause(cid: str, text_hash: str, parent: str | None = None) -> dict:
    return {"clause_id": cid, "text_hash": text_hash, "parent_clause_id": parent, "text": "글"}


def _result(*clauses: dict, evidence: list[str]) -> dict:
    return {"clause": list(clauses), "rule": [{"rule_id": "R-1", "evidence_clause_ids": evidence}]}


def test_same_text_keeps_id() -> None:
    result = _result(_clause("C-a-0001", "h1"), evidence=["C-a-0001"])

    new, report = remap_clause_ids(result, {"C-a-0001": "h1"}, revision=5)

    assert new == result
    assert (report.kept, report.reused, report.added) == (1, 0, 0)


def test_shifted_numbers_go_back_to_db_ids() -> None:
    """쪽번호 줄이 빠져 번호가 하나씩 당겨졌다(공주). 같은 글이면 DB의 원래 id로 돌린다."""
    existing = {"C-a-0001": "page", "C-a-0002": "h1", "C-a-0003": "h2"}
    result = _result(
        _clause("C-a-0001", "h1"), _clause("C-a-0002", "h2"), evidence=["C-a-0001", "C-a-0002"]
    )

    new, report = remap_clause_ids(result, existing, revision=5)

    assert [c["clause_id"] for c in new["clause"]] == ["C-a-0002", "C-a-0003"]
    assert new["rule"][0]["evidence_clause_ids"] == ["C-a-0002", "C-a-0003"]
    assert report.reused == 2 and report.added == 0


def test_changed_text_gets_new_id_and_rows_follow_parent() -> None:
    """순위 표 첫 행을 고쳐 행 글이 바뀌었다(정선 0078-r001). 바뀐 조항만 새 id다."""
    existing = {"C-a-0078": "table", "C-a-0078-r001": "old-row"}
    result = _result(
        _clause("C-a-0078", "table"),
        _clause("C-a-0078-r001", "new-row", parent="C-a-0078"),
        _clause("C-a-0079", "brand-new"),
        evidence=["C-a-0078-r001", "C-a-0079"],
    )

    new, report = remap_clause_ids(result, existing, revision=5)

    ids = [c["clause_id"] for c in new["clause"]]
    assert ids == ["C-a-0078", "C-a-0078-r001-n5", "C-a-0079-n5"]
    assert new["clause"][1]["parent_clause_id"] == "C-a-0078"
    assert new["rule"][0]["evidence_clause_ids"] == ["C-a-0078-r001-n5", "C-a-0079-n5"]
    assert (report.kept, report.reused, report.added) == (1, 0, 2)


def test_db_text_used_twice_is_not_reused() -> None:
    """DB에 같은 글이 둘이면 어느 id인지 모르므로 새 id를 준다."""
    existing = {"C-a-0001": "dup", "C-a-0002": "dup"}
    result = _result(_clause("C-a-0009", "dup"), evidence=["C-a-0009"])

    new, report = remap_clause_ids(result, existing, revision=5)

    assert new["clause"][0]["clause_id"] == "C-a-0009-n5"
    assert report.added == 1


def test_remapped_result_has_unique_ids_and_no_conflict() -> None:
    existing = {"C-a-0001": "x", "C-a-0002": "y"}
    result = _result(
        _clause("C-a-0001", "y"), _clause("C-a-0002", "x"), _clause("C-a-0003", "y"), evidence=[]
    )

    new, _ = remap_clause_ids(result, existing, revision=5)

    ids = [c["clause_id"] for c in new["clause"]]
    assert len(ids) == len(set(ids))
    # DB에 같은 id가 있으면 글이 같아야 한다(저장 코드가 막는 경우가 없다)
    for clause in new["clause"]:
        assert existing.get(clause["clause_id"], clause["text_hash"]) == clause["text_hash"]


def test_new_id_already_in_db_stops() -> None:
    existing = {"C-a-0001": "old", "C-a-0001-n5": "other"}
    result = _result(_clause("C-a-0001", "new"), evidence=[])

    with pytest.raises(ValueError, match="이미 있다"):
        remap_clause_ids(result, existing, revision=5)

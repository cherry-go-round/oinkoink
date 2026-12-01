"""정정 요약(607): 제주 청년매입 샘플을 직전 버전으로, id를 바꾼 사본을 고쳐 새 버전으로 쓴다."""

import json
from pathlib import Path
from typing import Any

from oinkoink_ai.extract.change_summary import (
    NOISE_REASON,
    build_change_summary,
    create_failed_change_summary,
)
from oinkoink_ai.schema.codes import ChangeItemKind, ChangeKind, ChangeSummaryStatus
from oinkoink_ai.schema.result import ExtractionResult

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
PREVIOUS = json.loads(SAMPLE.read_text(encoding="utf-8"))
NOTICE_CLAUSE = "C-b40127b8-0044"  # 일정표 조항(모든 일정의 근거)
DOC_CLAUSE = "C-b40127b8-0061"  # 서류 DR-M08-04·05의 근거
SUPPLY_CLAUSE = "C-b40127b8-0016"  # 공급 배정의 근거


def _next_version() -> dict[str, Any]:
    """id가 모두 바뀐 다음 버전(정정은 새 버전이라 객체 id가 다르다). 내용은 같다."""
    data = json.loads(json.dumps(PREVIOUS, ensure_ascii=False).replace("-M08-", "-M08X-"))
    data["notice_version"][0].update(version_no=2, previous_version_id="NV-M08-1")
    return data


def _find(data: dict[str, Any], kind: str, object_id: str) -> dict[str, Any]:
    return next(o for o in data[kind] if o[f"{kind}_id"] == object_id)


def _change_text(data: dict[str, Any], clause_id: str) -> None:
    """조항 글이 바뀐 것처럼 해시를 바꾼다."""
    clause = next(c for c in data["clause"] if c["clause_id"] == clause_id)
    clause["text_hash"] = "changed-" + clause["text_hash"]


def _summarize(current: dict[str, Any]):
    return build_change_summary(
        ExtractionResult.model_validate(PREVIOUS), ExtractionResult.model_validate(current)
    )


def test_same_content_with_new_ids_is_no_diff() -> None:
    summary = _summarize(_next_version())

    assert summary.status is ChangeSummaryStatus.NO_DIFF
    assert (summary.items, summary.excluded_noise, summary.changed_clause_count) == ([], [], 0)
    assert summary.change_summary_id == "CS-M08X-1-1"
    assert (summary.from_version_id, summary.to_version_id) == ("NV-M08-1", "NV-M08X-1")


def test_schedule_date_change_shows_changed_fields_only() -> None:
    current = _next_version()
    _find(current, "schedule_item", "SI-M08X-doc-submit")["ends_at"] = "2026-10-30T16:00:00+09:00"
    _change_text(current, NOTICE_CLAUSE)

    summary = _summarize(current)

    [item] = summary.items
    assert (item.item_kind, item.change, item.natural_key) == (
        ChangeItemKind.SCHEDULE,
        ChangeKind.CHANGED,
        _find(PREVIOUS, "schedule_item", "SI-M08-doc-submit")["natural_key"],
    )
    assert item.value_shown and item.changed_fields == ["ends_at"]
    assert item.before == {"ends_at": "2026-10-28T16:00:00+09:00"}
    assert item.after == {"ends_at": "2026-10-30T16:00:00+09:00"}
    assert (item.from_object_id, item.to_object_id) == ("SI-M08-doc-submit", "SI-M08X-doc-submit")
    assert item.evidence.version_id == "NV-M08X-1"
    assert summary.status is ChangeSummaryStatus.COMPUTED and summary.changed_clause_count == 1


def test_value_change_on_same_evidence_text_is_noise() -> None:
    current = _next_version()
    _find(current, "schedule_item", "SI-M08X-doc-submit")["ends_at"] = "2026-10-30T16:00:00+09:00"

    summary = _summarize(current)

    assert summary.status is ChangeSummaryStatus.NO_DIFF and summary.items == []
    [noise] = summary.excluded_noise
    assert (noise["object_kind"], noise["change"], noise["reason"]) == (
        "schedule_item",
        ChangeKind.CHANGED,
        NOISE_REASON,
    )


def test_supply_row_missing_on_one_side_is_zero() -> None:
    current = _next_version()
    row = current["supply_allocation"][0]
    added = {**row, "supply_allocation_id": "SA-M08X-new", "house_type": "29A", "units": 4,
             "natural_key": row["natural_key"] + "|29A"}  # fmt: skip
    current["supply_allocation"] = [added]
    _change_text(current, SUPPLY_CLAUSE)

    summary = _summarize(current)

    by_change = {i.change: i for i in summary.items}
    assert by_change[ChangeKind.ADDED].before == {"units": 0}
    assert by_change[ChangeKind.ADDED].after == {"units": 4, "waitlist_units": None}
    removed = by_change[ChangeKind.REMOVED]
    assert removed.before == {"units": 23, "waitlist_units": row.get("waitlist_units")}
    assert removed.after == {"units": 0}
    assert removed.evidence.version_id == "NV-M08-1"  # 삭제 항목 근거는 직전 버전 조항
    assert (removed.from_object_id, removed.to_object_id) == ("SA-M08-jeju-si", None)


def test_doc_changes_are_counted_without_values() -> None:
    current = _next_version()
    _find(current, "doc_requirement", "DR-M08X-04")["copies"] = 2
    current["doc_requirement"] = [
        d for d in current["doc_requirement"] if d["doc_requirement_id"] != "DR-M08X-05"
    ]
    _change_text(current, DOC_CLAUSE)

    summary = _summarize(current)

    assert {(i.change, i.label) for i in summary.items} == {
        (ChangeKind.CHANGED, "subscription_account_rank_certificate"),
        (ChangeKind.REMOVED, "disability_certificate"),
    }
    assert all(not i.value_shown and i.before is None for i in summary.items)
    assert summary.counts is not None
    assert (summary.counts.doc_changed, summary.counts.doc_removed, summary.counts.doc_added) == (
        1,
        1,
        0,
    )


def test_only_required_rules_count_as_eligibility() -> None:
    current = _next_version()
    # 등급 필수(미혼 조건 any의 첫 비교)
    _find(current, "rule", "R-M08X-02")["condition"]["any"][0]["right"] = {"const": True}
    _find(current, "rule", "R-M08X-11")["effect"] = {"kind": "ADD_POINTS", "value": 5}  # 보조
    for clause_id in ("C-b40127b8-0001", "C-b40127b8-0025", "C-b40127b8-0039"):
        _change_text(current, clause_id)

    summary = _summarize(current)

    eligibility = [i for i in summary.items if i.item_kind is ChangeItemKind.ELIGIBILITY]
    assert [(i.from_object_id, i.recheck, i.affected_rule_ids) for i in eligibility] == [
        ("R-M08-02", True, ["R-M08X-02"])
    ]
    assert summary.counts is not None and summary.counts.eligibility_changed == 1


def test_failed_version_is_not_computed_and_failure_has_no_items() -> None:
    current = _next_version()
    current["notice_version"][0]["processing_status"] = "FAILED"
    current["notice_version"][0]["processing_failure_detail"] = "EXTRACT_FAILED"
    previous, failed = (
        ExtractionResult.model_validate(PREVIOUS),
        ExtractionResult.model_validate(current),
    )

    assert build_change_summary(previous, failed).status is ChangeSummaryStatus.NOT_COMPUTED
    summary = create_failed_change_summary(previous, failed)
    assert (summary.status, summary.items) == (ChangeSummaryStatus.FAILED, [])

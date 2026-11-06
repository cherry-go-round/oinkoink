"""일정·서류 단계 → schedule_pattern(493). 일정은 11/06 공개 공고의 모양이다."""

from oinkoink_ai.extract.schedule_pattern import build_schedule_pattern
from oinkoink_ai.schema.codes import SchedulePattern, SupplyFrame
from oinkoink_ai.schema.models import DocRequirement, ScheduleItem, ValidationStatus

NV = "NV-TEST-1"
EVIDENCE = ["C-aaaaaaaa-0001"]
ONLINE = "인터넷 신청자 : 서류제출대상자로 확정된 후 서류 제출시점에 제출"


def _schedule(
    event: str, order: int, starts_at: str | None = None, status: str = "FIXED"
) -> ScheduleItem:
    return ScheduleItem(
        schedule_item_id=f"SI-a-{order:02d}",
        notice_version_id=NV,
        event=event,
        applies_if_key="ALL",
        date_status=status,
        starts_at=starts_at,
        source_order=order,
        source_label=event,
        evidence_clause_ids=EVIDENCE,
        natural_key=f"{event}|{order}",
    )


def _doc(stage: str) -> DocRequirement:
    return DocRequirement(
        doc_requirement_id=f"DR-a-{stage}",
        notice_version_id=NV,
        name="주민등록등본",
        source_label="주민등록등본",
        doc_stage=stage,
        acquire_types=["EXTERNAL_ISSUE"],
        method="ENGINE",
        validation_status=ValidationStatus.PASSED,
        evidence_clause_ids=EVIDENCE,
        natural_key=f"주민등록등본|SELF|{stage}",
    )


def _build(schedule, docs=(), texts=(), frame=SupplyFrame.COMPLEX):
    return build_schedule_pattern(frame, schedule, docs, texts)


def test_doc_target_announce_means_docs_first() -> None:
    # 공주: 서류제출 대상 발표와 서류 제출이 같은 날이어도 서류가 먼저다
    schedule = [
        _schedule("APPLY", 1, "2026-11-16"),
        _schedule("DOC_TARGET_ANNOUNCE", 2, "2026-11-20"),
        _schedule("DOC_SUBMIT", 3, "2026-11-20"),
        _schedule("WINNER_ANNOUNCE", 4, "2026-12-30"),
    ]

    result = _build(schedule, [_doc("APPLY")])

    assert result.schedule_pattern == SchedulePattern.DOCS_FIRST
    assert result.marks == []


def test_submit_before_winner_by_fixed_date() -> None:
    schedule = [
        _schedule("WINNER_ANNOUNCE", 1, "2026-12-01"),
        _schedule("DOC_SUBMIT", 2, "2026-11-01"),
    ]

    assert _build(schedule).schedule_pattern == SchedulePattern.DOCS_FIRST


def test_submit_after_winner_means_win_first() -> None:
    schedule = [
        _schedule("WINNER_ANNOUNCE", 1, "2026-11-01"),
        _schedule("DOC_SUBMIT", 2, "2026-11-10"),
    ]

    assert _build(schedule).schedule_pattern == SchedulePattern.WIN_FIRST


def test_uses_source_order_when_date_is_not_fixed() -> None:
    schedule = [
        _schedule("DOC_SUBMIT", 1, status="TBD"),
        _schedule("WINNER_ANNOUNCE", 2, "2026-11-01"),
    ]

    assert _build(schedule).schedule_pattern == SchedulePattern.DOCS_FIRST


def test_docs_at_apply_when_every_doc_is_apply_or_contract() -> None:
    # 전북 일반매입: 방문접수 때 서류를 내고 서류제출 일정이 없다
    schedule = [_schedule("APPLY", 1, "2026-10-12"), _schedule("WINNER_ANNOUNCE", 2, "2026-11-06")]

    result = _build(
        schedule, [_doc("APPLY"), _doc("CONTRACT")], ["방문신청 시 신청자 본인 확인서류"]
    )

    assert result.schedule_pattern == SchedulePattern.DOCS_AT_APPLY


def test_leaves_empty_when_online_applicants_submit_later() -> None:
    # 김제·익산: 현장 신청은 접수 때, 인터넷 신청은 서류제출대상자로 확정된 뒤 낸다
    schedule = [_schedule("APPLY", 1, "2026-11-25"), _schedule("WINNER_ANNOUNCE", 2, "2027-01-21")]

    result = _build(schedule, [_doc("APPLY"), _doc("CONTRACT")], [ONLINE])

    assert result.schedule_pattern is None
    assert result.marks == ["P6b 절차 유형 모름: 신청 방법마다 서류 시점이 다름"]


def test_leaves_empty_when_review_docs_have_no_schedule() -> None:
    result = _build([_schedule("APPLY", 1, "2026-10-14")], [_doc("APPLY"), _doc("REVIEW")])

    assert result.schedule_pattern is None
    assert result.marks == ["P6b 절차 유형 모름: 일정·서류 단계로 정할 수 없음"]


def test_search_frame_stays_empty() -> None:
    schedule = [_schedule("APPLY", 1), _schedule("DOC_TARGET_ANNOUNCE", 2)]

    result = _build(schedule, frame=SupplyFrame.SEARCH)

    assert result.schedule_pattern is None
    assert result.marks == []

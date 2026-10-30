"""데이터 묶음 추출(230): 제주 임대조건·모집일정 묶음으로 변환·검증·재추출을 본다.

GMS는 부르지 않는다(가짜 LLM). 숫자·날짜 대조는 실제 제주 조항 원문으로 한다.
"""

from datetime import date
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract import extract_data_objects
from oinkoink_ai.extract.convert_data import convert_data_extraction
from oinkoink_ai.extract.llm_models import (
    LLMDataExtraction,
    LLMRecruitUnit,
    LLMRentCondition,
    LLMScheduleItem,
    LLMSupplyAllocation,
)
from oinkoink_ai.schema.codes import FailureReason
from oinkoink_ai.validate.checks import create_data_validator

NV = "NV-M08-1"
NOTICE_DATE = date(2026, 10, 2)
RENT_TITLE = "■ 임대기간 및 임대조건"
SCHEDULE_TITLE = "■ 모집일정"


class _FakeLLM:
    def __init__(self, *outputs: LLMDataExtraction):
        self.outputs = list(outputs)
        self.formats: list[type] = []
        self.contents: list[str] = []
        self.messages = self

    def parse(self, **kwargs):
        self.formats.append(kwargs["output_format"])
        self.contents.append(kwargs["messages"][0]["content"])
        return SimpleNamespace(
            parsed_output=self.outputs.pop(0),
            stop_reason="end_turn",
            usage=SimpleNamespace(input_tokens=1000, output_tokens=500),
            _request_id="req_1",
        )


def _unit(**changes) -> LLMRecruitUnit:
    values = dict(
        key="RU1",
        name="제주시",
        unit_kind="HOUSE_GROUP",
        sido="제주특별자치도",
        sigungu="제주시",
        evidence_clause_ids=["C-b40127b8-0016"],
    )
    return LLMRecruitUnit(**(values | changes))


def _allocation(**changes) -> LLMSupplyAllocation:
    values = dict(
        key="SA1",
        recruit_unit_key="RU1",
        house_type="",
        apply_track_label="",
        units="23",
        waitlist_units="",
        evidence_clause_ids=["C-b40127b8-0016"],
    )
    return LLMSupplyAllocation(**(values | changes))


def _rent(**changes) -> LLMRentCondition:
    values = {name: "" for name in LLMRentCondition.model_fields}
    values |= dict(
        key="RC1",
        attach_kind="NOTICE",
        applies_if_key="RANK=1",
        rent_structure="DEPOSIT_MONTHLY",
        deposit="1000000",
        market_rate_min="0.4",
        market_rate_text="시중 시세의 40%",
        lease_initial_years="2",
        lease_renewals="4",
        value_status="PRESENT",
        amount_basis_note="주택별 월임대료는 첨부 주택내역 참조",
        evidence_clause_ids=["C-b40127b8-0020-r002"],
    )
    return LLMRentCondition(**(values | changes))


def _schedule(**changes) -> LLMScheduleItem:
    values = {name: "" for name in LLMScheduleItem.model_fields}
    values |= dict(
        key="SI1",
        event="APPLY",
        applies_if_key="ALL",
        date_status="FIXED",
        starts_at="2026-10-14",
        ends_at="2026-10-15",
        source_label="신청(PC, 모바일) 10.14(수) ~ 10.15(목)",
        evidence_clause_ids=["C-b40127b8-0011"],
    )
    return LLMScheduleItem(**(values | changes))


def _output(**lists) -> LLMDataExtraction:
    values = dict(
        recruit_units=[],
        supply_allocations=[],
        rent_conditions=[],
        schedule_items=[],
        unextracted=[],
    )
    return LLMDataExtraction(**(values | lists))


@pytest.fixture
def run(jeju_bundles, jeju_documents, find_bundle):
    validate = create_data_validator(jeju_documents)

    def run(title: str, *outputs: LLMDataExtraction):
        llm = _FakeLLM(*outputs)
        result = extract_data_objects(
            find_bundle(jeju_bundles, title),
            llm=llm,
            model="claude-sonnet-5-5",
            notice_version_id=NV,
            notice_date=NOTICE_DATE,
            validate=validate,
            max_attempts=1,
        )
        return result, llm

    return run


def test_rent_bundle_gives_unit_allocation_and_rent(run) -> None:
    output = _output(
        recruit_units=[_unit()],
        supply_allocations=[_allocation()],
        rent_conditions=[
            _rent(),
            _rent(key="RC2", applies_if_key="RANK=2,3", deposit="2000000", market_rate_min="0.5"),
        ],
    )
    result, llm = run(RENT_TITLE, output)

    assert result.failures == [] and len(result.calls) == 1
    assert llm.formats == [LLMDataExtraction]
    assert "### 이 공고의 공고일\n2026-10-02" in llm.contents[0]
    [unit] = result.recruit_units
    assert unit.natural_key == "제주시|제주시"
    [allocation] = result.supply_allocations
    assert (allocation.units, allocation.house_type, allocation.recruit_unit_id) == (
        23,
        "전체",
        unit.recruit_unit_id,
    )
    first, second = result.rent_conditions
    assert (first.deposit, first.applies_if_key, first.natural_key) == (
        1_000_000,
        "RANK=1",
        "COMMON|-|RANK=1",
    )
    assert first.amount_basis_date == NOTICE_DATE
    assert first.lease_term.initial_years == 2 and first.market_rate_ratio.min == 0.4
    assert second.deposit == 2_000_000


def test_amount_not_in_source_is_retried_then_dropped(run) -> None:
    wrong = _output(
        recruit_units=[_unit()],
        supply_allocations=[_allocation()],
        rent_conditions=[_rent(deposit="1500000")],
    )
    result, llm = run(RENT_TITLE, wrong, wrong)

    assert len(result.calls) == 2  # 재추출 1회
    assert "deposit 1500000이 근거 원문에 없음" in llm.contents[1]
    assert result.rent_conditions == []  # 실패가 남은 객체는 버린다
    assert [f.reason for f in result.failures] == [FailureReason.NO_EVIDENCE]


def test_schedule_month_day_must_be_in_source(run) -> None:
    good = _schedule()
    wrong = _schedule(key="SI2", event="WINNER_ANNOUNCE", starts_at="2026-12-15", ends_at="")
    result, _ = run(
        SCHEDULE_TITLE, _output(schedule_items=[good, wrong]), _output(schedule_items=[good])
    )

    [item] = result.schedule_items
    assert (item.starts_at, item.ends_at) == (date(2026, 10, 14), date(2026, 10, 15))
    assert item.natural_key == "APPLY|ALL"
    assert len(result.calls) == 2 and result.failures == []


def test_unknown_unit_key_and_bad_number_are_schema_invalid(jeju_bundles, find_bundle) -> None:
    bundle = find_bundle(jeju_bundles, RENT_TITLE)
    output = _output(
        supply_allocations=[_allocation(recruit_unit_key="RU9")],
        rent_conditions=[_rent(deposit="약 100만")],
    )
    converted = convert_data_extraction(
        output, bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    details = [f.detail for f in converted.failures if f.reason == FailureReason.SCHEMA_INVALID]
    assert "없는 모집단위 키 RU9" in details
    assert any("deposit 값" in d for d in details)


def test_rent_attached_to_unit_needs_unit(jeju_bundles, find_bundle) -> None:
    bundle = find_bundle(jeju_bundles, RENT_TITLE)
    output = _output(rent_conditions=[_rent(attach_kind="RECRUIT_UNIT")])
    converted = convert_data_extraction(
        output, bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    assert converted.rent_conditions == []
    assert "recruit_unit_id 필수" in converted.failures[0].detail


def test_market_rate_in_percent_becomes_ratio(jeju_bundles, find_bundle) -> None:
    bundle = find_bundle(jeju_bundles, RENT_TITLE)
    output = _output(rent_conditions=[_rent(market_rate_min="40", market_rate_max="50%")])
    converted = convert_data_extraction(
        output, bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    ratio = converted.rent_conditions[0].market_rate_ratio
    assert (ratio.min, ratio.max) == (0.4, 0.5)


def test_schedule_time_without_offset_is_kst(jeju_bundles, find_bundle) -> None:
    bundle = find_bundle(jeju_bundles, SCHEDULE_TITLE)
    item = _schedule(starts_at="2026-10-14T10:00", ends_at="2026-10-15T16:00:00+09:00")
    converted = convert_data_extraction(
        _output(schedule_items=[item]), bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    [schedule] = converted.schedule_items
    assert schedule.starts_at.isoformat() == "2026-10-14T10:00:00+09:00"
    assert schedule.ends_at.isoformat() == "2026-10-15T16:00:00+09:00"


def test_supply_sentence_without_allocation_is_retried(run) -> None:
    """230: 공급 호수가 문장("총 23호(제주시)")으로만 있어도 공급 배정이 없으면 재추출한다."""
    without = _output(rent_conditions=[_rent()])
    with_supply = _output(
        recruit_units=[_unit()], supply_allocations=[_allocation()], rent_conditions=[_rent()]
    )
    result, llm = run(RENT_TITLE, without, with_supply)

    assert len(result.calls) == 2
    assert "MISSING_SUPPLY" in llm.contents[1] and "총 23호" in llm.contents[1]
    assert [a.units for a in result.supply_allocations] == [23]


def test_schedule_bundle_has_no_supply_sentence(run) -> None:
    result, _ = run(SCHEDULE_TITLE, _output(schedule_items=[_schedule()]))

    assert len(result.calls) == 1 and result.failures == []


def test_split_chunk_title_total_is_not_checked(jeju_bundles, jeju_documents, find_bundle) -> None:
    """나눈 조각(B08-1)의 제목 합계("…: 1,330호")는 공급 배정을 요구하지 않는다(230 SH)."""
    from dataclasses import replace

    from oinkoink_ai.validate.checks import ClauseIndex, validate_supply_coverage

    bundle = replace(find_bundle(jeju_bundles, RENT_TITLE), bundle_id="B03-1")
    converted = convert_data_extraction(
        _output(rent_conditions=[_rent()]), bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    assert validate_supply_coverage(converted, bundle, ClauseIndex(jeju_documents)) == []

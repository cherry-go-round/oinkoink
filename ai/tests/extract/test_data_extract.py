"""데이터 묶음 추출(230): 제주 임대조건·모집일정 묶음으로 변환·검증·재추출을 본다.

GMS는 부르지 않는다(가짜 LLM). 숫자·날짜 대조는 실제 제주 조항 원문으로 한다.
"""

from datetime import date
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract import extract_data_objects
from oinkoink_ai.extract.convert_data import _find_time_qualifier, convert_data_extraction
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


def test_empty_units_take_waitlist_units(jeju_bundles, find_bundle) -> None:
    """879 예비입주자 모집: 공급 호수를 비우거나 0으로 내도 예비 호수가 있으면 그 수로 둔다."""
    bundle = find_bundle(jeju_bundles, RENT_TITLE)
    output = _output(
        supply_allocations=[
            _allocation(key="SA1", units="", waitlist_units="23", house_type="26"),
            _allocation(key="SA2", units="0", waitlist_units="23", house_type="31"),
            _allocation(key="SA3", units="", waitlist_units="", house_type="36"),
        ],
    )
    converted = convert_data_extraction(
        output, bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    assert [(a.house_type, a.units, a.waitlist_units) for a in converted.supply_allocations] == [
        ("26", 23, 23),
        ("31", 23, 23),
    ]
    assert any(f.reason == FailureReason.SCHEMA_INVALID for f in converted.failures)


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


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        # 754: 증액·감액 끝점을 나눠 받으면 그대로
        (
            dict(
                conversion_increase_end="26,080,000/64590",
                conversion_decrease_end="4080000/139170",
            ),
            (26_080_000, 64_590, 4_080_000, 139_170),
        ),
        # 감액 끝을 증액 칸에 쓰면 기본 보증금(21,080,000)과 비교해 감액 칸으로 옮긴다
        (
            dict(conversion_increase_end="4080000/139170"),
            (None, None, 4_080_000, 139_170),
        ),
        # 두 칸을 뒤바꿔 써도 바로잡는다
        (
            dict(
                conversion_increase_end="4080000/139170",
                conversion_decrease_end="26080000/64590",
            ),
            (26_080_000, 64_590, 4_080_000, 139_170),
        ),
        # 월임대료 없이 보증금만
        (dict(conversion_increase_end="26080000"), (26_080_000, None, None, None)),
        # 754 전 처리 기록(max_conversion_*)은 증액 끝 칸으로 옮겨 재생한다
        (
            dict(max_conversion_deposit="26080000", max_conversion_rent="64590"),
            (26_080_000, 64_590, None, None),
        ),
        # 끝점이 없으면 비운다
        ({}, (None, None, None, None)),
    ],
)
def test_conversion_endpoints_split_by_direction(
    jeju_bundles, find_bundle, given, expected
) -> None:
    bundle = find_bundle(jeju_bundles, RENT_TITLE)
    rent = _rent(deposit="21080000", monthly_rent="89590", **given)
    converted = convert_data_extraction(
        _output(rent_conditions=[rent]), bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    row = converted.rent_conditions[0]
    assert (
        row.max_conversion_deposit,
        row.max_conversion_rent,
        row.min_conversion_deposit,
        row.min_conversion_rent,
    ) == expected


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


def test_schedule_extra_fields_and_key_separator(jeju_bundles, find_bundle) -> None:
    bundle = find_bundle(jeju_bundles, SCHEDULE_TITLE)
    item = _schedule(
        date_status="INDIVIDUAL_NOTICE",
        starts_at="",
        ends_at="",
        applies_if_key="CHANNEL=ONLINE;RANK=1",
        source_text=" 추후 공지 ",
        condition="서류제출 대상자로 선정된 경우에만 제출",
    )
    converted = convert_data_extraction(
        _output(schedule_items=[item]), bundle, notice_version_id=NV, notice_date=NOTICE_DATE
    )

    [schedule] = converted.schedule_items
    assert schedule.applies_if_key == "CHANNEL=ONLINE,RANK=1"
    assert schedule.source_text == "추후 공지"
    assert schedule.condition == "서류제출 대상자로 선정된 경우에만 제출"


@pytest.mark.parametrize(
    ("key", "expected"),
    [
        # 서류 제출 방법·계약 방법은 신청 경로가 아니다(26 MAIL, 31 REGISTERED_MAIL, 32 ELECTRONIC)
        ("RANK=1,CHANNEL=MAIL", "RANK=1"),
        ("CHANNEL=REGISTERED_MAIL", "ALL"),
        ("CHANNEL=ELECTRONIC", "ALL"),
        # 같은 뜻의 다른 표기(8 PC·MOBILE, 32 INTERNET_PC)
        ("CHANNEL=PC", "CHANNEL=ONLINE_PC"),
        ("CHANNEL=INTERNET_MOBILE,RANK=1", "CHANNEL=ONLINE_MOBILE,RANK=1"),
        ("RANK=2,3,CHANNEL=INTERNET", "RANK=2,3,CHANNEL=ONLINE"),
        # 값 여럿: 아닌 값만 빼고, 같은 값은 한 번
        ("CHANNEL=MAIL,ONSITE,RANK=1", "CHANNEL=ONSITE,RANK=1"),
        ("CHANNEL=ONLINE,INTERNET", "CHANNEL=ONLINE"),
        # 명세 값은 그대로
        ("RANK=1,CHANNEL=VISIT", "RANK=1,CHANNEL=VISIT"),
        # 소득 구간은 명세 꼴로(GH 845 50_BELOW·50_70)
        ("CHANNEL=ONLINE,INCOME=50_BELOW,RANK=1", "CHANNEL=ONLINE,INCOME=LE50,RANK=1"),
        ("INCOME=50_70", "INCOME=50TO70"),
        ("INCOME=LE50,70_OVER", "INCOME=LE50,GT70"),
        ("INCOME=50TO70,RANK=1,2,3", "INCOME=50TO70,RANK=1,2,3"),
    ],
)
def test_schedule_channel_is_application_route(jeju_bundles, find_bundle, key, expected) -> None:
    """660: CHANNEL은 신청 경로 값, INCOME은 명세 꼴(API 명세 A16)만 남는다."""
    bundle = find_bundle(jeju_bundles, SCHEDULE_TITLE)
    converted = convert_data_extraction(
        _output(schedule_items=[_schedule(applies_if_key=key)]),
        bundle,
        notice_version_id=NV,
        notice_date=NOTICE_DATE,
    )

    [schedule] = converted.schedule_items
    assert schedule.applies_if_key == expected
    assert schedule.natural_key == f"APPLY|{expected}"


def test_data_prompt_channel_is_application_route() -> None:
    """660-v1: 한 경로 전용 일정에도 CHANNEL, 서류 제출 방법은 CHANNEL이 아니다."""
    from oinkoink_ai.extract.prompts import build_data_system_prompt

    system = build_data_system_prompt()

    assert "ONLINE(인터넷·모바일), ONLINE_PC(인터넷 PC만)" in system
    assert "한 경로 신청자에게만 해당하는 일정에도 그 경로를 붙입니다" in system
    assert "신청 경로가 아니므로 CHANNEL 로 쓰지 않습니다" in system


@pytest.mark.parametrize(
    ("text", "starts_at", "ends_at", "expected"),
    [
        ("최종 당첨자 발표 | 2027. 1. 29.(금) 16시 이후", "2027-01-29T16:00", "", "AFTER"),
        (
            "예비입주자 당첨발표: 2027.01.21. 16:00 이후 주택관리공단",
            "2027-01-21T16:00",
            "",
            "AFTER",
        ),
        ("서류제출 마감 11월 2일 17:00까지", "2026-11-02T17:00", "", "BEFORE"),
        ("접수 11. 2. 10:00 ~ 11. 4. 17:00까지", "2026-11-02T10:00", "2026-11-04T17:00", None),
        ("발표 1. 29. 16시", "2027-01-29T16:00", "", None),
        ("다른 일정 2. 10. 16시 이후", "2027-01-29T16:00", "", None),
        ("당첨자 발표 1. 29.", "2027-01-29", "", None),
    ],
)
def test_time_qualifier_is_found_in_source_text(text, starts_at, ends_at, expected) -> None:
    item = _schedule(starts_at=starts_at, ends_at=ends_at)

    assert _find_time_qualifier(text, item) == expected


def test_old_schedule_record_without_new_fields_is_replayed() -> None:
    old = _schedule(starts_at="2026-10-14").model_dump(exclude={"source_text", "condition"})
    item = LLMScheduleItem.model_validate(old)

    assert (item.source_text, item.condition) == ("", "")
    required = LLMScheduleItem.model_json_schema()["required"]
    assert {"source_text", "condition"} <= set(required)  # 선택 칸이면 grammar가 커진다
    assert "time_qualifier" not in LLMScheduleItem.model_fields


def test_schedule_without_date_is_not_fixed_and_dated_has_no_source_text(
    jeju_bundles, find_bundle
) -> None:
    bundle = find_bundle(jeju_bundles, SCHEDULE_TITLE)
    undated = _schedule(
        key="SI1", starts_at="", ends_at="", date_status="FIXED", source_text="계약일부터 60일 이내"
    )
    dated = _schedule(key="SI2", starts_at="2026-10-14", ends_at="", source_text="16:00 이후")
    converted = convert_data_extraction(
        _output(schedule_items=[undated, dated]),
        bundle,
        notice_version_id=NV,
        notice_date=NOTICE_DATE,
    )

    first, second = converted.schedule_items
    assert first.date_status == "TBD" and first.source_text == "계약일부터 60일 이내"
    assert second.date_status == "FIXED" and second.source_text is None

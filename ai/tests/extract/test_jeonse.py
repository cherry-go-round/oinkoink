"""물색형 금액 기준(395): 변환·검사·메모·호출 대상. GMS는 부르지 않는다."""

import json
from datetime import date
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract import build_bundles, extract_jeonse_criteria
from oinkoink_ai.extract.bundles import JEONSE_BUNDLE_ID, Bundle
from oinkoink_ai.extract.jeonse import convert_jeonse_extraction, set_jeonse_criteria
from oinkoink_ai.extract.llm_models import (
    LLMJeonseExtraction,
    LLMJeonseTable,
    LLMPreferentialRate,
    LLMRentExample,
)
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    ClauseKind,
    LookupTableKind,
    RentAttachKind,
    RentStructure,
    SupplyClass,
    SupplyFrame,
    ValueStatus,
)
from oinkoink_ai.schema.models import ApplyTrack, RentCondition

NV = "NV-YJ26-1"
LIMIT = "C-dddfd576-0057"
RATE = "C-dddfd576-0083"
BONUS = "C-dddfd576-0085"
EXAMPLE = "C-dddfd576-0091"


class _FakeLLM:
    def __init__(self, *outputs):
        self.outputs = list(outputs)
        self.messages = self

    def parse(self, **kwargs):
        return SimpleNamespace(
            parsed_output=self.outputs.pop(0),
            stop_reason="end_turn",
            usage=SimpleNamespace(input_tokens=1000, output_tokens=100),
            _request_id="req_1",
        )


def _bundle() -> Bundle:
    ids = frozenset({LIMIT, RATE, BONUS, EXAMPLE})
    return Bundle(
        bundle_id=JEONSE_BUNDLE_ID,
        clause_kind=ClauseKind.DATA,
        kind_basis=JEONSE_BUNDLE_ID,
        section_path=["금액 기준"],
        page_indexes=[0],
        clause_ids=sorted(ids),
        text="## JEONSE 금액 기준",
        evidence_ids=ids,
    )


def _limit_table() -> LLMJeonseTable:
    axes = [
        {"name": "region", "values": ["CAPITAL", "METRO", "PROVINCE"]},
        {"name": "occupants", "values": ["1", "2", "3+"]},
    ]
    rows = {"CAPITAL": (120, 150, 200), "METRO": (95, 120, 150), "PROVINCE": (85, 100, 120)}
    cells = {
        f"{region}|{occupants}": value * 1_000_000
        for region, values in rows.items()
        for occupants, value in zip(("1", "2", "3+"), values, strict=True)
    }
    return LLMJeonseTable(
        table_kind="SUPPORT_LIMIT",
        axes_json=json.dumps(axes),
        cells_json=json.dumps(cells),
        unit="KRW",
        source_label="전세보증금 지원한도액",
        evidence_clause_ids=[LIMIT],
    )


def _rate_table(**changes) -> LLMJeonseTable:
    values = dict(
        table_kind="LEASE_INTEREST_RATE",
        axes_json=json.dumps(
            [{"name": "support_amount", "values": ["<=40000000", "40000000-60000000", ">60000000"]}]
        ),
        cells_json=json.dumps({"<=40000000": 1.2, "40000000-60000000": 1.7, ">60000000": 2.2}),
        unit="percent",
        source_label="지원보증금 규모별 금리",
        evidence_clause_ids=[RATE],
    )
    return LLMJeonseTable(**(values | changes))


def _example(principal="119000000", rate="1.7", rent="168580") -> LLMRentExample:
    return LLMRentExample(
        principal=principal,
        annual_rate_percent=rate,
        monthly_rent=rent,
        evidence_clause_ids=[EXAMPLE],
    )


def _output(**changes) -> LLMJeonseExtraction:
    values = dict(
        tables=[_limit_table(), _rate_table()],
        preferential_rates=[
            LLMPreferentialRate(label="청년 1순위", rate_point="0.5", evidence_clause_ids=[BONUS])
        ],
        formula_matches="YES",
        rounding="NOT_STATED",
        examples=[_example()],
    )
    return LLMJeonseExtraction(**(values | changes))


def _convert(**changes):
    return convert_jeonse_extraction(_output(**changes), _bundle(), notice_version_id=NV)


def _track(key: str = "YOUTH|GENERAL|DEFAULT", n: int = 1) -> ApplyTrack:
    return ApplyTrack(
        apply_track_id=f"AT-YJ26-{n}",
        notice_version_id=NV,
        applicant_type=ApplicantType.YOUTH,
        supply_class=SupplyClass.GENERAL,
        criteria_group="DEFAULT",
        apply_unit=ApplyUnit.HOUSE_TYPE,
        source_label="청년",
        evidence_clause_ids=[LIMIT],
        natural_key=key,
    )


def _rent(*, deposit: int | None = 1_000_000) -> RentCondition:
    return RentCondition(
        rent_condition_id="RC-dddfd576-B08-04",
        notice_version_id=NV,
        attach_kind=RentAttachKind.NOTICE,
        applies_if_key="ALL",
        rent_structure=RentStructure.SUPPORT_LIMIT,
        deposit=deposit,
        value_status=ValueStatus.PRESENT,
        amount_basis_date=date(2026, 10, 1),
        amount_basis_note="월임대료: 연 1.2~2.2% 이자. 우대금리: 청년 1순위 0.5%p",
        evidence_clause_ids=[RATE],
        natural_key="COMMON|-|ALL",
    )


def test_tables_follow_calculator_shape() -> None:
    converted = _convert()
    assert converted.failures == []
    limit = converted.tables[0]
    assert limit.table_kind == LookupTableKind.SUPPORT_LIMIT
    assert limit.cells["CAPITAL|1"] == 120_000_000
    assert limit.unit == "KRW"
    assert converted.tables[1].cells["40000000-60000000"] == 1.7


def test_rounding_comes_from_example_when_not_stated() -> None:
    """(12,000만 - 100만) × 1.7% ÷ 12 = 168,583원 → 공고 예시 168,580원."""
    assert _convert().rounding == "FLOOR_10_WON"


def test_stated_rounding_wins() -> None:
    assert _convert(rounding="FLOOR_WON").rounding == "FLOOR_WON"


@pytest.mark.parametrize(
    "examples",
    [
        [],
        [_example(rent="")],
        [_example(rent="170000")],
        [_example(), _example(principal="39000000", rate="1.2", rent="39005")],
    ],
)
def test_rounding_stays_unknown_without_matching_example(examples) -> None:
    assert _convert(examples=examples).rounding is None


@pytest.mark.parametrize(
    "changes",
    [
        {"unit": "KRW"},
        {"axes_json": json.dumps([{"name": "income", "values": ["1"]}])},
        {"axes_json": "not json"},
        {"cells_json": json.dumps({"<=40000000": 1.2})},
        {"cells_json": json.dumps({"<=40000000": 1.2, "40000000-60000000": 1.7, ">60000000": 170})},
        {"table_kind": "POINTS"},
    ],
)
def test_bad_table_is_a_failure(changes) -> None:
    converted = _convert(tables=[_rate_table(**changes)])
    assert converted.tables == []
    assert converted.failures


def test_two_tables_of_one_kind_fail() -> None:
    converted = _convert(tables=[_rate_table(), _rate_table()])
    assert len(converted.tables) == 1
    assert converted.failures


def test_table_per_track_uses_track_key() -> None:
    values = set_jeonse_criteria(
        _convert(), [_track(), _track("YOUTH|PRIORITY|DEFAULT", 2)], [_rent()]
    )
    keys = [t.natural_key for t in values.lookup_tables]
    assert "SUPPORT_LIMIT|YOUTH|GENERAL|DEFAULT" in keys
    assert "SUPPORT_LIMIT|YOUTH|PRIORITY|DEFAULT" in keys
    assert "LEASE_INTEREST_RATE|YOUTH|GENERAL|DEFAULT" in keys
    assert len({t.lookup_table_id for t in values.lookup_tables}) == len(keys)


def test_preferential_is_kept_apart_from_calculator_kinds() -> None:
    values = set_jeonse_criteria(_convert(), [_track()], [_rent()])
    other = [t for t in values.lookup_tables if t.table_kind == LookupTableKind.OTHER]
    assert [t.cells for t in other] == [{"청년 1순위": 0.5}]


def test_note_matches_calculator_and_has_no_preferential_word() -> None:
    values = set_jeonse_criteria(_convert(), [_track()], [_rent()])
    note = values.rent_conditions[0].amount_basis_note
    assert note == "월임대료 = (전세보증금 - 임대보증금) × 연이율 ÷ 12. 10원 미만 절사"
    assert "우대" not in note
    assert EXAMPLE in values.rent_conditions[0].evidence_clause_ids


def test_note_stays_when_deposit_is_a_ratio() -> None:
    """든든: 본인 부담이 비율이라 금액이 없어 계산할 수 없다. 원문 설명을 지우지 않는다."""
    rent = _rent(deposit=None)
    values = set_jeonse_criteria(_convert(), [_track()], [rent])
    assert values.rent_conditions[0].amount_basis_note == rent.amount_basis_note


@pytest.mark.parametrize("changes", [{"formula_matches": "NO"}, {"examples": []}])
def test_note_stays_without_formula_or_rounding(changes) -> None:
    rent = _rent()
    values = set_jeonse_criteria(_convert(**changes), [_track()], [rent])
    assert values.rent_conditions[0].amount_basis_note == rent.amount_basis_note
    assert any("P6b 전세 산식 없음" in mark for mark in values.marks)


def test_only_search_notice_gets_jeonse_bundle(make_clause, make_document) -> None:
    """물색형이 아니면 묶음이 없어 호출이 늘지 않는다."""
    clause = make_clause("C-aaaaaaaa-0001", "전세금 지원한도액 1억원", ["8. 지원대상 주택"])
    document = make_document([clause])

    plain = build_bundles(document, supply_frame=SupplyFrame.COMPLEX)
    assert JEONSE_BUNDLE_ID not in {b.bundle_id for b in plain}
    assert JEONSE_BUNDLE_ID not in {b.bundle_id for b in build_bundles(document)}

    search = build_bundles(document, supply_frame=SupplyFrame.SEARCH)
    assert JEONSE_BUNDLE_ID in {b.bundle_id for b in search}


def test_extract_retries_and_drops_failed_table() -> None:
    bad = _output(tables=[_limit_table(), _rate_table(unit="KRW")])
    llm = _FakeLLM(bad, bad)
    result = extract_jeonse_criteria(
        _bundle(), llm=llm, model="m", notice_version_id=NV, wait_multiplier=0
    )
    assert len(result.calls) == 2
    assert [t.table_kind for t in result.jeonse.tables] == [LookupTableKind.SUPPORT_LIMIT]
    assert result.failures

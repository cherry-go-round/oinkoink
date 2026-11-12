"""공고문 줄 → 총 호수·시세 비율(496). 줄은 11/06 9건 원문 그대로다."""

from datetime import date

from oinkoink_ai.extract import SourceDocument
from oinkoink_ai.extract.notice_lines import set_notice_line_values
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.schema.codes import (
    ClauseKind,
    DocumentKind,
    LocatorKind,
    RentAttachKind,
    RentStructure,
    ValueStatus,
)
from oinkoink_ai.schema.models import Clause, MarketRateRatio, RecruitGroup, RentCondition

NV = "NV-TEST-1"


def _source(
    *texts: str, kind: DocumentKind = DocumentKind.NOTICE, table: str = ""
) -> SourceDocument:
    clauses = []
    extras = {}
    for n, text in enumerate([*texts, *([table] if table else [])]):
        clause_id = f"C-aaaaaaaa-{n + 1:04d}"
        clauses.append(
            Clause(
                clause_id=clause_id,
                document_id="DOC-aaaaaaaa",
                locator_kind=LocatorKind.PDF_BLOCK,
                page_index=0,
                bbox=[0.0, 0.0, 1.0, 1.0],
                text=text,
                section_path=["1. 공급대상"],
                clause_kind=ClauseKind.GUIDE,
                topic="공급대상",
                text_hash="0" * 64,
            )
        )
        is_table = bool(table) and n == len(texts)
        extras[clause_id] = ClauseExtra(category="table" if is_table else "paragraph")
    return SourceDocument(kind, clauses, extras)


def _group(total: int | None = None, n: int = 1) -> RecruitGroup:
    return RecruitGroup(
        recruit_group_id=f"RG-{n}",
        notice_version_id=NV,
        name=f"모집군 {n}",
        total_units=total,
        display_order=n,
        evidence_clause_ids=["C-aaaaaaaa-0099"],
        natural_key=f"모집군 {n}",
    )


def _rent(n: int = 1, ratio: MarketRateRatio | None = None) -> RentCondition:
    return RentCondition(
        rent_condition_id=f"RC-aaaaaaaa-B07-{n:02d}",
        notice_version_id=NV,
        attach_kind=RentAttachKind.HOUSE_TYPE,
        recruit_unit_id="RU-1",
        house_type="26A",
        applies_if_key="ALL",
        rent_structure=RentStructure.DEPOSIT_MONTHLY,
        market_rate_ratio=ratio,
        value_status=next(iter(ValueStatus)),
        amount_basis_date=date(2026, 11, 4),
        evidence_clause_ids=["C-aaaaaaaa-0098"],
        natural_key=f"26A|{n}",
    )


def _total(*sources: SourceDocument, groups: list[RecruitGroup] | None = None):
    result = set_notice_line_values(sources, [], groups if groups is not None else [_group()])
    return result.recruit_groups, result.marks


def test_total_units_from_supply_lines() -> None:
    for line, expected in [
        ("■ 공급대상 주택 : 총 23호(제주시)", 23),  # 제주
        ("O3 공급현황 : 총 1,484호", 1484),  # SH
        ("1. 공급호수 : 7,000호", 7000),  # 청년전세
        ("1. 공급호수 : 4,200호 (지역본부별 신청가능 관할 지역 확인은 공고", 4200),  # 든든전세
    ]:
        groups, _ = _total(_source("공고 머리말", line))
        assert groups[0].total_units == expected, line
        assert "C-aaaaaaaa-0002" in groups[0].evidence_clause_ids


def test_complex_total_in_table_is_not_supply_total() -> None:
    """익산 단지 표 칸 「529호 (2개동 총746호)」는 단지 전체 호수라 읽지 않는다."""
    table = "익산시 목천로 30-14 | 529호 (2개동 총746호) | ‘01.06"
    groups, _ = _total(_source("공급대상 안내", table=table))
    assert groups[0].total_units is None
    groups, _ = _total(_source("익산한스빌 2개동 총746호"))  # 표시 없는 「총 n호」
    assert groups[0].total_units is None


def test_total_units_left_when_lines_disagree_or_groups_differ() -> None:
    groups, marks = _total(_source("공급호수 : 300호", "공급현황 : 총 320호"))
    assert groups[0].total_units is None and any("P6b 총 호수 여럿" in m for m in marks)

    two = [_group(n=1), _group(n=2)]
    groups, _ = _total(_source("공급호수 : 300호"), groups=two)
    assert [g.total_units for g in groups] == [None, None]


def test_total_units_keeps_table_value() -> None:
    groups, marks = _total(_source("공급호수 : 300호"), groups=[_group(170)])
    assert groups[0].total_units == 170 and any("P6b 총 호수 다름" in m for m in marks)
    groups, marks = _total(_source("공급호수 : 170호"), groups=[_group(170)])
    assert groups[0].total_units == 170 and not marks


def test_lines_outside_notice_are_ignored() -> None:
    qna = _source("공급호수 : 300호", kind=DocumentKind.QNA)
    groups, _ = _total(qna)
    assert groups[0].total_units is None


def _ratio(*sources: SourceDocument, rents: list[RentCondition] | None = None):
    result = set_notice_line_values(
        sources, rents if rents is not None else [_rent(1), _rent(2)], []
    )
    return result.rent_conditions, result.marks


def test_single_market_rate_fills_empty_rents() -> None:
    line = (
        "한국토지주택공사가 주택을 매입하여 시중 시세 30% 수준의 임대조건으로 저렴하게 임대"  # 전북
    )
    rents, _ = _ratio(_source(line))
    assert [r.market_rate_ratio for r in rents] == [
        MarketRateRatio(min=0.3, max=0.3, source_text="시세 30%")
    ] * 2
    assert "C-aaaaaaaa-0001" in rents[0].evidence_clause_ids


def test_mixed_or_range_market_rates_are_left() -> None:
    jeju = _source(
        "ㅇ 임대조건은 시중 전세시세의 40% 수준(2,3순위는 50% 수준)으로",
        table="임대조건 | 시중 시세의 40% (임대보증금 100만원) | 시중 시세의 50%",
    )
    rents, marks = _ratio(jeju)
    assert all(r.market_rate_ratio is None for r in rents)
    assert any("P6b 시세 비율 여럿" in m for m in marks)

    rents, marks = _ratio(_source("임대조건은 시세의 60~80% 수준"))
    assert all(r.market_rate_ratio is None for r in rents)


def test_existing_market_rate_is_kept() -> None:
    llm = MarketRateRatio(min=0.3, max=0.3, source_text="시세 30% 수준")
    rents, marks = _ratio(_source("시중 시세 30% 수준"), rents=[_rent(1, llm), _rent(2)])
    assert rents[0].market_rate_ratio == llm and rents[1].market_rate_ratio is not None
    assert not marks

    other = MarketRateRatio(min=0.4, max=0.4, source_text="시세 40%")
    rents, marks = _ratio(_source("시중 시세 30% 수준"), rents=[_rent(1, other), _rent(2)])
    assert rents[1].market_rate_ratio is None
    assert any("P6b 시세 비율 다름" in m for m in marks)

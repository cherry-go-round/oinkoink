"""주택목록 행 → 주택, 모집단위 연결(285). LLM을 부르지 않는다."""

from oinkoink_ai.extract import SourceDocument, build_bundles
from oinkoink_ai.extract.houses import build_houses
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.schema.codes import (
    ClauseKind,
    DocumentKind,
    FailureReason,
    LocatorKind,
    RecruitUnitKind,
    SupplyFrame,
    ValidationStatus,
)
from oinkoink_ai.schema.models import Clause, RecruitUnit

NV = "NV-TEST-1"


def _unit(name: str, *, sigungu: str | None = None, gu: str | None = None) -> RecruitUnit:
    return RecruitUnit(
        recruit_unit_id=f"RU-{name.replace(' ', '')}",
        notice_version_id=NV,
        recruit_group_id="RG-1",
        unit_kind=RecruitUnitKind.HOUSE_GROUP,
        name=name,
        sigungu=sigungu,
        gu=gu,
        criteria_group="DEFAULT",
        evidence_clause_ids=["C-aaaaaaaa-0001"],
        natural_key=name,
    )


def _sheet(*rows: list[tuple[str, str]], kind: DocumentKind = DocumentKind.HOUSE_LIST):
    clauses = []
    extras = {}
    for number, cells in enumerate(rows, 2):
        clause_id = f"C-aaaaaaaa-s1-r{number:05d}"
        text = " | ".join(f"{header}: {value}" for header, value in cells)
        clauses.append(
            Clause(
                clause_id=clause_id,
                document_id="DOC-aaaaaaaa",
                locator_kind=LocatorKind.SHEET_ROW,
                sheet_name="목록",
                row_index=number,
                text=text,
                section_path=["목록"],
                clause_kind=ClauseKind.DATA,
                topic="목록",
                text_hash="0" * 64,
            )
        )
        extras[clause_id] = ClauseExtra(sheet_cells=tuple(cells))
    return SourceDocument(kind, clauses, extras)


GOOD_ROW = [
    ("번호", "1"),
    ("자치구", "강동구"),
    ("주택명", "현도빌리지6"),
    ("소재지 주소", "서울 강동구 아리수로 8"),
    ("동", "101"),
    ("호", "0203"),
    ("전용면적(㎡)", "33.92"),
]


def test_builds_house_from_row() -> None:
    built = build_houses([_sheet(GOOD_ROW)], [_unit("강동")], SupplyFrame.UNIT, NV, rule_revision=2)

    [house] = built.houses
    assert house.house_id == "HO-aaaaaaaa-s1-r00002"
    assert house.recruit_unit_id == "RU-강동"
    assert house.address == "서울 강동구 아리수로 8"
    assert (house.building_name, house.dong, house.ho) == ("현도빌리지6", "101", "0203")
    assert house.exclusive_area_m2 == 33.92
    assert house.validation_status == ValidationStatus.PASSED
    assert house.evidence_clause_ids == ["C-aaaaaaaa-s1-r00002"]
    assert house.natural_key == "서울 강동구 아리수로 8|101|0203"
    assert house.rule_revision == 2


def test_lh_header_with_spaces_is_read() -> None:
    row = [("순번", "1"), ("주 소", "제주시 거로길 50"), ("동", "5002"), ("전용 면적(㎡)", "25.6")]

    [house] = build_houses([_sheet(row)], [_unit("제주시")], SupplyFrame.UNIT, NV).houses

    assert house.address == "제주시 거로길 50" and house.exclusive_area_m2 == 25.6


def test_partly_unreadable_rows_stay_unresolved() -> None:
    no_address = [("번호", "1"), ("호", "101")]
    no_unit_number = [("주소", "주소 2")]
    bad_area = [("주소", "주소 3"), ("호", "103"), ("전용면적", "확인 필요")]

    houses = build_houses(
        [_sheet(no_address, no_unit_number, bad_area)], [_unit("전체")], SupplyFrame.UNIT, NV
    ).houses

    assert len(houses) == 3
    assert all(h.validation_status == ValidationStatus.UNRESOLVED for h in houses)
    assert all(h.failure_reasons == [FailureReason.SCHEMA_INVALID] for h in houses)
    assert houses[0].address == "" and houses[2].exclusive_area_m2 is None


def test_total_and_note_rows_are_not_houses() -> None:
    rows = [[("번호", "합계"), ("호", "37")], [("번호", "※ 계약 전 확인")]]

    assert build_houses([_sheet(*rows)], [_unit("전체")], SupplyFrame.UNIT, NV).houses == []


def test_not_unit_frame_keeps_rows_without_houses() -> None:
    built = build_houses([_sheet(GOOD_ROW)], [_unit("단지")], SupplyFrame.COMPLEX, NV)

    assert built.houses == [] and built.not_unit_rows == 1


def test_other_document_kinds_are_ignored() -> None:
    source = _sheet(GOOD_ROW, kind=DocumentKind.APPENDIX)

    assert build_houses([source], [_unit("전체")], SupplyFrame.UNIT, NV).houses == []


def test_many_units_match_by_group_value() -> None:
    units = [_unit("강동권", sigungu="강동구"), _unit("강남권", sigungu="강남구")]

    [house] = build_houses([_sheet(GOOD_ROW)], units, SupplyFrame.UNIT, NV).houses

    assert house.recruit_unit_id == "RU-강동권"


def test_lh_house_group_matches_unit_name() -> None:
    row = [("주소", "주소 1"), ("호", "101"), ("주택군", "제주시 동지역")]
    units = [_unit("제주시 동지역"), _unit("서귀포시")]

    [house] = build_houses([_sheet(row)], units, SupplyFrame.UNIT, NV).houses

    assert house.recruit_unit_id == "RU-제주시동지역"


def test_ambiguous_or_unknown_group_is_recorded_not_saved() -> None:
    unknown = [("주소", "주소 1"), ("호", "101"), ("자치구", "중랑구")]
    ambiguous = [("주소", "주소 2"), ("호", "102"), ("자치구", "강동구")]
    units = [_unit("강동1", sigungu="강동구"), _unit("강동2", sigungu="강동구")]

    built = build_houses([_sheet(unknown, ambiguous)], units, SupplyFrame.UNIT, NV)

    assert built.houses == []
    assert built.unmatched_clause_ids == ["C-aaaaaaaa-s1-r00002", "C-aaaaaaaa-s1-r00003"]


def test_duplicate_rows_get_distinct_keys() -> None:
    row = [("주소", "주소 1"), ("호", "101")]

    houses = build_houses([_sheet(row, row)], [_unit("전체")], SupplyFrame.UNIT, NV).houses

    assert [h.natural_key for h in houses] == ["주소 1|-|101", "주소 1|-|101|3"]


def test_house_list_does_not_change_bundles(make_clause, make_document) -> None:
    """주택목록 행은 LLM 묶음에 들어가지 않는다. 묶음 id와 본문이 그대로라 크레딧이 늘지 않는다."""
    notice = make_document([make_clause("C-bbbbbbbb-0001", "신청자격 " + "가" * 300, ["■ 자격"])])

    alone = build_bundles(notice)
    with_list = build_bundles(notice, [_sheet(GOOD_ROW)])

    assert [(b.bundle_id, b.text, b.evidence_ids) for b in with_list] == [
        (b.bundle_id, b.text, b.evidence_ids) for b in alone
    ]

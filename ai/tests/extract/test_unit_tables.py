"""모집 대상 표 → 전용면적·모집호수(394). 표는 실제 공고 html 모양이다."""

from datetime import date

from oinkoink_ai.extract import SourceDocument
from oinkoink_ai.extract.unit_tables import build_table_allocations, set_unit_table_values
from oinkoink_ai.parse.document import ClauseExtra, build_clauses
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    ClauseKind,
    DocumentKind,
    LocatorKind,
    RecruitUnitKind,
    RentAttachKind,
    RentStructure,
    SupplyClass,
    ValueStatus,
)
from oinkoink_ai.schema.models import (
    ApplyTrack,
    Clause,
    RecruitGroup,
    RecruitUnit,
    RentCondition,
    SupplyAllocation,
)

NV = "NV-TEST-1"
TABLE_ID = "C-aaaaaaaa-0016"
HEAD = (
    '<thead><tr><td rowspan="2">단지명</td><td rowspan="2">주택형</td>'
    '<td colspan="2">세대당 계약면적(㎡)</td><td rowspan="2">건설 호수</td>'
    '<td rowspan="2">대기중인 예비자수</td><td rowspan="2">모집할 예비자수</td></tr>'
    "<tr><td>주거전용</td><td>합계</td></tr></thead>"
)


def _row(name: str, house_type: str, area: str, built: str, waiting: str, count: str) -> str:
    cells = [name, house_type, area, "50.0", built, waiting, count]
    return "<tr>" + "".join(f"<td>{cell}</td>" for cell in cells) + "</tr>"


GONGJU = (
    f"<table>{HEAD}<tbody>"
    + _row("공주덕성 그린시티빌", "35", "35.85", "159", "0", "100")
    + _row("공주덕성 그린시티빌", "41", "40.89", "27", "0", "20")
    + _row("공주신한1차", "42", "42.54", "57", "0", "50")
    + "</tbody></table>"
)
# 익산: 모집할 예비자수 170이 두 행을 합친 칸이다
IKSAN = (
    f"<table>{HEAD}<tbody>"
    '<tr><td rowspan="2">익산한스빌</td><td>26A</td><td>26.5195</td><td>50.8</td><td>486</td>'
    '<td rowspan="2">0</td><td rowspan="2">170</td></tr>'
    "<tr><td>26B</td><td>26.4673</td><td>50.7</td><td>43</td></tr>"
    "</tbody></table>"
)
# 763: 주택 구분·청약 구분 칸이 따로 있고 호수가 우선·일반으로 나뉜다
GH = (
    '<table><thead><tr><td rowspan="2">단지명</td><td colspan="2">공급형</td>'
    '<td colspan="2">모집 호수</td><td rowspan="2">주거 전용</td></tr>'
    "<tr><td>주택 구분</td><td>청약 구분</td><td>우선 공급</td><td>일반 공급</td></tr></thead>"
    "<tbody>"
    "<tr><td>평택 고덕</td><td>18</td><td>18A1</td><td>1</td><td>20</td><td>18.570</td></tr>"
    "<tr><td>평택 고덕</td><td>26</td><td>26B</td><td>-</td><td>4</td><td>26.730</td></tr>"
    "</tbody></table>"
)


def _source(*tables: str) -> SourceDocument:
    clauses = []
    extras = {}
    for n, html in enumerate(tables):
        clause_id = f"C-aaaaaaaa-{n + 16:04d}"
        clauses.append(
            Clause(
                clause_id=clause_id,
                document_id="DOC-aaaaaaaa",
                locator_kind=LocatorKind.PDF_BLOCK,
                page_index=0,
                bbox=[0.0, 0.0, 1.0, 1.0],
                text="표",
                section_path=["2. 모집대상 주택"],
                clause_kind=ClauseKind.GUIDE,
                topic="표",
                text_hash="0" * 64,
            )
        )
        extras[clause_id] = ClauseExtra(category="table", html=html)
    return SourceDocument(DocumentKind.NOTICE, clauses, extras)


def _unit(name: str) -> RecruitUnit:
    return RecruitUnit(
        recruit_unit_id=f"RU-{name.replace(' ', '')}",
        notice_version_id=NV,
        recruit_group_id="RG-1",
        unit_kind=RecruitUnitKind.COMPLEX,
        name=name,
        criteria_group="DEFAULT",
        evidence_clause_ids=["C-aaaaaaaa-0001"],
        natural_key=name,
    )


def _rent(house_type: str, unit: RecruitUnit, n: int = 1) -> RentCondition:
    return RentCondition(
        rent_condition_id=f"RC-aaaaaaaa-B07-{n:02d}",
        notice_version_id=NV,
        attach_kind=RentAttachKind.HOUSE_TYPE,
        recruit_unit_id=unit.recruit_unit_id,
        house_type=house_type,
        applies_if_key="ALL",
        rent_structure=RentStructure.DEPOSIT_MONTHLY,
        value_status=next(iter(ValueStatus)),
        amount_basis_date=date(2026, 11, 4),
        evidence_clause_ids=["C-aaaaaaaa-0038"],
        natural_key=f"{house_type}|{n}",
    )


def _group() -> RecruitGroup:
    return RecruitGroup(
        recruit_group_id="RG-1",
        notice_version_id=NV,
        name="전체",
        display_order=1,
        evidence_clause_ids=["C-aaaaaaaa-0001"],
        natural_key="전체",
    )


def _set(source, rents, units, *, groups=None, allocations=()):
    return set_unit_table_values(
        [source], rents, groups if groups is not None else [_group()], units, allocations
    )


def test_area_goes_to_same_complex_and_house_type() -> None:
    first, second = _unit("공주덕성 그린시티빌"), _unit("공주신한1차")
    result = _set(
        _source(GONGJU),
        [_rent("35", first, 1), _rent("41", first, 2), _rent("42", second, 3)],
        [first, second],
    )
    assert [r.exclusive_area_m2 for r in result.rent_conditions] == [35.85, 40.89, 42.54]
    assert TABLE_ID in result.rent_conditions[0].evidence_clause_ids


def test_house_type_of_other_complex_is_not_used() -> None:
    unit = _unit("다른단지")
    result = _set(_source(GONGJU), [_rent("35", unit)], [unit])
    assert result.rent_conditions[0].exclusive_area_m2 is None
    assert any("P6b 면적 없음" in mark for mark in result.marks)


def test_rent_of_two_house_types_needs_one_area() -> None:
    """익산 "26A 26B"는 면적이 달라 하나로 정할 수 없다."""
    unit = _unit("익산한스빌")
    result = _set(_source(IKSAN), [_rent("26A 26B", unit)], [unit])
    assert result.rent_conditions[0].exclusive_area_m2 is None
    assert any("P6b 면적 여럿" in mark for mark in result.marks)


def test_area_reads_either_type_column() -> None:
    unit = _unit("평택 고덕")
    result = _set(_source(GH), [_rent("18A1", unit, 1), _rent("26B", unit, 2)], [unit])
    assert [r.exclusive_area_m2 for r in result.rent_conditions] == [18.57, 26.73]


def test_total_units_skips_built_and_waiting_counts() -> None:
    result = _set(_source(GONGJU), [], [_unit("공주신한1차")])
    assert result.recruit_groups[0].total_units == 170


def test_merged_count_cell_is_counted_once() -> None:
    result = _set(_source(IKSAN), [], [_unit("익산한스빌")])
    assert result.recruit_groups[0].total_units == 170


def test_split_count_columns_are_added() -> None:
    result = _set(_source(GH), [], [_unit("평택 고덕")])
    assert result.recruit_groups[0].total_units == 25


def test_total_units_is_left_when_supply_allocations_exist() -> None:
    allocation = SupplyAllocation.model_construct()
    result = _set(_source(GONGJU), [], [_unit("공주신한1차")], allocations=[allocation])
    assert result.recruit_groups[0].total_units is None


def test_same_row_in_two_tables_is_not_added() -> None:
    result = _set(_source(GONGJU, GONGJU), [], [_unit("공주신한1차")])
    assert result.recruit_groups[0].total_units is None
    assert any("P6b 호수 겹침" in mark for mark in result.marks)


def test_count_that_is_not_a_number_leaves_total_empty() -> None:
    broken = GONGJU.replace("<td>100</td>", "<td>100 별도</td>")
    result = _set(_source(broken), [], [_unit("공주신한1차")])
    assert result.recruit_groups[0].total_units is None


def test_table_without_type_column_is_ignored() -> None:
    table = (
        "<table><thead><tr><td>구분</td><td>모집 호수</td></tr></thead><tbody>"
        "<tr><td>전체</td><td>30</td></tr></tbody></table>"
    )
    result = _set(_source(table), [], [_unit("단지")])
    assert result.recruit_groups[0].total_units is None


# 정선(496): Upstage가 머리글을 뭉개 「주거전용」 칸이 없고(「예 비 주거 자 전용」) 머리글 칸 수가
# 데이터 행보다 많다. 데이터 행은 주거전용·주거공용·기타공용·주차장·합계 순서다
JEONGSEON = (
    '<table><thead><tr><td rowspan="3">공급 형별</td><td rowspan="3">공급 대상</td>'
    '<td rowspan="3">공 급 호 수</td><td rowspan="3">예 비 주거 자 전용</td>'
    '<td rowspan="3" colspan="5">세대 당 계약면적(㎡)</td><td colspan="2">임대조건</td></tr>'
    "<tr><td>주거 공용</td><td>합계</td></tr>"
    "<tr><td>계</td><td>계약금</td><td>잔금</td><td>월 임대료</td></tr></thead><tbody>"
    "<tr><td>31A</td><td>대학생</td><td>1</td><td>6</td><td>31.79</td><td>15.4425</td>"
    "<td>4.7614</td><td>19.4014</td><td>71.3953</td><td>16,286,000</td><td>88,210</td></tr>"
    "<tr><td>44A</td><td>신혼부부</td><td>29</td><td>10</td><td>44.77</td><td>21.1599</td>"
    "<td>6.7056</td><td>27.3231</td><td>99.9586</td><td>25,600,000</td><td>120,000</td></tr>"
    "</tbody></table>"
)


def test_broken_area_header_is_read_by_sum_check() -> None:
    unit = _unit("정선사북")
    result = _set(_source(JEONGSEON), [_rent("31A", unit, 1), _rent("44A", unit, 2)], [unit])
    assert [r.exclusive_area_m2 for r in result.rent_conditions] == [31.79, 44.77]
    # 머리글과 칸 수가 다른 행의 호수는 세지 않는다
    assert result.recruit_groups[0].total_units is None


def test_sum_check_skips_integer_counts() -> None:
    """호수 칸 「8 · 8 · 16」은 합이 맞아도 면적이 아니다(SH 298109)."""
    table = (
        "<table><thead><tr><td>주택형</td><td>공급 면적</td><td>우선</td><td>일반</td>"
        "<td>계</td></tr></thead><tbody>"
        "<tr><td>41</td><td>-</td><td>8</td><td>8</td><td>16</td></tr></tbody></table>"
    )
    unit = _unit("단지")
    result = _set(_source(table), [_rent("41", unit)], [unit])
    assert result.rent_conditions[0].exclusive_area_m2 is None


def _element(n: int, page: int, html: str) -> dict:
    box = [{"x": 0.1, "y": 0.1}, {"x": 0.9, "y": 0.1}, {"x": 0.9, "y": 0.9}, {"x": 0.1, "y": 0.9}]
    return {
        "id": n,
        "page": page,
        "category": "table",
        "content": {"text": "", "html": html, "markdown": ""},
        "coordinates": box,
    }


def test_table_continued_on_next_page_is_read_with_first_head() -> None:
    """514 GH 839: 쪽을 넘긴 표의 뒤 블록(머리행 없음, 왼쪽 rowspan 열 빠짐)도 첫 블록
    머리글로 읽는다."""

    head = (
        "<thead><tr><td>단지명</td><td>주택형</td><td>주거전용</td><td>모집호수</td></tr></thead>"
    )
    first = f"<table>{head}<tbody><tr><td>평택 고덕</td><td>26A</td><td>26.51</td><td>10</td></tr>"
    second = "<table><tbody><tr><td>36B</td><td>36.12</td><td>5</td></tr></tbody></table>"
    clauses, extras = build_clauses(
        {"elements": [_element(0, 1, first + "</tbody></table>"), _element(1, 2, second)]},
        "DOC-aaaaaaaa",
        "a" * 64,
    )
    source = SourceDocument(DocumentKind.NOTICE, clauses, extras)
    unit = _unit("평택 고덕")

    values = _set(source, [_rent("26A", unit, 1), _rent("36B", unit, 2)], [unit])

    assert [r.exclusive_area_m2 for r in values.rent_conditions] == [26.51, 36.12]
    assert values.recruit_groups[0].total_units == 15
    second_block = next(
        c.clause_id for c in clauses if c.page_index == 1 and c.parent_clause_id is None
    )
    assert second_block in values.rent_conditions[1].evidence_clause_ids


# ---- 684 모집대상 표 → 공급 배정 ----------------------------------------------------------------
# 동탄(NV-LH-2015122300020958-1) 모양: 첫 블록에만 머리행.
# 뒤 블록은 빈 thead이고 쪽을 넘는 rowspan이라 단지 칸이 빈다
RECRUIT_HEAD = (
    "<thead><tr><td>단지</td><td>공급형별</td><td>공급대상</td><td>건설 호수</td>"
    "<td>모집 인원</td><td>주거 전용</td></tr></thead>"
)
RECRUIT_FIRST = (
    f"<table>{RECRUIT_HEAD}<tbody>"
    "<tr><td>합계</td><td></td><td></td><td>6,779</td><td>829</td><td></td></tr>"
    '<tr><td rowspan="2">화성동탄2 A4-1블록</td><td>16A</td><td>대학생 청년</td><td>450</td>'
    "<td>58</td><td>16.30</td></tr>"
    "<tr><td>23A-S~23C-S</td><td>청년</td><td>26</td><td>5</td><td>23.19</td></tr>"
    "</tbody></table>"
)
RECRUIT_NEXT = (
    "<table><thead></thead><tbody>"
    '<tr><td rowspan="2"></td><td>26A</td><td>청년 주거급여수급자</td><td>430</td>'
    "<td>40</td><td>26.64</td></tr>"
    "<tr><td>26B</td><td>고령자</td><td>12</td><td>-</td><td>26.70</td></tr>"
    "<tr><td>화성동탄2 C26블록</td><td>21A형</td><td>대학생 청년 산단근로자</td><td>192</td>"
    "<td>33</td><td>21.81</td></tr>"
    "</tbody></table>"
)


def _track(label: str, applicant: ApplicantType, n: int) -> ApplyTrack:
    return ApplyTrack(
        apply_track_id=f"AT-TEST-1-t{n}",
        notice_version_id=NV,
        applicant_type=applicant,
        supply_class=SupplyClass.GENERAL,
        criteria_group="DEFAULT",
        apply_unit=ApplyUnit.HOUSE_TYPE,
        source_label=label,
        evidence_clause_ids=["C-aaaaaaaa-0001"],
        natural_key=f"{applicant}|GENERAL|t{n}",
    )


TRACKS = [
    _track("대학생", ApplicantType.STUDENT, 1),
    _track("청년", ApplicantType.YOUTH, 2),
    _track("주거급여수급자", ApplicantType.OTHER, 3),
    _track("고령자", ApplicantType.ELDERLY, 4),
    _track("산업단지 근로자", ApplicantType.OTHER, 5),
]


def _allocations(source, units, tracks=TRACKS, existing=()):
    return build_table_allocations([source], units, tracks, existing)


def test_recruit_table_continued_without_head_makes_allocations() -> None:
    a4, c26 = _unit("A4-1블록"), _unit("C26블록")
    result = _allocations(_source(RECRUIT_FIRST, RECRUIT_NEXT), [a4, c26])

    rows = {
        (a.recruit_unit_id, a.house_type, a.apply_track_id): a for a in result.supply_allocations
    }
    # 뒤 블록의 빈 단지 칸은 앞 행(화성동탄2 A4-1블록)을 이어 쓴다
    assert rows[(a4.recruit_unit_id, "26A", "AT-TEST-1-t2")].units == 40
    assert rows[(a4.recruit_unit_id, "26A", "AT-TEST-1-t3")].units == 40
    # 계층 여럿은 같은 묶음 id(통합 추첨), 하나면 묶음 없음
    assert rows[(a4.recruit_unit_id, "16A", "AT-TEST-1-t1")].allocation_group_id == (
        rows[(a4.recruit_unit_id, "16A", "AT-TEST-1-t2")].allocation_group_id
    )
    assert rows[(a4.recruit_unit_id, "23A-S~23C-S", "AT-TEST-1-t2")].allocation_group_id is None
    # 「산단근로자」는 「산업단지 근로자」 경로다
    assert rows[(c26.recruit_unit_id, "21A형", "AT-TEST-1-t5")].units == 33
    # 모집 인원 「-」은 만들지 않는다(P19)
    assert not any(a.house_type == "26B" for a in result.supply_allocations)
    assert len(result.supply_allocations) == 8
    # 근거는 그 행이 있는 블록
    assert rows[(c26.recruit_unit_id, "21A형", "AT-TEST-1-t1")].evidence_clause_ids == [
        "C-aaaaaaaa-0017"
    ]


def test_recruit_table_row_without_matching_track_is_left() -> None:
    a4 = _unit("A4-1블록")
    tracks = [t for t in TRACKS if t.source_label != "주거급여수급자"]

    result = _allocations(_source(RECRUIT_FIRST, RECRUIT_NEXT), [a4], tracks)

    assert not any(a.house_type == "26A" for a in result.supply_allocations)
    assert any("경로 못 맞춤" in m and "26A" in m for m in result.marks)
    assert any("모집단위 없음" in m for m in result.marks)  # C26블록 모집단위가 없다


def test_recruit_table_is_ignored_when_allocations_exist() -> None:
    a4 = _unit("A4-1블록")
    existing = SupplyAllocation(
        supply_allocation_id="SA-aaaaaaaa-01",
        notice_version_id=NV,
        recruit_unit_id=a4.recruit_unit_id,
        house_type="16A",
        apply_track_id="AT-TEST-1-t2",
        units=3,
        evidence_clause_ids=["C-aaaaaaaa-0016"],
        natural_key="x",
    )

    result = _allocations(_source(RECRUIT_FIRST, RECRUIT_NEXT), [a4], existing=[existing])

    assert result.supply_allocations == [existing]


def test_continued_recruit_table_area_uses_first_head() -> None:
    """이어지는 블록의 첫 행이 머리글로 읽히지 않고 면적이 들어간다."""
    a4 = _unit("화성동탄2 A4-1블록")
    values = _set(_source(RECRUIT_FIRST, RECRUIT_NEXT), [_rent("26A", a4)], [a4])
    assert values.rent_conditions[0].exclusive_area_m2 == 26.64


def test_same_complex_in_two_units_shares_one_group() -> None:
    """같은 단지가 모집단위 둘로 잡히면 한 물량으로 묶는다(동탄 A4-1블록 두 개)."""
    short, full = _unit("A4-1블록"), _unit("화성동탄2 A4-1블록")
    result = _allocations(_source(RECRUIT_FIRST), [short, full])

    single = [a for a in result.supply_allocations if a.house_type == "23A-S~23C-S"]
    assert {a.recruit_unit_id for a in single} == {short.recruit_unit_id, full.recruit_unit_id}
    assert len({a.allocation_group_id for a in single}) == 1
    assert single[0].allocation_group_id is not None
    assert any("모집단위 여럿" in m for m in result.marks)


def test_waitlist_table_without_target_column_makes_allocations() -> None:
    """879 국민임대: 공급대상 칸 없는 「모집할 예비자수」 표로 행마다 배정을 만든다(예비 호수 같음).
    단지명으로 모집단위를 맞추고, 경로가 여럿이면 같은 묶음 id로 나눠 쓴다."""
    deoksung, shinhan = _unit("공주덕성 그린시티빌"), _unit("공주신한1차")
    one = [TRACKS[0]]

    result = _allocations(_source(GONGJU), [deoksung, shinhan], one)

    assert [
        (a.recruit_unit_id, a.house_type, a.units, a.waitlist_units, a.allocation_group_id)
        for a in result.supply_allocations
    ] == [
        (deoksung.recruit_unit_id, "35", 100, 100, None),
        (deoksung.recruit_unit_id, "41", 20, 20, None),
        (shinhan.recruit_unit_id, "42", 50, 50, None),
    ]
    shared = _allocations(_source(GONGJU), [deoksung, shinhan], TRACKS[:2])
    assert len(shared.supply_allocations) == 6
    assert shared.supply_allocations[0].allocation_group_id == (
        shared.supply_allocations[1].allocation_group_id
    )


def test_waitlist_table_shared_count_and_stated_total() -> None:
    """879: 두 행이 나눠 쓰는 호수 칸(rowspan)은 같은 묶음 id다. 머리글 합계와 행 합이 다르면
    만들지 않는다. 단지를 못 맞추면 표시만 남긴다."""
    iksan = _unit("익산한스빌")

    result = _allocations(_source(IKSAN), [iksan], [TRACKS[0]])

    assert [(a.house_type, a.units) for a in result.supply_allocations] == [
        ("26A", 170),
        ("26B", 170),
    ]
    groups = {a.allocation_group_id for a in result.supply_allocations}
    assert len(groups) == 1 and None not in groups

    stated = GONGJU.replace("모집할 예비자수", "모집할 예비자수 (200)")
    wrong = _allocations(
        _source(stated), [_unit("공주덕성 그린시티빌"), _unit("공주신한1차")], [TRACKS[0]]
    )
    assert wrong.supply_allocations == []
    assert any("머리글 200, 행 합 170" in m for m in wrong.marks)

    lost = _allocations(_source(GONGJU), [_unit("다른단지"), _unit("또다른단지")], [TRACKS[0]])
    assert lost.supply_allocations == []
    assert any("배정 모집단위 없음" in m for m in lost.marks)

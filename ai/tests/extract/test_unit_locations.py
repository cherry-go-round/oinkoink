"""공고 주소 → 모집단위 시·도·시·군(492). 표와 줄은 실제 공고 원문 모양이다."""

from oinkoink_ai.extract import SourceDocument
from oinkoink_ai.extract.unit_locations import set_unit_locations
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.schema.codes import ClauseKind, DocumentKind, LocatorKind, RecruitUnitKind
from oinkoink_ai.schema.models import Clause, RecruitUnit

NV = "NV-TEST-1"
HEAD = (
    "<thead><tr><td>단지명</td><td>단 지 위 치</td><td>건설호수</td><td>최초입주</td></tr></thead>"
)
# 공주 2쪽 표(C-9164abc5-0013)
GONGJU = (
    f"<table>{HEAD}<tbody>"
    "<tr><td>공주덕성 그린시티빌</td><td>충남 공주시 관골2길 24-5</td><td>499호</td>"
    "<td>‘99.08</td></tr>"
    "<tr><td>공주신한1차</td><td>충청남도 공주시 의당면 연수원길 115-21(청룡리640-1)</td>"
    "<td>496호</td><td>‘10.05</td></tr>"
    "</tbody></table>"
)
GIMJE = (
    f"<table>{HEAD}<tbody>"
    "<tr><td>김제하동</td><td>전북특별자치도 김제시 하동1길 127 (하동 579)</td>"
    "<td>1개동 79호</td><td>'09.05</td></tr>"
    "</tbody></table>"
)
# 임대조건 표: 단지명은 있지만 위치 칸이 없다
RENT = (
    "<table><thead><tr><td>단지명</td><td>전용면적</td><td>임대보증금</td></tr></thead>"
    "<tbody><tr><td>공주신한1차</td><td>42</td><td>10,212,000</td></tr></tbody></table>"
)
# 전세임대 지역본부 표: 주소 칸은 있지만 단지 칸이 없다
OFFICES = (
    "<table><thead><tr><td>지역본부</td><td>관할 지역</td><td>주소</td></tr></thead>"
    "<tbody><tr><td>서울지역본부</td><td>서울</td><td>서울특별시 강남구 선릉로 121길 12</td></tr>"
    "</tbody></table>"
)


def _clause(n: int, text: str) -> Clause:
    return Clause(
        clause_id=f"C-aaaaaaaa-{n:04d}",
        document_id="DOC-aaaaaaaa",
        locator_kind=LocatorKind.PDF_BLOCK,
        page_index=0,
        bbox=[0.0, 0.0, 1.0, 1.0],
        text=text,
        section_path=["1. 공급 개요"],
        clause_kind=ClauseKind.GUIDE,
        topic="개요",
        text_hash="0" * 64,
    )


def _source(tables: tuple[str, ...] = (), lines: tuple[str, ...] = ()) -> SourceDocument:
    clauses = []
    extras = {}
    for n, html in enumerate(tables, 10):
        clause = _clause(n, "표")
        clauses.append(clause)
        extras[clause.clause_id] = ClauseExtra(category="table", html=html)
    for n, text in enumerate(lines, 50):
        clause = _clause(n, text)
        clauses.append(clause)
        extras[clause.clause_id] = ClauseExtra(category="paragraph")
    return SourceDocument(DocumentKind.NOTICE, clauses, extras)


def _unit(
    name: str,
    kind: RecruitUnitKind = RecruitUnitKind.COMPLEX,
    sido: str | None = None,
    sigungu: str | None = None,
) -> RecruitUnit:
    return RecruitUnit(
        recruit_unit_id=f"RU-{name.replace(' ', '')}",
        notice_version_id=NV,
        recruit_group_id="RG-1",
        unit_kind=kind,
        name=name,
        sido=sido,
        sigungu=sigungu,
        criteria_group="DEFAULT",
        evidence_clause_ids=["C-aaaaaaaa-0001"],
        natural_key=f"{name}|{sigungu or '-'}",
    )


def _places(units: list[RecruitUnit]) -> list[tuple[str | None, str | None]]:
    return [(u.sido, u.sigungu) for u in units]


def test_fills_from_complex_table_with_full_sido_name() -> None:
    units = [_unit("공주덕성 그린시티빌"), _unit("공주신한1차")]

    result = set_unit_locations([_source((RENT, GONGJU))], units)

    # 「충남」도 정식 이름으로 쓴다. 판정은 사용자 근무지(정식 이름)와 글자로 비교한다
    assert _places(result.recruit_units) == [("충청남도", "공주시"), ("충청남도", "공주시")]
    assert result.recruit_units[0].evidence_clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0011"]
    assert result.recruit_units[0].natural_key == "공주덕성 그린시티빌|-"


def test_fills_only_empty_fields_and_keeps_natural_key() -> None:
    units = [_unit("김제하동"), _unit("김제하동", sigungu="김제시")]

    result = set_unit_locations([_source((GIMJE,))], units)

    assert _places(result.recruit_units) == [("전북특별자치도", "김제시")] * 2
    assert [u.natural_key for u in result.recruit_units] == ["김제하동|-", "김제하동|김제시"]


def test_replaces_value_that_differs_from_full_source_address() -> None:
    # 530: 원문 표 주소가 시·군까지 갖췄으면 이미 있는 값이 달라도 바로잡는다
    unit = _unit("공주신한1차", sigungu="논산시")

    result = set_unit_locations([_source((GONGJU,))], [unit])

    assert _places(result.recruit_units) == [("충청남도", "공주시")]
    assert result.recruit_units[0].natural_key == "공주신한1차|논산시"
    assert any(
        "시·군·구 바꿈" in mark and "논산시 → 충청남도 공주시" in mark for mark in result.marks
    )


def test_keeps_value_when_source_address_has_no_city() -> None:
    no_city = GONGJU.replace("충청남도 공주시 의당면", "충청남도 의당면")
    unit = _unit("공주신한1차", sido="충청남도", sigungu="논산시")

    result = set_unit_locations([_source((no_city,))], [unit])

    assert result.recruit_units == [unit]


def test_matches_row_by_contained_name() -> None:
    result = set_unit_locations([_source((GONGJU,))], [_unit("공주덕성")])

    assert _places(result.recruit_units) == [("충청남도", "공주시")]


def test_skips_rows_that_point_to_different_places() -> None:
    other = GONGJU.replace("공주신한1차", "공주덕성 그린시티빌").replace(
        "충청남도 공주시", "충청남도 논산시"
    )

    result = set_unit_locations([_source((other,))], [_unit("공주덕성 그린시티빌")])

    assert _places(result.recruit_units) == [(None, None)]
    assert any("지역 여럿(표)" in mark for mark in result.marks)


def test_skips_rows_when_one_address_has_no_city() -> None:
    """시·군·구가 빈 후보와 있는 후보가 섞여도 기록만 남기고 넘어간다(858, LH 2015122300021064)."""
    mixed = GONGJU.replace("공주신한1차", "공주덕성 그린시티빌").replace(
        "충청남도 공주시 의당면", "충청남도 의당면"
    )

    result = set_unit_locations([_source((mixed,))], [_unit("공주덕성 그린시티빌")])

    assert _places(result.recruit_units) == [(None, None)]
    assert any("지역 여럿(표)" in mark for mark in result.marks)


def test_fills_single_complex_from_build_site_line() -> None:
    line = "1. 건설위치 : 강원특별자치도 정선군 사북6길 8"
    office = "※ 서류제출 장소(등기우편 발송 주소) : 24365 강원특별자치도 춘천시 공지로 337"

    result = set_unit_locations([_source(lines=(line, office))], [_unit("행복주택")])

    assert _places(result.recruit_units) == [("강원특별자치도", "정선군")]
    assert result.recruit_units[0].evidence_clause_ids[-1] == "C-aaaaaaaa-0050"


def test_build_site_line_needs_single_complex() -> None:
    line = "1. 건설위치 : 강원특별자치도 정선군 사북6길 8"
    units = [_unit("행복주택"), _unit("국민임대")]

    result = set_unit_locations([_source(lines=(line,))], units)

    assert _places(result.recruit_units) == [(None, None), (None, None)]


def test_fills_sido_from_text_when_only_city_is_known() -> None:
    unit = _unit("제주시", kind=RecruitUnitKind.HOUSE_GROUP, sigungu="제주시")
    line = "| 제주지역본부 주거복지사업팀 | 제주특별자치도 제주시 전농로 100, 1층 |"

    result = set_unit_locations([_source(lines=(line,))], [unit])

    assert _places(result.recruit_units) == [("제주특별자치도", "제주시")]


def test_does_not_guess_sido_for_district_or_conflicting_text() -> None:
    district = _unit("중구", kind=RecruitUnitKind.HOUSE_GROUP, sigungu="중구")
    city = _unit("고성군", kind=RecruitUnitKind.HOUSE_GROUP, sigungu="고성군")
    lines = ("서울특별시 중구 세종대로 110", "강원 고성군 거진읍, 경남 고성군 고성읍")

    result = set_unit_locations([_source(lines=lines)], [district, city])

    assert _places(result.recruit_units) == [(None, "중구"), (None, "고성군")]
    assert any("시·도 여럿" in mark for mark in result.marks)


def test_leaves_units_without_address() -> None:
    whole = _unit("전체", kind=RecruitUnitKind.REGION)
    capital = _unit("수도권 (서울, 경기, 인천)", kind=RecruitUnitKind.REGION)

    result = set_unit_locations([_source((OFFICES,))], [whole, capital])

    assert result.recruit_units == [whole, capital]
    assert result.marks == []


# GH 845(786과 같은 양식): 관할 사무소 표와 머리글이 세로인 단지 개요 표
GH_OFFICE = (
    '<table><thead><tr><td colspan="4">관할 사무소 및 신청문의 안내</td></tr>'
    '<tr><td rowspan="2">단지명</td><td colspan="2">관할사무소</td>'
    '<td rowspan="2">신청문의 전화번호</td></tr><tr><td>사무소명</td><td>주소</td></tr></thead>'
    "<tbody><tr><td>(의정부) 탑석센트럴자이</td>"
    "<td>주택관리공단(주) 경기주택도시공사 임대주택지원단</td>"
    "<td>경기도 오산시 수청로 30-13, 401호 (세교프라자)</td><td>031-378-1040</td></tr>"
    "</tbody></table>"
)
GH_OVERVIEW = (
    "<table><thead><tr><td>구 분</td><td>(의정부)</td></tr></thead><tbody>"
    "<tr><td>위 치</td><td>경기도 의정부시 용민로 10</td></tr>"
    "<tr><td>공급호수</td><td>총 16동 2,571세대 중 1동 164세대</td></tr>"
    "<tr><td>최초입주</td><td>‘22년 3월</td></tr></tbody></table>"
)
# SH428 51~52쪽 주소표(일부)
SH_ADDRESSES = (
    "<table><thead><tr><td>공급구분</td><td>공급단지</td><td>사업주체</td><td>주소</td>"
    "<td>난방방식</td></tr></thead><tbody>"
    "<tr><td>재공급</td><td>은뜨락(서울리츠1호)</td><td>서울리츠1호</td>"
    "<td>서울특별시 은평구 통일로 972 (진관동, 은뜨락)</td><td>개별난방</td></tr>"
    "<tr><td>재공급</td><td>우디안4단지</td><td>서울주택도시개발공사</td>"
    "<td>서울특별시 중랑구 신내역로 160 (신내동, 우디안4단지)</td><td>개별난방</td></tr>"
    "<tr><td>재공급</td><td>사가정센트럴아이파크</td><td>서울특별시</td>"
    "<td>서울특별시 중랑구 동일로92길 40 (면목동, 사가정 센트럴 아이파크)</td>"
    "<td>개별난방</td></tr>"
    "</tbody></table>"
)


def test_office_address_column_is_not_complex_address() -> None:
    result = set_unit_locations([_source((GH_OFFICE,))], [_unit("탑석센트럴자이")])

    assert _places(result.recruit_units) == [(None, None)]


def test_single_complex_uses_vertical_overview_table() -> None:
    result = set_unit_locations([_source((GH_OFFICE, GH_OVERVIEW))], [_unit("탑석센트럴자이")])

    assert _places(result.recruit_units) == [("경기도", "의정부시")]


def test_vertical_table_corrects_office_city_filled_by_llm() -> None:
    unit = _unit("탑석센트럴자이", sido="경기도", sigungu="오산시")

    result = set_unit_locations([_source((GH_OFFICE, GH_OVERVIEW))], [unit])

    assert _places(result.recruit_units) == [("경기도", "의정부시")]
    assert any("오산시 → 경기도 의정부시" in mark for mark in result.marks)


def test_vertical_office_table_is_not_read() -> None:
    office = (
        "<table><tbody><tr><td>관리사무소</td><td>임대주택지원단</td></tr>"
        "<tr><td>주 소</td><td>경기도 오산시 수청로 30-13</td></tr></tbody></table>"
    )

    result = set_unit_locations([_source((office,))], [_unit("탑석센트럴자이")])

    assert _places(result.recruit_units) == [(None, None)]


def test_address_table_corrects_district_from_broken_merged_cell() -> None:
    units = [
        _unit("사가정센트럴 아이파크", sigungu="은평구"),
        _unit("우디안4단지 중랑구", sigungu="은평구"),
        _unit("은뜨락 (서울리츠1호)", sigungu="은평구"),
    ]

    result = set_unit_locations([_source((SH_ADDRESSES,))], units)

    assert _places(result.recruit_units) == [
        ("서울특별시", "중랑구"),
        ("서울특별시", "중랑구"),
        ("서울특별시", "은평구"),
    ]
    assert sum("시·군·구 바꿈" in mark for mark in result.marks) == 2

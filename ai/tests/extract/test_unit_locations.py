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


def test_keeps_value_that_differs_from_source() -> None:
    unit = _unit("공주신한1차", sigungu="논산시")

    result = set_unit_locations([_source((GONGJU,))], [unit])

    assert result.recruit_units == [unit]
    assert any("시·군·구 다름" in mark for mark in result.marks)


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

"""평면도 화면·응답 읽기(623). 조각은 11/09~10 실제 화면에서 떠 와 줄였다."""

import pytest

from oinkoink_ai.floor_plan.gh_web import parse_gh_floor_plans, parse_gh_house_type
from oinkoink_ai.floor_plan.lh_web import build_lh_image_url, parse_lh_floor_plans
from oinkoink_ai.floor_plan.models import FloorPlanSource
from oinkoink_ai.floor_plan.myhome import (
    build_building_keywords,
    build_keywords,
    parse_myhome_house_type,
)
from oinkoink_ai.floor_plan.names import build_road_key, clean_complex_name, split_region

# 정선사북 행복주택(NV-LH-2015122300020995). 주석 줄이 먼저 있고, 투시도 칸·다른 분류 항목이 섞인다
LH_HTML = """
<script>
// \tvar wrtancFloorplan = JSON.parse('[[{"htyNna":"주석","cmnAhflSn":1}]]');
\tvar wrtancFloorplan = JSON.parse('[[{"cmnAhflSz":1333197,"htyNna":"31A(청년)",\
"cmnAhflNm":"31A_평면도정선사북1029.jpg","cmnPhyAhflNm":"2025103064124842.jpg","sbdLgoNo":"C02993",\
"cmnAhflSn":64124842,"lsSplInfUplFlDsCd":"09","persCmnAhflSn":64124846,\
"cmnAhflPth":"/Files/upload/2025/LSE/10/30/","lsSplInfUplFlDsCdNm":"평면도"},\
{"htyNna":"44A(신혼부부등)","cmnAhflNm":"44A_평면도정선사북1029.jpg","cmnAhflSn":64124845,\
"lsSplInfUplFlDsCd":"09"},{"htyNna":"44A(신혼부부등)","cmnAhflNm":"44A_평면도정선사북1029.jpg",\
"cmnAhflSn":64124845,"lsSplInfUplFlDsCd":"09"},\
{"htyNna":"44A","cmnAhflNm":"배치도.jpg","cmnAhflSn":7,"lsSplInfUplFlDsCd":"02"}]]');
\tvar dsSch = {};
</script>
"""

# 탑석센트럴자이 장기전세(GH 845). 배치도 탭과 평면도 탭 두 개
GH_HTML = """
<li><button type="button" onclick="javascript:fn_chgSn('2009104','310247','1','2021')"
 data-show="img1tab1" class="on" title="선택됨">배치도</button></li>
<li><button type="button" onclick="javascript:fn_chgSn('2009104','1213377','3','2022')"
 data-show="img6tab1" class="" title="선택안됨" >평면도(참고 이미지 49A)</button></li>
<li><button type="button" data-show="img7tab1">평면도(참고 이미지 49B)</button></li>
<div id="img1tab1"><img src="https://cdn.gh.example/selectAtchImage.do?atchFileSn=310247"></div>
<div id="img6tab1">
  <img src="https://cdn.gh.example/selectAtchImage.do?bizCd=2009104&amp;atchFileSn=1213377">
</div>
<div id="img7tab1"><img src="https://cdn.gh.example/selectAtchImage.do?atchFileSn=1213378"></div>
"""


def test_parse_lh_floor_plans_reads_live_line_only() -> None:
    items, tab_count = parse_lh_floor_plans(LH_HTML)

    assert [(i.file_sn, i.house_type, i.file_name, i.tab_index) for i in items] == [
        ("64124842", "31A(청년)", "31A_평면도정선사북1029.jpg", 0),
        ("64124845", "44A(신혼부부등)", "44A_평면도정선사북1029.jpg", 0),
    ]
    assert tab_count == 1


def test_parse_lh_floor_plans_keeps_complex_tab() -> None:
    html = (
        '\tvar wrtancFloorplan = JSON.parse(\'[[{"htyNna":"36","cmnAhflSn":1,'
        '"lsSplInfUplFlDsCd":"09"}],[{"htyNna":"46","cmnAhflSn":2,'
        '"lsSplInfUplFlDsCd":"09"}]]\');'
    )

    items, tab_count = parse_lh_floor_plans(html)

    assert [(i.file_sn, i.tab_index) for i in items] == [("1", 0), ("2", 1)]
    assert tab_count == 2


@pytest.mark.parametrize(
    "html",
    [
        "\tvar wrtancFloorplan = JSON.parse('[[]]');",  # 기존 단지 예비입주자 모집
        "<html>변수 없음</html>",  # 매입임대
        "\tvar wrtancFloorplan = JSON.parse('[[{깨진');",
    ],
)
def test_parse_lh_floor_plans_empty(html: str) -> None:
    assert parse_lh_floor_plans(html)[0] == []


def test_build_lh_image_url() -> None:
    info = {"cmnAhflPth": "/Files/upload_dec/2025/LSE/10/30/", "cmnPhyAhflNm": "20251030.jpg"}

    assert build_lh_image_url("https://lh.example/", info) == (
        "https://lh.example/upload/Files/upload_dec/2025/LSE/10/30/20251030.jpg"
    )
    assert build_lh_image_url("https://lh.example", {"cmnAhflPth": ""}) is None
    assert build_lh_image_url("https://lh.example", None) is None


def test_parse_gh_floor_plans_picks_floor_plan_tabs() -> None:
    refs = parse_gh_floor_plans(GH_HTML)

    assert {r.complex_name for r in refs} == {None}  # 단지 묶음(tab1)에 지구명 칸이 없다
    assert [(r.source, r.house_type, r.file_name, r.image_url) for r in refs] == [
        (
            FloorPlanSource.GH_NOTICE,
            "49A",
            "평면도(참고 이미지 49A)",
            "https://cdn.gh.example/selectAtchImage.do?bizCd=2009104&atchFileSn=1213377",
        ),
        (
            FloorPlanSource.GH_NOTICE,
            "49B",
            "평면도(참고 이미지 49B)",
            "https://cdn.gh.example/selectAtchImage.do?atchFileSn=1213378",
        ),
    ]


# GH 839(여러 지구). 지구마다 `<div id="tabN">` 묶음과 「지구명」이 있다
GH_MULTI_HTML = """
<div id="tab1" class=""><table><tr><th scope="row">지구명</th>
<td class="txt_l">안양관양 경기행복주택</td></tr></table>
<button type="button" data-show="img6tab1">평면도[16A 대학/청년]</button>
<div id="img6tab1"><img src="https://cdn.gh.example/a.do?atchFileSn=8935"></div>
</div>
<div id="tab2" class=""><table><tr><th scope="row">지구명</th>
<td class="txt_l">다산역 경기행복주택</td></tr></table>
<button type="button" data-show="img6tab2">세대평면도[16A1 기숙사]</button>
<div id="img6tab2"><img src="https://cdn.gh.example/a.do?atchFileSn=59387"></div>
</div>
"""


def test_parse_gh_floor_plans_names_complex_by_tab_group() -> None:
    refs = parse_gh_floor_plans(GH_MULTI_HTML)

    assert [(r.complex_name, r.house_type) for r in refs] == [
        ("안양관양 경기행복주택", "16A"),
        ("다산역 경기행복주택", "16A1"),
    ]


def test_parse_gh_floor_plans_leaves_single_complex_unnamed() -> None:
    # 845: 지구가 하나면 지구명이 모집단위 이름과 달라도 보이게 비운다
    html = (
        '<div id="tab1"><table><tr><th scope="row">지구명</th>'
        "<td>재건축 매입임대(의정부 송산) 49형</td></tr></table>"
        '<button type="button" data-show="img6tab1">평면도(참고 이미지 49A)</button>'
        '<div id="img6tab1"><img src="https://cdn.gh.example/a.do?atchFileSn=1"></div></div>'
    )

    refs = parse_gh_floor_plans(html)

    assert [(r.complex_name, r.house_type) for r in refs] == [(None, "49A")]


@pytest.mark.parametrize(
    ("label", "expected"),
    [
        ("평면도(참고 이미지 49A)", "49A"),
        ("평면도[16A 대학/청년]", "16A"),
        ("평면도[26B2 청년(장애인)]", "26B2"),
        ("평면도[26A2, B, 청년]", "26A2"),
        ("세대평면도(22B 고령자)", "22B"),
        ("세대평면도(36A 신혼부부,한부모가족)", "36A"),
        ("평면도(참고)", None),
        ("세대평면도[16A1 기숙사]", "16A1"),
        ("17타입 평면도", "17"),
        ("36ABC평면도", "36ABC"),
        ("평면도", None),
    ],
)
def test_parse_gh_house_type(label: str, expected: str | None) -> None:
    assert parse_gh_house_type(label) == expected


@pytest.mark.parametrize(
    ("description", "expected"),
    [
        ("서울시 강남구_LH강남3단지_국민임대_36L평면도", "36L"),
        ("남원시-남원노암주공-11A평면도", "11A"),
        ("서울시 강남구_LH강남3단지_영구임대_29L 29Le(고령자)평면도", "29L 29Le(고령자)"),
        ("20평형평면도", "20평형"),
        ("형별평면도", None),
        ("익산시_한스빌단지_단위평면도", None),
        ("광주광역시 북구 광주오치1 43.92", "43.92"),
        ("익산시한스빌단지_102동평면도", None),
        ("2020040739543465.jpg", None),
    ],
)
def test_parse_myhome_house_type(description: str, expected: str | None) -> None:
    assert parse_myhome_house_type(description) == expected


@pytest.mark.parametrize(
    ("name", "address", "expected"),
    [
        ("인천논현 2단지 국민임대", "인천광역시 남동구 은봉로166번길 27", ["인천논현", "논현"]),
        ("평택송화 국민임대", "경기도 평택시 송탄로 1", ["평택송화", "송화"]),
        ("강릉교동2", "강원특별자치도 강릉시 가작로 85", ["강릉교동", "교동"]),
        ("광주 오치1", "전남광주통합특별시 북구 서하로194번길 6", ["광주오치", "오치"]),
        ("공주덕성그린시티빌(부도)", "충청남도 공주시 관골2길 24-5",
         ["공주덕성그린시티빌", "덕성그린시티빌", "덕성"]),
    ],
)  # fmt: skip
def test_build_keywords(name: str, address: str, expected: list[str]) -> None:
    region = split_region(address)
    assert region is not None
    assert build_keywords(name, *region) == expected


@pytest.mark.parametrize(
    ("address", "expected"),
    [
        ("전남광주통합특별시 북구 중문로 55(우산동,우산주공3차아파트)", ["주공"]),
        ("전남광주통합특별시 북구 삼정로 7(두암동,율곡타운아파트,두암주공2단지아파트)",
         ["율곡타운", "주공"]),
        ("전남광주통합특별시 여수시 미평로 77(미평동,미평주공아파트)", ["주공"]),
        ("충청남도 공주시 관골2길 24-5(신관동,덕성그린시티빌)", ["덕성그린시티빌"]),
        ("충청남도 공주시 관골2길 24-5", []),
    ],
)  # fmt: skip
def test_build_building_keywords(address: str, expected: list[str]) -> None:
    assert build_building_keywords(address) == expected


def test_build_road_key_and_region() -> None:
    assert build_road_key("인천광역시 남동구 은봉로166번길 27(논현동,범마을)") == "은봉로166번길27"
    assert build_road_key("충청남도 공주시 관골2길 24-5") == "관골2길24-5"
    assert build_road_key("강원특별자치도 강릉시 교동 123") is None
    assert split_region("광주광역시 북구 서하로194번길 6") == (
        "전남광주통합특별시",
        ["북구", "서하로194번길", "6"],
    )


@pytest.mark.parametrize(
    ("name", "drop", "expected"),
    [
        ("(효창6)_서울리츠2호 용산데시앙포레", (), "용산데시앙포레"),
        ("꿈의숲 롯데캐슬 (미아4)_서울리츠2호", (), "꿈의숲롯데캐슬"),
        ("우디안4단지 중랑구", ("중랑구",), "우디안4단지"),
        ("강동리엔파크 11단지", (), "강동리엔파크11단지"),
    ],
)
def test_clean_complex_name_for_sh(name: str, drop: tuple[str, ...], expected: str) -> None:
    assert clean_complex_name(name, drop_words=drop) == expected

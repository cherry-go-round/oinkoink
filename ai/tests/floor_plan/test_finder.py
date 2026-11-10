"""출처 순서·단지 맞추기·robots(623). 네 사이트를 가짜 HTTP로 흉내 낸다."""

import json
from urllib.parse import parse_qs, urlsplit

import httpx2
import pytest

from oinkoink_ai.core.config import Settings
from oinkoink_ai.floor_plan import (
    FloorPlanClient,
    FloorPlanFinder,
    FloorPlanSource,
    FloorPlanTarget,
    NoticeComplex,
    RecruitComplex,
)
from oinkoink_ai.floor_plan.sh_houseinfo import SHHouseInfoFinder
from oinkoink_ai.schema.codes import Agency

LH = "https://lh.example"
MYHOME = "https://myhome.example"
SH = "https://sh.example"
GH = "https://gh.example"
LH_PLAN = (
    '\tvar wrtancFloorplan = JSON.parse(\'[[{"htyNna":"31A(청년)","cmnAhflNm":"31A.jpg",'
    '"cmnAhflSn":64124842,"lsSplInfUplFlDsCd":"09"}]]\');'
)
LH_EMPTY = "\tvar wrtancFloorplan = JSON.parse('[[]]');"
NONSAN = {
    "hsmpSn": 30700038,
    "atchFileId": "FLE00006074",
    "rnAdres": "인천광역시 남동구 은봉로166번길 27",
}


class FakeSites:
    def __init__(
        self, *, robots: str = "User-agent: *\nDisallow: /upload\n", houses=None, keyword="논현"
    ):
        self.robots = robots
        self.keyword = keyword
        self.houses = houses if houses is not None else [NONSAN]
        self.paths: list[str] = []

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        parts = urlsplit(str(request.url))
        self.paths.append(f"{parts.hostname}{parts.path}")
        form = {k: v[0] for k, v in parse_qs(request.content.decode()).items()}
        query = {k: v[0] for k, v in parse_qs(parts.query).items()}
        if parts.path == "/robots.txt":
            return httpx2.Response(200, text=self.robots)
        if parts.hostname == "lh.example" and parts.path == "/plan":
            return httpx2.Response(200, text=LH_PLAN)
        if parts.hostname == "lh.example" and parts.path == "/empty":
            return httpx2.Response(200, text=LH_EMPTY)
        if parts.path == "/lhapply/getFilePath.do":
            path = {"cmnAhflPth": "/Files/upload_dec/2025/", "cmnPhyAhflNm": "a.jpg"}
            return httpx2.Response(200, json=path)
        if parts.path == "/hws/com/cde/selectBrtcSisngn.do":
            code = {"code": "28", "value": "인천광역시"}
            if query["com_searchType"] == "SIGNGU_CODE":
                code = {"code": "200", "value": "남동구"}
            return httpx2.Response(200, text=json.dumps({"result": [code]}))
        if parts.path == "/hws/portal/sch/selectRentalHouseInfoList.do":
            assert (form["brtcCode"], form["signguCode"]) == ("28", "200")
            rows = self.houses if form["hsmpNm"] == self.keyword else []
            return httpx2.Response(200, json={"resultCnt": len(rows), "resultList": rows})
        if parts.path == "/hws/portal/sch/selectImageList.do":
            images = [
                {"fileSe": "04", "fileSn": 1, "fileCn": "논현_39A평면도", "orginlFileNm": "39A"},
                {"fileSe": "02", "fileSn": 2, "fileCn": "단지배치도"},
            ]
            return httpx2.Response(200, json={"imgList": images})
        if parts.path == "/houseinfo/main/selectSearchList.do":
            rows = [
                {
                    "biznsCd": "30168",
                    "nm": "강동리엔파크 14단지",
                    "etc1": "강동구",
                    "addr": "서울특별시 강동구 고덕로98길 160 ",
                },
                {"biznsCd": "999", "nm": "강동리엔파크 14단지", "etc1": "송파구"},
            ]
            return httpx2.Response(200, json={"result5": rows if form["keyword"] else []})
        if parts.path == "/houseinfo/map/selectSplyTyInfo.do":
            return httpx2.Response(200, json={"result": [{"splyTy": "17"}, {"splyTy": "29S"}]})
        if parts.path == "/houseinfo/map/selectSplyTyImgInfo.do":
            name = f"{form['splyTy']}.jpg"
            image = {"imgNm": form["splyTy"], "imgPath": "/upload/lease/", "imgNewFileNm": name}
            return httpx2.Response(200, json={"result": [image]})
        return httpx2.Response(404)


@pytest.fixture
def settings(monkeypatch: pytest.MonkeyPatch) -> Settings:
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)
    return Settings(
        lh_web_base_url=LH,
        myhome_base_url=MYHOME,
        sh_base_url=SH,
        floor_plan_request_interval_seconds=0,
        floor_plan_max_attempts=1,
    )


def _finder(settings: Settings, sites: FakeSites) -> FloorPlanFinder:
    client = FloorPlanClient(
        settings,
        http_client=httpx2.Client(transport=httpx2.MockTransport(sites)),
        sleep=lambda _: None,
    )
    return FloorPlanFinder(client, settings)


NONHYEON = NoticeComplex(
    "인천논현 2단지 국민임대",
    "인천광역시 남동구 은봉로166번길 27(논현동,범마을 휴먼시아 논현동)",
    "인천광역시 남동구 은봉로166번길 27",
)


def test_lh_notice_page_first(settings: Settings) -> None:
    sites = FakeSites()
    target = FloorPlanTarget("NV-LH-1-1", Agency.LH, f"{LH}/plan", complexes=[NONHYEON])

    search = _finder(settings, sites).fetch_floor_plans(target)

    assert [(r.source, r.house_type, r.image_url) for r in search.refs] == [
        (FloorPlanSource.LH_NOTICE, "31A(청년)", f"{LH}/upload/Files/upload_dec/2025/a.jpg")
    ]
    # 단지 하나 공고는 단지 이름을 비운다(화면이 공고 평면도를 모두 보인다)
    assert search.refs[0].complex_name is None
    assert search.complexes == 0  # 공고 화면에 있으면 마이홈포털을 부르지 않는다
    assert not any(p.startswith("myhome.example/hws") for p in sites.paths)


@pytest.mark.parametrize(
    "houses",
    [
        [NONSAN],
        # 같은 단지가 공급유형마다 한 행씩 나오고 이미지 묶음은 한 행에만 있다(광주 하남주공)
        [{**NONSAN, "atchFileId": "XXX"}, NONSAN, {**NONSAN, "rnAdres": "다른로 1"}],
    ],
)
def test_lh_falls_back_to_myhome_by_address(settings: Settings, houses: list[dict]) -> None:
    sites = FakeSites(houses=houses)
    target = FloorPlanTarget("NV-LH-1-1", Agency.LH, f"{LH}/empty", complexes=[NONHYEON])

    search = _finder(settings, sites).fetch_floor_plans(target)

    assert [(r.source, r.house_type, r.file_name, r.complex_name) for r in search.refs] == [
        (FloorPlanSource.MYHOME, "39A", "39A", None)
    ]
    assert search.refs[0].image_url == (
        f"{MYHOME}/jfile/preview.do?fileId=FLE00006074&fileSeq=1&beanId=null&uploadPathKey="
    )
    assert (search.complexes, search.complexes_matched, search.errors) == (1, 1, 0)


@pytest.mark.parametrize(
    "houses",
    [
        [],  # 없음
        [{**NONSAN, "rnAdres": "인천광역시 남동구 다른로 1"}],  # 주소가 다름
        [NONSAN, {**NONSAN, "hsmpSn": 2}],  # 주소가 같은 단지가 둘
        [{**NONSAN, "atchFileId": "XXX"}],  # 이미지 없음
    ],
)
def test_myhome_skips_unclear_house(settings: Settings, houses: list[dict]) -> None:
    sites = FakeSites(houses=houses)
    target = FloorPlanTarget("NV-LH-1-1", Agency.LH, None, complexes=[NONHYEON])

    search = _finder(settings, sites).fetch_floor_plans(target)

    assert search.refs == []
    assert (search.complexes, search.complexes_matched) == (1, 0)


def test_myhome_keeps_complex_name_when_notice_has_many(settings: Settings) -> None:
    sites = FakeSites()
    address = "인천광역시 남동구 만수로 1"
    other = NoticeComplex("인천만수 1단지", address, address)
    target = FloorPlanTarget("NV-LH-1-1", Agency.LH, None, complexes=[NONHYEON, other])

    search = _finder(settings, sites).fetch_floor_plans(target)

    assert {r.complex_name for r in search.refs} == {"인천논현 2단지 국민임대"}
    assert (search.complexes, search.complexes_matched) == (2, 1)


def test_myhome_finds_house_by_building_name_in_address(settings: Settings) -> None:
    # 광주우산3: 마이홈포털에는 「주공3차아파트」로 올라 있어 단지 이름 낱말로는 못 찾는다
    sites = FakeSites(houses=[{**NONSAN, "hsmpNm": "주공3차아파트"}], keyword="주공")
    complex_info = NoticeComplex(
        "인천만수3",
        "인천광역시 남동구 은봉로166번길 27(만수동,만수주공3차아파트)",
        "인천광역시 남동구 은봉로166번길 27",
    )
    target = FloorPlanTarget("NV-LH-1-1", Agency.LH, None, complexes=[complex_info])

    search = _finder(settings, sites).fetch_floor_plans(target)

    assert [(r.source, r.house_type) for r in search.refs] == [(FloorPlanSource.MYHOME, "39A")]


def test_sh_matches_by_gu_and_uses_houseinfo_path(settings: Settings) -> None:
    sites = FakeSites()
    unit = RecruitComplex("강동리엔파크 14단지", "강동구")
    target = FloorPlanTarget("NV-SH-1-1", Agency.SH, None, recruit_complexes=[unit])

    search = _finder(settings, sites).fetch_floor_plans(target)

    assert [(r.source, r.house_type, r.image_url) for r in search.refs] == [
        (FloorPlanSource.SH_HOUSEINFO, "17", f"{SH}/houseinfo/upload/lease/17.jpg"),
        (FloorPlanSource.SH_HOUSEINFO, "29S", f"{SH}/houseinfo/upload/lease/29S.jpg"),
    ]
    assert {r.complex_name for r in search.refs} == {"강동리엔파크 14단지"}


def test_sh_find_complex_returns_row_with_address(settings: Settings) -> None:
    client = FloorPlanClient(
        settings,
        http_client=httpx2.Client(transport=httpx2.MockTransport(FakeSites())),
        sleep=lambda _: None,
    )
    finder = SHHouseInfoFinder(client, SH)

    row = finder.find_complex(RecruitComplex("강동리엔파크 14단지", "강동구"))

    assert row is not None and row["addr"].strip() == "서울특별시 강동구 고덕로98길 160"
    assert finder.find_complex(RecruitComplex("강동리엔파크 14단지", "송파구"))["biznsCd"] == "999"
    assert finder.find_complex(RecruitComplex("강동리엔파크 14단지", "중구")) is None


def test_robots_block_is_counted_not_raised(settings: Settings) -> None:
    sites = FakeSites(robots="User-agent: *\nDisallow: /\n")
    target = FloorPlanTarget("NV-LH-1-1", Agency.LH, f"{LH}/plan", complexes=[NONHYEON])

    search = _finder(settings, sites).fetch_floor_plans(target)

    assert search.refs == []
    assert search.errors == 2  # 공고 화면, 마이홈포털 단지 하나
    assert [p for p in sites.paths if not p.endswith("/robots.txt")] == []

"""GH 어댑터 + 공통 흐름을 녹화한 청약센터 HTML(tests/fixtures/gh)로 시험한다(296)."""

import re
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx2
import pytest

from oinkoink_ai.collect import GHCollector, GHNoticeClient, collect_notices
from oinkoink_ai.collect.base import recheck_notice
from oinkoink_ai.collect.gh import decide_attachment_use, parse_attachments, parse_gh_complexes
from oinkoink_ai.collect.models import AttachmentUse, ComplexInfo, ListedNotice
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import Agency, CollectStatus, DocumentKind, FileFormat
from oinkoink_ai.store.object_store import MemoryObjectStore

from .conftest import JPG, PDF, make_zip

FIXTURES = Path(__file__).parents[1] / "fixtures" / "gh"
BASE = "https://gh.example"
CDN = "https://cdn.gh.example"
HWP = bytes.fromhex("D0CF11E0A1B11AE1") + b"\x00" * 64 + b"HWP Document File"
ZIP = make_zip({"form.hwp": HWP})
ROBOTS = "User-agent: *\nAllow: /*\n"
EMPTY_LIST = '<p class="total_txt">총게시물 : <b class="color_blue">0</b></p><table></table>'


def _file_names() -> dict[tuple[str, str], str]:
    names = {}
    for path in FIXTURES.glob("view_*.html"):
        text = path.read_text("utf-8")
        for item in parse_attachments(text):
            query = parse_qs(item["query"])
            names[(query["pbancNo"][0], query["atchFileDtlSn"][0])] = item["name"]
    return names


class FakeGH:
    """녹화 HTML을 돌려주는 가짜 GH 청약센터·CDN."""

    def __init__(self, robots: str = ROBOTS, cdn_robots: str = ROBOTS) -> None:
        self.robots = {"gh.example": robots, "cdn.gh.example": cdn_robots}
        self.requests: list[httpx2.Request] = []
        self.names = _file_names()

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        parts = urlsplit(str(request.url))
        query = {k: v[0] for k, v in parse_qs(parts.query).items()}
        if parts.path == "/robots.txt":
            return httpx2.Response(200, text=self.robots[parts.hostname])
        if parts.path.endswith("/selectPbancRentHouseList.do"):
            category = f"cate{query['searchCate']}_" if "searchCate" in query else ""
            path = FIXTURES / f"list_{category}page{query['pageIndex']}.html"
            return httpx2.Response(
                200, text=path.read_text("utf-8") if path.exists() else EMPTY_LIST
            )
        if parts.path.endswith("/selectPbancDetailView.do"):
            path = FIXTURES / f"view_{query['pbancNo']}.html"
            return (
                httpx2.Response(200, text=path.read_text("utf-8"))
                if path.exists()
                else httpx2.Response(404)
            )
        if parts.hostname == "cdn.gh.example" and parts.path.endswith("/selectFileDown.do"):
            name = self.names[(query["pbancNo"], query["atchFileDtlSn"])]
            extension = name.rsplit(".", 1)[-1]
            return httpx2.Response(
                200, content={"hwp": HWP, "zip": ZIP, "jpg": JPG}.get(extension, PDF)
            )
        return httpx2.Response(404)

    def list_page_numbers(self) -> list[str]:
        return [
            parse_qs(r.url.query.decode())["pageIndex"][0]
            for r in self.requests
            if r.url.path.endswith("/selectPbancRentHouseList.do")
        ]


@pytest.fixture
def fake_gh() -> FakeGH:
    return FakeGH()


def _client(make_settings, handler, **settings) -> GHNoticeClient:
    return GHNoticeClient(
        make_settings(
            gh_base_url=BASE,
            gh_download_base_url=CDN,
            gh_request_interval_seconds=0,
            **settings,
        ),
        http_client=httpx2.Client(transport=httpx2.MockTransport(handler)),
        sleep=lambda _: None,
    )


def _listed(pbanc_no: str, kind: str = "01", biz: str = "행복주택") -> ListedNotice:
    return ListedNotice(
        Agency.GH,
        pbanc_no,
        "녹화 글",
        None,
        date(2025, 1, 24),
        {"previewYn": "N", "pbancNo": pbanc_no, "pbancKndCd": kind, "bizTyNm": biz},
    )


def _collect_one(make_settings, fake_gh: FakeGH, pbanc_no: str):
    class _OneNotice(GHCollector):
        def fetch_notices(self, start, end):
            return [_listed(pbanc_no)]

    with _client(make_settings, fake_gh) as client:
        result = collect_notices(
            _OneNotice(client), MemoryObjectStore(), date(2020, 1, 1), date(2026, 11, 2)
        )
    [notice] = result.notices
    return notice, {f.source_label: f for f in notice.files}


def test_lists_rows_with_category_region_and_raw_title(make_settings, fake_gh: FakeGH) -> None:
    with _client(make_settings, fake_gh) as client:
        notices = GHCollector(client).fetch_notices(date(2026, 4, 20), date(2026, 11, 2))

    assert [n.source_notice_id for n in notices][:2] == ["839", "811"]
    first = notices[0]
    assert first.agency is Agency.GH
    assert first.title == "'26년 하반기 경기행복주택 예비입주자 추가모집 공고"
    assert first.posted_on == date(2026, 10, 16)
    assert first.listing == {
        "pbancNo": "839",
        "pbancKndCd": "01",
        "bizTyNm": "행복주택",
        "previewYn": "N",
        "region": "성남시",
        "deadline": "2026-10-28",
        "state": "접수마감",
    }
    assert first.closes_on == date(2026, 10, 28) and first.is_closed  # deadline·state(518)
    assert first.post_url is not None
    assert first.post_url.startswith(f"{BASE}/sb/sr/sr7150/selectPbancDetailView.do?previewYn=N")
    assert "pbancNo=839" in first.post_url
    corrected = next(n for n in notices if n.source_notice_id == "788")
    assert corrected.title.startswith("[정정공고]")  # 정정 표기는 원값 그대로
    assert corrected.listing["pbancKndCd"] == "02"


def test_filters_by_period_and_stops_when_whole_page_is_old(make_settings, fake_gh) -> None:
    """날짜 필터가 없어 어댑터가 거른다. 2쪽 전체가 시작일보다 오래되어 3쪽은 받지 않는다."""
    with _client(make_settings, fake_gh) as client:
        notices = GHCollector(client).fetch_notices(date(2026, 8, 1), date(2026, 8, 31))

    assert [n.source_notice_id for n in notices] == ["811", "808"]
    assert fake_gh.list_page_numbers() == ["1", "2"]
    lists = [r for r in fake_gh.requests if r.url.path.endswith("/selectPbancRentHouseList.do")]
    assert parse_qs(lists[0].url.query.decode()) == {"pageIndex": ["1"]}


def test_keeps_paging_while_page_has_rows_in_period(make_settings, fake_gh) -> None:
    with _client(make_settings, fake_gh) as client:
        notices = GHCollector(client).fetch_notices(date(2026, 4, 3), date(2026, 11, 2))

    assert [n.source_notice_id for n in notices][-2:] == ["786", "784"]
    assert fake_gh.list_page_numbers() == ["1", "2", "3"]  # 2쪽에 기간 안 행이 있어 3쪽까지 본다


def test_stops_at_empty_page(make_settings, fake_gh: FakeGH) -> None:
    """녹화는 3쪽뿐이라 4쪽은 빈 목록이다. 총게시물 253에 못 미쳐도 멈춘다."""
    with _client(make_settings, fake_gh) as client:
        notices = GHCollector(client).fetch_notices(date(2020, 1, 1), date(2026, 11, 2))

    assert len(notices) == 30
    assert fake_gh.list_page_numbers() == ["1", "2", "3", "4"]


def test_categories_are_asked_and_stop_at_total(make_settings, fake_gh: FakeGH) -> None:
    with _client(make_settings, fake_gh) as client:
        notices = GHCollector(client, categories=["04", "06"]).fetch_notices(
            date(2020, 1, 1), date(2026, 11, 2)
        )

    assert {n.listing["bizTyNm"] for n in notices} == {"공공임대"}
    assert len(notices) == 4
    lists = [r for r in fake_gh.requests if r.url.path.endswith("/selectPbancRentHouseList.do")]
    asked = [parse_qs(r.url.query.decode()) for r in lists]
    assert asked == [
        {"pageIndex": ["1"], "searchCate": ["04"]},  # 총게시물 4라 2쪽을 받지 않는다
        {"pageIndex": ["1"], "searchCate": ["06"]},  # 0건
    ]


def test_unreadable_list_page_is_a_list_failure(make_settings) -> None:
    """화면이 바뀌어 행을 못 읽으면 "공고 없음"으로 끝내지 않는다."""

    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.url.path == "/robots.txt":
            return httpx2.Response(200, text=ROBOTS)
        return httpx2.Response(200, text="<html><body>시스템 점검 중</body></html>")

    with _client(make_settings, handler) as client:
        result = collect_notices(
            GHCollector(client), MemoryObjectStore(), date(2026, 8, 1), date(2026, 11, 2)
        )
    assert result.is_list_failed and result.notices == []


def test_happy_notice_goes_to_s3_and_skips_catalog(make_settings, fake_gh: FakeGH) -> None:
    notice, files = _collect_one(make_settings, fake_gh, "793")

    assert notice.collect_status is CollectStatus.COMPLETE
    pdf = files["[공고]다산지금A3 통합공공임대주택 입주자 모집공고_28.05.28 공고.pdf"]
    assert (pdf.document_kind, pdf.category_label) == (DocumentKind.NOTICE, "공고문(PDF)")
    assert pdf.s3_key is not None
    assert pdf.source_url.startswith(f"{CDN}/sr/sr7150/selectFileDown.do?pbancNo=793")
    hwp = files["[공고]다산지금A3 통합공공임대주택 입주자 모집공고_28.05.28 공고.hwp"]
    assert (hwp.document_kind, hwp.is_downloaded) == (DocumentKind.NOTICE, False)
    catalog = files["다산지금A3 통합공공임대주택_팸플릿.pdf"]
    assert (catalog.use, catalog.is_downloaded) == (AttachmentUse.LINK_ONLY, False)
    assert files["신청서류_다산지금A3 통합공공임대.zip"].document_kind is DocumentKind.FORM

    downloads = [r for r in fake_gh.requests if r.url.path.endswith("/selectFileDown.do")]
    assert len(downloads) == 2  # 공고문 PDF, 신청서류. HWP·팸플릿은 받지 않는다
    assert all(r.url.host == "cdn.gh.example" for r in downloads)
    assert all(
        r.headers["Referer"] == f"{BASE}/sb/sr/sr7150/selectPbancDetailView.do" for r in downloads
    )
    details = [r for r in fake_gh.requests if r.url.path.endswith("/selectPbancDetailView.do")]
    assert parse_qs(details[0].url.query.decode()) == {
        "previewYn": ["N"],
        "pbancNo": ["793"],
        "pbancKndCd": ["01"],
        "bizTyNm": ["행복주택"],
    }


def test_comparison_table_is_change_note_not_notice(make_settings, fake_gh: FakeGH) -> None:
    notice, files = _collect_one(make_settings, fake_gh, "685")

    assert notice.collect_status is CollectStatus.COMPLETE
    change = files["정정공고 신구대조표_동탄2 A93.pdf"]
    assert (change.document_kind, change.category_label) == (DocumentKind.CHANGE_NOTE, None)
    assert change.is_downloaded
    notices = [f for f in notice.files if f.document_kind is DocumentKind.NOTICE and f.s3_key]
    assert [f.source_label for f in notices] == [
        "(정정공고)화성동탄2 A93블록 동탄호수공원 자연앤자이 "
        "장기전세주택 입주자 모집공고문_250124_F.pdf"
    ]
    assert files["동탄2 A93블록 장기전세주택 카탈로그.pdf"].use is AttachmentUse.LINK_ONLY


def test_before_after_table_is_change_note(make_settings, fake_gh: FakeGH) -> None:
    _, files = _collect_one(make_settings, fake_gh, "669")

    assert files["정정 전후표(0924).pdf"].document_kind is DocumentKind.CHANGE_NOTE
    assert files["[붙임] 서류제출대상자 제출 서류 양식.hwp"].document_kind is DocumentKind.FORM


def test_post_with_two_notices_catalogs_image_and_change_note(make_settings, fake_gh) -> None:
    notice, files = _collect_one(make_settings, fake_gh, "148")

    assert notice.collect_status is CollectStatus.COMPLETE
    notices = [f for f in notice.files if f.document_kind is DocumentKind.NOTICE and f.s3_key]
    assert sorted(f.source_label for f in notices) == [
        "용인영덕 경기행복주택 입주자 모집공고(안)(정정공고).pdf",
        "용인죽전 경기행복주택 입주자 모집공고(안)(정정공고).pdf",
    ]
    assert files["경기행복주택(용인영덕)-카다록.pdf"].use is AttachmentUse.LINK_ONLY
    image = files["임대보증금 및 인대료 산정 자료001.jpg"]
    assert (image.use, image.extension) == (AttachmentUse.DISPLAY, "jpg")
    assert files["정정사항 알림1.pdf"].document_kind is DocumentKind.CHANGE_NOTE


def test_old_notice_without_gonggo_word_is_still_notice(make_settings, fake_gh: FakeGH) -> None:
    notice, files = _collect_one(make_settings, fake_gh, "141")

    assert notice.collect_status is CollectStatus.COMPLETE
    stem = (
        "평택BIX 경기행복주택 청년 및 기업체기숙사"
        "[동호추첨 선계약 후검증]입주자 및 예비입주자 추가모집"
    )
    assert files[f"{stem}.pdf"].file_format is FileFormat.PDF
    assert files[f"{stem}.pdf"].document_kind is DocumentKind.NOTICE
    assert files["붙임서식(평택BIX).zip"].document_kind is DocumentKind.FORM


def test_no_notice_in_post_is_attachment_missing(make_settings) -> None:
    """공고문이 없으면 다른 PDF를 공고문으로 고르지 않는다(185)."""
    html = (
        '<th scope="row">공고명</th><td>글</td>'
        '<a href="https://x/sr/sr7150/selectFileDown.do?pbancNo=1&atchFileDtlSn=1">'
        "위임장.pdf (10 Byte)</a>"
    )

    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.url.path == "/robots.txt":
            return httpx2.Response(200, text=ROBOTS)
        if request.url.path.endswith("/selectPbancDetailView.do"):
            return httpx2.Response(200, text=html)
        return httpx2.Response(200, content=PDF)

    class _OneNotice(GHCollector):
        def fetch_notices(self, start, end):
            return [_listed("1")]

    with _client(make_settings, handler) as client:
        result = collect_notices(
            _OneNotice(client), MemoryObjectStore(), date(2020, 1, 1), date(2026, 11, 2)
        )
    [notice] = result.notices
    assert notice.collect_status is CollectStatus.ATTACHMENT_MISSING
    assert [f.document_kind for f in notice.files] == [DocumentKind.FORM]
    assert (
        notice.files[0].source_url == f"{CDN}/sr/sr7150/selectFileDown.do?pbancNo=1&atchFileDtlSn=1"
    )


def test_error_page_in_detail_is_detail_failed(make_settings) -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.url.path == "/robots.txt":
            return httpx2.Response(200, text=ROBOTS)
        return httpx2.Response(200, text="<html><body>잘못된 접근입니다</body></html>")

    class _OneNotice(GHCollector):
        def fetch_notices(self, start, end):
            return [_listed("1")]

    with _client(make_settings, handler) as client:
        result = collect_notices(
            _OneNotice(client), MemoryObjectStore(), date(2020, 1, 1), date(2026, 11, 2)
        )
    assert result.notices[0].collect_status is CollectStatus.DETAIL_FAILED


def test_attachment_name_drops_size_and_unescapes() -> None:
    html = (FIXTURES / "view_793.html").read_text("utf-8")
    items = parse_attachments(html)
    assert all(not re.search(r"Byte\)?$", item["name"]) for item in items)
    assert parse_qs(items[0]["query"])["atchFileSn"] == ["1585316"]
    # 괄호가 든 파일명은 크기 괄호만 뗀다
    html = '<a href="/selectFileDown.do?a=1&amp;b=2"> &#039;26 공고문 (0911).hwp (63 Byte) </a>'
    assert parse_attachments(html) == [{"name": "'26 공고문 (0911).hwp", "query": "a=1&b=2"}]


@pytest.mark.parametrize(
    ("robots", "cdn_robots", "paths"),
    [
        ("User-agent: *\nDisallow: /sb\n", ROBOTS, ["/robots.txt"]),
        (ROBOTS, "User-agent: *\nDisallow: /sr\n", ["/robots.txt", "/robots.txt"]),
    ],
)
def test_robots_block_stops_before_list(make_settings, robots, cdn_robots, paths) -> None:
    fake = FakeGH(robots=robots, cdn_robots=cdn_robots)
    with _client(make_settings, fake) as client:
        with pytest.raises(ExternalServiceError) as raised:
            client.fetch_notice_list(1)
    assert raised.value.retryable is False
    assert [r.url.path for r in fake.requests] == paths


def test_robots_are_read_once_for_each_host(make_settings, fake_gh: FakeGH) -> None:
    with _client(make_settings, fake_gh) as client:
        client.fetch_notice_list(1)
        client.fetch_notice_list(2)
    robots = [r.url.host for r in fake_gh.requests if r.url.path == "/robots.txt"]
    assert robots == ["gh.example", "cdn.gh.example"]


def test_waits_between_requests(make_settings, fake_gh: FakeGH) -> None:
    waits: list[float] = []
    client = GHNoticeClient(
        make_settings(gh_base_url=BASE, gh_download_base_url=CDN, gh_request_interval_seconds=1.0),
        http_client=httpx2.Client(transport=httpx2.MockTransport(fake_gh)),
        sleep=waits.append,
        clock=lambda: 100.0,
    )
    with client:
        client.fetch_notice_list(1)
        client.fetch_notice_list(2)
    assert waits == [1.0, 1.0, 1.0]  # robots 2번 + 목록 2번 사이


def test_retries_server_error_but_not_not_found(make_settings) -> None:
    calls: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        if request.url.path == "/robots.txt":
            return httpx2.Response(200, text=ROBOTS)
        calls.append(request.url.path)
        if request.url.path.endswith("/selectPbancRentHouseList.do") and len(calls) == 1:
            return httpx2.Response(503)
        if request.url.path.endswith("/selectPbancDetailView.do"):
            return httpx2.Response(404)
        return httpx2.Response(200, text=EMPTY_LIST)

    with _client(make_settings, handler) as client:
        assert "총게시물" in client.fetch_notice_list(1)
        with pytest.raises(ExternalServiceError) as raised:
            client.fetch_notice_detail({"pbancNo": "1"})
    assert raised.value.status_code == 404
    assert len(calls) == 3  # 목록 503 → 목록 200 → 상세 404(재시도 없음)


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        (
            "'26년 하반기 경기행복주택 추가모집 공고_261016.pdf",
            ("공고문(PDF)", AttachmentUse.ANALYZE),
        ),
        (
            "(공고2026-0321)지구내주민 우선공급 입주자 모집공고 최종.PDF",
            ("공고문(PDF)", AttachmentUse.ANALYZE),
        ),
        (
            "평택BIX 경기행복주택 입주자 및 예비입주자 추가모집.pdf",
            ("공고문(PDF)", AttachmentUse.ANALYZE),
        ),
        (
            "[정정공고] 이천 하이시티 예비입주자 모집공고문.pdf",
            ("공고문(PDF)", AttachmentUse.ANALYZE),
        ),
        (
            "다산메트로3단지_모집공고문(안)(최종_수정).hwp",
            ("공고문(HWP)", AttachmentUse.NOTICE_FALLBACK),
        ),
        ("모집공고문.hwpx", ("공고문(HWP)", AttachmentUse.NOTICE_FALLBACK)),
        ("정정공고 신구대조표_동탄2 A93.pdf", (None, AttachmentUse.ANALYZE)),
        ("모집공고 변경사항 안내.pdf", (None, AttachmentUse.ANALYZE)),
        ("정정 전후표(0924).pdf", (None, AttachmentUse.ANALYZE)),
        ("입주신청서 양식(모집공고).hwp", (None, AttachmentUse.ANALYZE)),
        ("[붙임] 서류제출대상자 제출 서류 양식.hwp", (None, AttachmentUse.ANALYZE)),
        ("모집공고 일체.zip", (None, AttachmentUse.ANALYZE)),
        ("다산지금A3 통합공공임대주택_팸플릿.pdf", (None, AttachmentUse.LINK_ONLY)),
        ("카달로그(연천BIX).pdf", (None, AttachmentUse.LINK_ONLY)),
        ("광주송정복합 통합공공임대주택 카다로그.pdf", (None, AttachmentUse.LINK_ONLY)),
        ("모집공고문 요약(안내).pdf", (None, AttachmentUse.ANALYZE)),
        ("경기행복주택(용인영덕)-카다록.pdf", (None, AttachmentUse.LINK_ONLY)),
        ("모집공고 카탈로그.pdf", (None, AttachmentUse.LINK_ONLY)),
        ("임대보증금 및 인대료 산정 자료001.jpg", (None, AttachmentUse.DISPLAY)),
    ],
)
def test_decide_attachment_use(name: str, expected) -> None:
    assert decide_attachment_use(name) == expected


def _recheck_685(make_settings, fake_gh: FakeGH, known: set[str]):
    with _client(make_settings, fake_gh) as client:
        return recheck_notice(
            GHCollector(client), MemoryObjectStore(), _listed("685", "05", "장기전세"),
            frozenset(known), [], download=False,
        )  # fmt: skip


def test_recheck_compares_attachment_urls_with_update_time(make_settings, fake_gh) -> None:
    """GH는 같은 글에 정정 파일을 더한다(685: 다른 첨부는 v=20250203…, 하나만 v=20250210…, 366)."""
    with _client(make_settings, fake_gh) as client:
        detail = GHCollector(client).fetch_detail(_listed("685", "05", "장기전세"))
    urls = {ref.source_url: ref.source_label for ref in detail.attachments}
    assert all("&v=" in url for url in urls)
    later = [url for url in urls if url.endswith("v=20250210141218")]
    assert len(later) == 1

    assert not _recheck_685(make_settings, fake_gh, set(urls)).changed
    before_fix = _recheck_685(make_settings, fake_gh, set(urls) - set(later))
    assert before_fix.changed and before_fix.changed_labels == (urls[later[0]],)


# 상세의 지구 묶음(507). 뒤쪽 접수처 칸에도 「소재지」가 있다
GH_COMPLEX_HTML = """
<div id="tab1"><table>
<tr><th scope="row">지구명</th><td>화성진안1 경기행복주택</td></tr>
<tr><th scope="row">소재지</th>
<td>경기도 화성시 병점구 진안동 938 화성진안1 행복주택 1동   <a href="#">지도보기</a></td></tr>
<tr><th scope="row">입주예정월</th><td>별도안내</td></tr>
</table>
<table><tr><th>소재지</th><td>경기도 오산시 내삼미동 861-16 세교프라자 401호</td></tr></table>
</div>
<div id="tab2"><table>
<tr><th scope="row">지구명</th><td>안성공도 국민 참아름 2단지</td></tr>
<tr><th scope="row">소재지</th><td>경기도 안성시 공도읍 만정리 783-2 경기도시공사참아름</td></tr>
<tr><th scope="row">입주예정월</th><td>2027.04</td></tr>
</table></div>
<div id="tab3"><table><tr><th scope="row">지구명</th><td>소재지 없는 지구</td></tr></table></div>
"""


def test_parse_gh_complexes_reads_district_address() -> None:
    assert parse_gh_complexes(GH_COMPLEX_HTML) == [
        ComplexInfo(
            "화성진안1 경기행복주택", "경기도 화성시 병점구 진안동 938", "", "", "별도안내"
        ),
        ComplexInfo(
            "안성공도 국민 참아름 2단지", "경기도 안성시 공도읍 만정리 783-2", "", "", "2027.04"
        ),
    ]
    assert parse_gh_complexes("<html>지구 없음</html>") == []

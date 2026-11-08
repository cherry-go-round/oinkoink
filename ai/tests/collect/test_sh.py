"""SH 어댑터 + 공통 흐름을 녹화한 게시판 HTML(tests/fixtures/sh)로 시험한다(295)."""

import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx2
import pytest

from oinkoink_ai.collect import SHCollector, SHNoticeClient, collect_notices
from oinkoink_ai.collect.attachments import classify_document_kind
from oinkoink_ai.collect.models import AttachmentUse, ListedNotice
from oinkoink_ai.collect.sh import DEFAULT_SUPPLY_TYPES, decide_attachment_use
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import Agency, CollectStatus, DocumentKind, FileFormat
from oinkoink_ai.store.object_store import MemoryObjectStore

from .conftest import PDF

FIXTURES = Path(__file__).parents[1] / "fixtures" / "sh"
BASE = "https://sh.example"
HWP = bytes.fromhex("D0CF11E0A1B11AE1") + b"\x00" * 64 + b"HWP Document File"
ROBOTS = "User-agent: *\nDisallow: /admin\nDisallow: /inno\n"
EMPTY_LIST = '<p>총 <strong class="cBrown bold">0</strong>건</p><table><tbody></tbody></table>'


def _file_names() -> dict[tuple[str, str], str]:
    names = {}
    for path in FIXTURES.glob("view_*.html"):
        text = path.read_text(encoding="utf-8")
        found = re.search(r"initParam\.downList\s*=\s*(\[.*?\])\s*;", text, re.S)
        for item in json.loads(found.group(1)) if found else []:
            names[(item["seq"], item["fileSeq"])] = item["oriFileNm"]
    return names


class FakeSH:
    """녹화 HTML을 돌려주는 가짜 SH 게시판."""

    def __init__(self, robots: str = ROBOTS) -> None:
        self.robots = robots
        self.requests: list[httpx2.Request] = []
        self.names = _file_names()

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        parts = urlsplit(str(request.url))
        query = {k: v[0] for k, v in parse_qs(parts.query).items()}
        if parts.path == "/robots.txt":
            return httpx2.Response(200, text=self.robots)
        if parts.path.endswith("/list.do"):
            path = FIXTURES / f"list_{query['splyTy']}_page{query['page']}.html"
            return httpx2.Response(
                200, text=path.read_text("utf-8") if path.exists() else EMPTY_LIST
            )
        if parts.path.endswith("/view.do"):
            path = FIXTURES / f"view_{query['seq']}.html"
            return (
                httpx2.Response(200, text=path.read_text("utf-8"))
                if path.exists()
                else (httpx2.Response(404))
            )
        if parts.path.endswith("/innoFD.do"):
            name = self.names[(query["seq"], query["fileSeq"])]
            return httpx2.Response(200, content=HWP if name.endswith(".hwp") else PDF)
        return httpx2.Response(404)


@pytest.fixture
def fake_sh() -> FakeSH:
    return FakeSH()


def _client(make_settings, fake_sh: FakeSH) -> SHNoticeClient:
    return SHNoticeClient(
        make_settings(sh_base_url=BASE),
        http_client=httpx2.Client(transport=httpx2.MockTransport(fake_sh)),
        sleep=lambda _: None,
    )


def _collect(make_settings, fake_sh: FakeSH, types=("07",), limit=None):
    with _client(make_settings, fake_sh) as client:
        collector = SHCollector(client, supply_types=types)
        return collect_notices(
            collector, MemoryObjectStore(), date(2026, 8, 1), date(2026, 11, 1), limit=limit
        )


def _files(result, seq: str) -> dict[str, object]:
    notice = next(n for n in result.notices if n.source_notice_id == seq)
    return {f.source_label: f for f in notice.files}


def test_pages_through_list_and_keeps_supply_type(make_settings, fake_sh: FakeSH) -> None:
    with _client(make_settings, fake_sh) as client:
        notices = SHCollector(client, supply_types=["04"]).fetch_notices(
            date(2019, 1, 1), date(2021, 12, 31)
        )

    assert len(notices) == 15  # 10 + 5("총 15"로 줄인 녹화)
    first = notices[0]
    assert (first.agency, first.source_notice_id) == (Agency.SH, "244359")
    assert first.title.startswith("[수정공고]")  # 정정 표기는 원값 그대로
    assert first.posted_on == date(2021, 12, 30)
    assert first.listing["splyTy"] == "04"
    assert first.post_url == f"{BASE}/main/lay2/program/S1T294C295/www/brd/m_241/view.do?seq=244359"
    lists = [r for r in fake_sh.requests if r.url.path.endswith("/list.do")]
    query = parse_qs(lists[0].url.query.decode())
    assert {k: v[0] for k, v in query.items()} == {
        "page": "1",
        "isRecrnoti": "Y",
        "notType1": "2",
        "splyTy": "04",
        "srchFr": "2018-12-02",  # 게시판 검색은 이른 숨은 날짜로 걸러 30일 앞당긴다(540)
        "srchTo": "2021-12-31",
    }


def test_keeps_only_posts_whose_shown_date_is_in_range(make_settings, fake_sh: FakeSH) -> None:
    # 녹화 목록 게시일: 2021-12-30·12-10·09-30·09-29·06-30… 기간 밖 글은 게시판이 줘도 뺀다(540)
    with _client(make_settings, fake_sh) as client:
        notices = SHCollector(client, supply_types=["04"]).fetch_notices(
            date(2021, 9, 30), date(2021, 12, 10)
        )

    assert sorted(str(n.posted_on) for n in notices) == ["2021-09-30", "2021-12-10"]


def test_happy_notice_goes_to_s3_with_notice_and_form(make_settings, fake_sh: FakeSH) -> None:
    result = _collect(make_settings, fake_sh)

    [notice] = result.notices
    assert notice.collect_status is CollectStatus.COMPLETE
    files = _files(result, "309337")
    notice_pdf = files["2026년 2차 행복주택 공고문(2026_08_28_ 공고).pdf"]
    assert (notice_pdf.document_kind, notice_pdf.category_label) == (
        DocumentKind.NOTICE,
        "공고문(PDF)",
    )
    assert notice_pdf.s3_key is not None
    assert files["위임장(행복주택).pdf"].document_kind is DocumentKind.FORM
    downloads = [r for r in fake_sh.requests if r.url.path.endswith("/innoFD.do")]
    assert downloads and all(
        r.headers["Referer"].endswith("/view.do?seq=309337") for r in downloads
    )
    assert fake_sh.requests[0].url.path == "/robots.txt"


def test_default_types_cover_all_rental_types(make_settings, fake_sh: FakeSH) -> None:
    """기본은 주택임대 종류 전체. 녹화가 없는 유형은 빈 목록(총 0)이다."""
    with _client(make_settings, fake_sh) as client:
        listed = SHCollector(client).fetch_notices(date(2019, 1, 1), date(2026, 11, 1))

    lists = [r for r in fake_sh.requests if r.url.path.endswith("/list.do")]
    asked = sorted({parse_qs(r.url.query.decode())["splyTy"][0] for r in lists})
    assert asked == sorted(DEFAULT_SUPPLY_TYPES)
    assert {n.listing["splyTy"] for n in listed} == {"04", "07"}
    assert len(listed) == 16  # 04 15건 + 07 1건


def test_notice_hwp_is_skipped_when_pdf_exists(make_settings, fake_sh: FakeSH) -> None:
    listed = ListedNotice(Agency.SH, "310650", "신혼·신생아 매입Ⅰ", None, date(2026, 9, 30),
                          {"splyTy": "04"})  # fmt: skip

    class _OneNotice(SHCollector):
        def fetch_notices(self, start, end):
            return [listed]

    with _client(make_settings, fake_sh) as client:
        result = collect_notices(
            _OneNotice(client), MemoryObjectStore(), date(2026, 8, 1), date(2026, 11, 1)
        )

    files = _files(result, "310650")
    kinds = {name: (f.document_kind, f.is_downloaded) for name, f in files.items()}
    pdf = "[공고문_신혼1] 2026년 하반기 신혼·신생아 매입임대주택Ⅰ 입주자 모집공고(2026_09_30_).pdf"
    assert kinds[pdf] == (DocumentKind.NOTICE, True)
    assert kinds[pdf.removesuffix(".pdf") + ".hwp"] == (
        DocumentKind.NOTICE,
        False,
    )  # PDF가 있어 안 받음
    assert kinds["주택목록(요약)_2026년 하반기 신혼Ⅰ.pdf"] == (DocumentKind.HOUSE_LIST, True)
    assert kinds["[별첨문서] 2026년 하반기 신혼·신생아 매입임대주택Ⅰ.pdf"] == (
        DocumentKind.APPENDIX,
        True,
    )
    assert kinds["도면 및 사진_2026년 하반기 신혼Ⅰ.pdf"] == (DocumentKind.OTHER, True)
    assert result.notices[0].collect_status is CollectStatus.COMPLETE


@pytest.mark.parametrize(
    ("seq", "status", "notice_format"),
    [
        ("208408", CollectStatus.COMPLETE, FileFormat.HWP),  # 공고문이 HWP뿐인 옛 글
        ("207288", CollectStatus.ATTACHMENT_MISSING, None),  # "…공고 입주 대상자 명단.pdf"뿐
    ],
)
def test_old_posts_do_not_pick_wrong_notice(make_settings, fake_sh, seq, status, notice_format):
    listed = ListedNotice(Agency.SH, seq, "옛 글", None, date(2019, 9, 18), {"splyTy": "04"})

    class _OneNotice(SHCollector):
        def fetch_notices(self, start, end):
            return [listed]

    with _client(make_settings, fake_sh) as client:
        result = collect_notices(
            _OneNotice(client), MemoryObjectStore(), date(2019, 1, 1), date(2019, 12, 31)
        )

    [notice] = result.notices
    assert notice.collect_status is status
    notices = [
        f for f in notice.files if f.document_kind is DocumentKind.NOTICE and f.is_downloaded
    ]
    assert [f.file_format for f in notices] == ([notice_format] if notice_format else [])
    forms = [f for f in notice.files if "신청서" in f.source_label]
    assert all(f.document_kind is DocumentKind.FORM for f in forms)


def test_robots_block_stops_before_list(make_settings) -> None:
    fake = FakeSH(robots="User-agent: *\nDisallow: /main\n")
    with _client(make_settings, fake) as client:
        with pytest.raises(ExternalServiceError) as raised:
            client.fetch_notice_list(date(2026, 8, 1), date(2026, 11, 1), "07", 1)
    assert raised.value.retryable is False
    assert [r.url.path for r in fake.requests] == ["/robots.txt"]


def test_robots_block_is_a_list_failure_in_collect(make_settings) -> None:
    result = _collect(make_settings, FakeSH(robots="User-agent: *\nDisallow: /main\n"))
    assert result.is_list_failed and result.notices == []


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        (
            "2026년 2차 행복주택 공고문(2026_08_28_ 공고).pdf",
            ("공고문(PDF)", AttachmentUse.ANALYZE),
        ),
        (
            "완두콩주택 입주자모집공고(19_09_03) -.hwp",
            ("공고문(HWP)", AttachmentUse.NOTICE_FALLBACK),
        ),
        ("위임장(행복주택).pdf", (None, AttachmentUse.ANALYZE)),
        ("홍시주택_입주신청서_2019_08_26.pdf", (None, AttachmentUse.ANALYZE)),
        (
            "청년 매입임대주택 잔여세대(19_04_23_공고) 입주 대상자 명단.pdf",
            (None, AttachmentUse.ANALYZE),
        ),
        ("붙임2_ 아츠스테이 신림_입주신청서 및 개인정보 동의서.hwp", (None, AttachmentUse.ANALYZE)),
        (
            "[붙임1] 2026년 하반기 강동구 청년창업주택 모집 공고문.pdf",
            ("공고문(PDF)", AttachmentUse.ANALYZE),
        ),
        (
            "붙임 2026년 서리풀청년아트타운_잔여세대_입주자모집_공고문.pdf",
            ("공고문(PDF)", AttachmentUse.ANALYZE),
        ),
        ("[붙임] 공고 안내 자료.pdf", (None, AttachmentUse.ANALYZE)),
        ("모집공고문 요약(안내).pdf", (None, AttachmentUse.ANALYZE)),
        ("[SH 모집공고문 요약(안내)].hwp", (None, AttachmentUse.ANALYZE)),
        ("(게시용) 2026년 다자녀 매입임대주택 공고 주택안내.pdf", (None, AttachmentUse.ANALYZE)),
    ],
)
def test_decide_attachment_use(name: str, expected) -> None:
    assert decide_attachment_use(name) == expected


@pytest.mark.parametrize(
    "name",
    [
        "공고 변경사항_2025년 미리내집 연계형 공공한옥 입주자 모집공고.pdf",
        "공고변경사항(25년 제2-1차 미리내집공고관련 경합시 배점표 수정24년출생자녀등).pdf",
        "정정공고 신구대조표.pdf",
    ],
)
def test_change_documents_are_not_notices(name: str) -> None:
    """라벨 없이 두면 공통 분류가 변경 문서로 정한다(373)."""
    assert decide_attachment_use(name) == (None, AttachmentUse.ANALYZE)
    assert classify_document_kind(None, name, FileFormat.PDF) is DocumentKind.CHANGE_NOTE

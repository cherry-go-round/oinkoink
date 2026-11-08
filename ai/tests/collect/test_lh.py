"""LH 어댑터 + 공통 흐름을 녹화 응답(tests/fixtures/lh)으로 시험한다."""

import json
from datetime import date

import httpx2

from oinkoink_ai.collect import LHCollector, LHNoticeClient, collect_notices
from oinkoink_ai.collect.models import AttachmentUse, ComplexInfo
from oinkoink_ai.schema.codes import CollectStatus, DocumentKind, FileFormat
from oinkoink_ai.store.object_store import MemoryObjectStore

from .conftest import FAKE_KEY, HTML, FakeLH


def _collect(make_settings, fake_lh: FakeLH, store: MemoryObjectStore | None = None):
    client = LHNoticeClient(
        make_settings(),
        http_client=httpx2.Client(transport=httpx2.MockTransport(fake_lh)),
        sleep=lambda _: None,
    )
    with client:
        collector = LHCollector(client, upp_types=["06"], page_size=2)
        return collect_notices(
            collector, store or MemoryObjectStore(), date(2026, 10, 1), date(2026, 10, 31)
        )


def test_list_reads_deadline_and_closed_state(make_settings, fake_lh: FakeLH) -> None:
    """목록 `CLSG_DT`·`PAN_SS`를 마감일·「마감」 상태로 읽는다(518 처리 순서)."""
    client = LHNoticeClient(
        make_settings(),
        http_client=httpx2.Client(transport=httpx2.MockTransport(fake_lh)),
        sleep=lambda _: None,
    )
    with client:
        listed = LHCollector(client, upp_types=["06"], page_size=2).fetch_notices(
            date(2026, 10, 1), date(2026, 10, 31)
        )
    first = listed[0]
    assert first.closes_on == date(2026, 11, 4) and not first.is_closed


def _files(result, notice_id: str) -> dict[str, object]:
    notice = next(n for n in result.notices if n.source_notice_id == notice_id)
    return {f.source_label: f for f in notice.files}


def test_pages_through_list(make_settings, fake_lh: FakeLH) -> None:
    result = _collect(make_settings, fake_lh)

    assert [n.source_notice_id for n in result.notices] == [
        "0000061190",
        "2015122300020945",
        "2015122300020909",
    ]
    first = result.notices[0]
    assert first.posted_on == date(2026, 10, 22)
    assert first.post_url and "panId=0000061190" in first.post_url
    assert first.listing["AIS_TP_CD_NM"] == "공공임대"


def test_detail_request_passes_listing_codes(make_settings, fake_lh: FakeLH) -> None:
    _collect(make_settings, fake_lh)

    detail = next(r for r in fake_lh.requests if "PAN_ID=0000061190" in str(r.url))
    params = detail.url.params
    assert params["SPL_INF_TP_CD"] == "060"
    assert params["CCR_CNNT_SYS_DS_CD"] == "02"
    assert params["UPP_AIS_TP_CD"] == "06"
    assert params["AIS_TP_CD"] == "08"


def test_attachment_uses(make_settings, fake_lh: FakeLH) -> None:
    result = _collect(make_settings, fake_lh)
    files = _files(result, "0000061190")

    notice_pdf = files["구리갈매S1블록10년공공임대주택예비입주자모집공고(2026.10.22공고).pdf"]
    notice_hwp = files["구리갈매S1블록10년공공임대주택예비입주자모집공고(2026.10.22공고).hwpx"]
    catalog = files["구리갈매S1블록팜플렛(게시).pdf"]
    form = files["붙임1.개인정보수집이용및제3자제공동의서.pdf"]
    image = files["단지조감도.jpg"]

    assert (notice_pdf.document_kind, notice_pdf.file_format) == (
        DocumentKind.NOTICE,
        FileFormat.PDF,
    )
    assert notice_hwp.use is AttachmentUse.NOTICE_FALLBACK and not notice_hwp.is_downloaded
    assert catalog.use is AttachmentUse.LINK_ONLY and not catalog.is_downloaded
    assert catalog.source_url.startswith("https://apply.lh.or.kr/lhapply/lhFile.do")
    assert form.document_kind is DocumentKind.FORM and form.is_downloaded
    assert image.use is AttachmentUse.DISPLAY and image.s3_key.endswith(".jpg")
    assert result.notices[0].collect_status is CollectStatus.COMPLETE


def test_viewer_image_takes_two_requests(make_settings, fake_lh: FakeLH) -> None:
    _collect(make_settings, fake_lh)

    urls = [str(r.url) for r in fake_lh.requests]
    viewer = urls.index("https://apply.lh.or.kr/lhapply/lhImageView2.do?fileid=69088940")
    assert "/upload/Files/" in urls[viewer + 1]
    # onerror의 대체 이미지(noImg.gif)를 받지 않는다
    assert not any("noImg" in url for url in urls)


def test_house_list_with_pdf_label(make_settings, fake_lh: FakeLH) -> None:
    result = _collect(make_settings, fake_lh)
    files = _files(result, "2015122300020945")

    house_list = files["(261022)(인천본부)공급대상주택목록.xlsx"]
    assert (house_list.document_kind, house_list.file_format) == (
        DocumentKind.HOUSE_LIST,
        FileFormat.XLSX,
    )
    assert any(a.reason == "라벨 PDF, 실제 XLSX" for a in result.attempts)


def test_two_catalogs_and_png_images(make_settings, fake_lh: FakeLH) -> None:
    result = _collect(make_settings, fake_lh)
    files = _files(result, "2015122300020909")

    catalogs = [f for f in files.values() if f.use is AttachmentUse.LINK_ONLY]
    images = [f for f in files.values() if f.use is AttachmentUse.DISPLAY]
    assert len(catalogs) == 2
    assert [f.s3_key.rsplit(".", 1)[-1] for f in images] == ["png", "png"]


def test_html_instead_of_notice_pdf(make_settings, fake_lh: FakeLH) -> None:
    pdf_url = "https://apply.lh.or.kr/lhapply/lhFile.do?fileid=69102241"
    fake_lh.overrides[pdf_url] = lambda: httpx2.Response(200, content=HTML)

    result = _collect(make_settings, fake_lh)
    notice = result.notices[0]

    assert notice.collect_status is CollectStatus.ATTACHMENT_MISSING
    # 공고문 PDF를 못 받았으니 공고문 HWPX를 대신 받는다
    hwp = next(f for f in notice.files if f.use is AttachmentUse.NOTICE_FALLBACK)
    assert hwp.file_format is FileFormat.HWPX and hwp.is_downloaded


def test_rerun_does_not_rewrite_objects(make_settings, fake_lh: FakeLH) -> None:
    store = MemoryObjectStore()
    _collect(make_settings, fake_lh, store)
    saved = dict(store.objects)

    _collect(make_settings, FakeLH(), store)

    assert store.objects == saved


def test_result_json_has_no_key(make_settings, fake_lh: FakeLH) -> None:
    result = _collect(make_settings, fake_lh)

    dumped = json.dumps(result.to_json_dict(), ensure_ascii=False, default=str)

    assert FAKE_KEY not in dumped
    assert '"display_only": true' in dumped


def test_complexes_from_both_field_names(make_settings, fake_lh: FakeLH) -> None:
    result = _collect(make_settings, fake_lh)
    by_id = {n.source_notice_id: n.complexes for n in result.notices}

    # 분양전환형(060): 주소가 동까지만이고 도로명은 상세 칸
    assert by_id["0000061190"] == [
        ComplexInfo(
            name="구리갈매(09,보금4) S1",
            address="경기도 구리시 갈매동",
            detail_address="갈매중앙로25 (갈매6단지)",
            household_count="481",
            move_in_month="2018년 11월",
        )
    ]
    yangsan = by_id["2015122300020909"]
    assert [c.name for c in yangsan] == ["양산 물금LH천년나무", "양산사송 H-1BL 행복주택"]
    assert yangsan[1].address == "경상남도 양산시 동면 내송큰들로 94(양산사송LH 1단지)"
    assert yangsan[1].detail_address == ""
    # 매입임대 상세에는 단지 블록이 없다
    assert by_id["2015122300020945"] == []


def test_result_json_has_complexes(make_settings, fake_lh: FakeLH) -> None:
    result = _collect(make_settings, fake_lh)

    notices = result.to_json_dict()["notices"]

    assert notices[0]["complexes"][0]["address"] == "경기도 구리시 갈매동"

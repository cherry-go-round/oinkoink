"""LH 어댑터 + 공통 흐름을 녹화 응답(tests/fixtures/lh)으로 시험한다."""

import json
from dataclasses import replace
from datetime import date

import httpx2

from oinkoink_ai.collect import LHCollector, LHNoticeClient, collect_notices
from oinkoink_ai.collect.lh import attach_complex_rows
from oinkoink_ai.collect.models import (
    AttachmentUse,
    ComplexInfo,
    ListedNotice,
    SourceResponseKind,
)
from oinkoink_ai.schema.codes import Agency, CollectStatus, DocumentKind, FileFormat
from oinkoink_ai.store.object_store import MemoryObjectStore

from .conftest import FAKE_KEY, FIXTURES, HTML, FakeLH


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
    assert [replace(c, source_row={}) for c in by_id["0000061190"]] == [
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


def _fetch_recorded_detail(make_settings, fake_lh: FakeLH, notice_id: str):
    """녹화한 상세·공급 응답(783)으로 상세 한 건을 받는다. 목록 행은 상세 `dsSch`로 만든다."""
    blocks = json.loads((FIXTURES / f"detail_{notice_id}.json").read_text(encoding="utf-8"))
    listing = next(row for block in blocks for row in block.get("dsSch", []) or [])
    client = LHNoticeClient(
        make_settings(),
        http_client=httpx2.Client(transport=httpx2.MockTransport(fake_lh)),
        sleep=lambda _: None,
    )
    with client:
        listed = ListedNotice(Agency.LH, notice_id, "", None, None, listing=listing)
        return LHCollector(client).fetch_detail(listed)


def test_multi_complex_links_images_schedules_house_types(make_settings, fake_lh: FakeLH) -> None:
    """동탄 행복주택(단지 8곳): 단지명으로 이미지·일정·공급 행이 모두 단지에 붙는다(783)."""
    detail = _fetch_recorded_detail(make_settings, fake_lh, "2015122300020958")

    names = [c.name for c in detail.complexes]
    assert len(names) == 8 and "화성동탄2 A4-1블록 행복주택" in names
    assert sum(len(c.house_types) for c in detail.complexes) == 51
    images = [a for a in detail.attachments if a.use is AttachmentUse.DISPLAY]
    assert len(images) == 42 and all(a.complex_name in names for a in images)
    assert all(len(c.schedules) == 1 for c in detail.complexes)

    a41 = next(c for c in detail.complexes if c.name == "화성동탄2 A4-1블록 행복주택")
    assert len(a41.house_types) == 15
    first = detail.complexes[0].house_types[0]
    assert (first.house_type, first.exclusive_area, first.supply_area) == (
        "21A/21A-1 (고령자-주거약자용)",
        21.92,
        33.6529,
    )
    assert (first.total_household_count, first.supply_household_count) == (58, 9)
    # 행복주택 금액은 "공고문 참조"라 숫자가 아니다
    assert (first.deposit_amount, first.monthly_rent) == (None, None)
    schedule = a41.schedules[0]
    assert (schedule.application_start, schedule.winner_announcement) == (
        date(2026, 11, 10),
        date(2026, 12, 9),
    )
    assert a41.source_row["DDO_AR"] == "16.3~44.98"
    assert set(detail.source_responses) == {
        SourceResponseKind.LH_DETAIL,
        SourceResponseKind.LH_SUPPLY,
    }


def test_conversion_type_field_names(make_settings, fake_lh: FakeLH) -> None:
    """분양전환형(060): 공급 `dsList02`·`BZDT_NM`, 이미지 라벨 `SL_PAN_AHFL_DS_CD_NM`, 금액 숫자."""
    detail = _fetch_recorded_detail(make_settings, fake_lh, "0000061206")

    assert len(detail.complexes) == 5
    assert sum(len(c.house_types) for c in detail.complexes) == 13
    house = detail.complexes[0].house_types[0]
    assert (house.house_type, house.exclusive_area) == ("74.9300A", 74.93)
    assert (house.deposit_amount, house.monthly_rent, house.supply_household_count) == (
        53757000,
        543070,
        None,
    )
    images = [a for a in detail.attachments if a.use is AttachmentUse.DISPLAY]
    assert images and all(a.category_label and a.complex_name for a in images)
    # 060 일정은 단지명 없이 공고에 한 줄이다. 공고 전체 일정이라 모든 단지에 붙인다
    assert all(
        [s.winner_announcement for s in c.schedules] == [date(2026, 11, 23)]
        for c in detail.complexes
    )


def test_purchase_rental_house_rows_stay_in_source(make_settings, fake_lh: FakeLH) -> None:
    """매입임대: 단지 블록이 없고 공급 행은 주택(호수) 단위라 주택형으로 만들지 않는다."""
    detail = _fetch_recorded_detail(make_settings, fake_lh, "2015122300020972")

    assert detail.complexes == []
    supply = detail.source_responses[SourceResponseKind.LH_SUPPLY]
    rows = [row for block in supply for row in block.get("dsList01", []) or []]
    assert len(rows) == 52 and "HO_NO" in rows[0]


def test_supply_failure_keeps_collecting(make_settings, fake_lh: FakeLH) -> None:
    """공급정보가 거절돼도(활용신청 전 키 403) 공고 수집은 계속하고 공급 행만 비운다."""
    result = _collect(make_settings, fake_lh)

    yangsan = next(n for n in result.notices if n.source_notice_id == "2015122300020909")
    assert [c.house_types for c in yangsan.complexes] == [[], []]
    assert set(yangsan.source_responses) == {SourceResponseKind.LH_DETAIL}
    assert yangsan.collect_status is CollectStatus.COMPLETE


def _complex(name: str) -> ComplexInfo:
    return ComplexInfo(name, "", "", "", "")


def _supply_row(name: str, house_type: str) -> dict[str, str]:
    return {"SBD_LGO_NM": name, "HTY_NNA": house_type, "DDO_AR": "16.3"}


def test_single_complex_takes_supply_rows_with_other_name() -> None:
    """단지가 하나면 공급 행의 단지명이 달라도 그 단지 것이다(064 「…(신혼희망타운)」)."""
    linked = attach_complex_rows(
        [_complex("인천검단 A3블록 신혼희망타운")],
        [],
        [_supply_row("인천검단 A3블록 행복주택(신혼희망타운)", "55")],
    )

    assert [h.house_type for h in linked[0].house_types] == ["55"]


def test_duplicated_complex_name_links_first_only() -> None:
    """같은 단지명이 두 줄이면(061 제천장락1) 주택형을 첫 단지에만 붙인다."""
    linked = attach_complex_rows(
        [_complex("제천장락1"), _complex("제천장락1"), _complex("다른단지")],
        [{"PZWR_ANC_DT": "2026.12.09"}],
        [_supply_row("제천장락1", "49"), _supply_row("다른단지", "26")],
    )

    assert [len(c.house_types) for c in linked] == [1, 0, 1]
    # 단지명 없는 일정은 모든 단지에 붙는다
    assert [len(c.schedules) for c in linked] == [1, 1, 1]


def test_purchase_house_rows_are_not_house_types() -> None:
    """주택형 칸이 없는 주택 행(매입·전세)은 주택형으로 만들지 않는다."""
    linked = attach_complex_rows(
        [_complex("가")], [], [{"SBD_LGO_NM": "가", "HO_NO": "506호", "DDO_AR": "17.35"}]
    )

    assert linked[0].house_types == []

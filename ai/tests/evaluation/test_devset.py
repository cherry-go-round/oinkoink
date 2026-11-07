"""추출 개발셋 도구(499). 기관 사이트·Upstage·GMS를 부르지 않는다."""

import json
from datetime import UTC, date, datetime
from pathlib import Path

from pypdf import PdfWriter

from oinkoink_ai.collect.models import (
    AttachmentUse,
    CollectedFile,
    CollectedNotice,
    ListedNotice,
)
from oinkoink_ai.evaluation.devset import (
    build_manifest,
    count_manifest_pages,
    load_mappings,
    scan_text,
    select_latest_samples,
    summarize_dry_run,
)
from oinkoink_ai.schema.codes import Agency, CollectStatus, DocumentKind, FileFormat
from oinkoink_ai.worker.__main__ import load_manifest

MAPPING_ROWS = [
    {
        "supply_type_key": "LH|PERMANENT|영구임대",
        "agency": "LH",
        "legal_type": "PERMANENT",
        "supply_type_name": "영구임대",
        "supply_frame": "COMPLEX",
        "source_codes": [{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "09"}],
    },
    {
        "supply_type_key": "GH|HAPPY|경기행복주택",
        "agency": "GH",
        "legal_type": "HAPPY",
        "supply_type_name": "경기행복주택",
        "supply_frame": "COMPLEX",
        "source_codes": [{"bizTyNm": "행복주택"}],
    },
]


def _mappings(tmp_path: Path):
    path = tmp_path / "mappings.json"
    path.write_text(json.dumps(MAPPING_ROWS, ensure_ascii=False), encoding="utf-8")
    return load_mappings(path)


def _lh(post_id: str, title: str, posted_on: date, code: str = "09") -> ListedNotice:
    listing = {"UPP_AIS_TP_CD": "06", "AIS_TP_CD": code}
    return ListedNotice(Agency.LH, post_id, title, None, posted_on, listing)


def test_select_latest_keeps_mapped_recruiting_notices_per_agency(tmp_path: Path) -> None:
    listings = [
        _lh("1", "영구임대 예비입주자 모집", date(2026, 10, 1)),
        _lh("2", "영구임대 예비입주자 모집", date(2026, 11, 1)),
        _lh("3", "영구임대 서류심사 대상자 발표", date(2026, 11, 5)),  # 모집공고 아님
        _lh("4", "어린이집 운영자 모집", date(2026, 11, 6), code="99"),  # 매핑 없음
        _lh("5", "[정정공고] 영구임대 예비입주자 모집", date(2026, 10, 20)),
        ListedNotice(Agency.GH, "9", "경기행복주택 모집", None, date(2026, 3, 1),
                     {"bizTyNm": "행복주택"}),
    ]  # fmt: skip

    samples = select_latest_samples(listings, _mappings(tmp_path), {Agency.LH: 2, Agency.GH: 5})

    assert [(s.agency, s.source_notice_id) for s in samples] == [
        (Agency.LH, "2"),
        (Agency.LH, "5"),
        (Agency.GH, "9"),
    ]
    assert samples[0].product_key == "LH|PERMANENT|영구임대" and samples[0].reason == "LATEST"
    assert samples[0].notice_version_id == "NV-LH-2-1"


def test_build_manifest_keeps_batch_parse_inputs_and_loads(tmp_path: Path) -> None:
    store = tmp_path / "store"
    (store / "raw").mkdir(parents=True)
    writer = PdfWriter()
    for _ in range(3):
        writer.add_blank_page(width=100, height=100)
    with (store / "raw" / "a.pdf").open("wb") as out:
        writer.write(out)
    files = [
        CollectedFile("공고문.pdf", "공고문(PDF)", "https://x/1", AttachmentUse.ANALYZE,
                      DocumentKind.NOTICE, FileFormat.PDF, "pdf", "a" * 64, "raw/a.pdf", 10),
        CollectedFile("신청서.hwp", "기타", "https://x/2", AttachmentUse.ANALYZE,
                      DocumentKind.FORM, FileFormat.HWP, "hwp", "b" * 64, "raw/b.hwp", 10),
        CollectedFile("조감도.jpg", None, "https://x/3", AttachmentUse.DISPLAY,
                      DocumentKind.OTHER, FileFormat.OTHER, "jpg", "c" * 64, "raw/c.jpg", 10),
    ]  # fmt: skip
    notice = CollectedNotice(
        Agency.LH, "2", "영구임대 예비입주자 모집", "https://lh/2", date(2026, 11, 1),
        datetime(2026, 11, 7, tzinfo=UTC), CollectStatus.COMPLETE, files,
    )  # fmt: skip

    manifest = build_manifest(notice, _mappings(tmp_path)[0], store)

    assert [f["source_label"] for f in manifest["files"]] == ["공고문.pdf"]  # 양식·이미지 뺌
    assert manifest["supply_frame"] == "COMPLEX" and manifest["legal_type"] == "PERMANENT"
    assert count_manifest_pages(manifest) == 3
    path = tmp_path / "m.json"
    path.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
    source = load_manifest(path)
    assert source.notice_version_id == "NV-LH-2-1" and source.files[0].content.startswith(b"%PDF")


def test_scan_text_finds_known_problem_shapes() -> None:
    text = "3순위: 제1,2순위에 해당되지 않는 자. 예비신혼부부, 사회초년생(소득업무에 종사 5년)"

    hits = scan_text(text)

    assert {"앞순위_아님", "예비신혼", "사회초년생", "소득업무_종사기간"} <= set(hits)
    assert "한부모" not in hits


def test_summarize_dry_run_marks_large_bundles_and_hits() -> None:
    report = {
        "notice_version_id": "NV-LH-2-1",
        "documents": [{"document_id": "DOC-1", "pages": 10}, {"document_id": "D2", "failure": "X"}],
        "tracks": ["T1: 신혼부부"],
        "bundles": [
            _bundle("B01", "가. 신청자격 > 신혼부부", "예비신혼부부" + "가" * 25_000),
            _bundle("B02", "나. 일정", "일정"),
            {**_bundle("B03", "안내", "참고"), "skip_reason": "GUIDE"},
        ],
    }

    row = summarize_dry_run(report)

    assert row["pages"] == 10 and row["failed_documents"] == ["X"]
    assert row["extract_bundles"] == 2 and row["large_bundles"] == 1
    assert row["hits"] == ["예비신혼"] and row["est_credits"] == 3150
    big = row["bundle_rows"][0]
    assert big["large"] and big["est_credits"] > row["bundle_rows"][1]["est_credits"]


def _bundle(bundle_id: str, title: str, text: str) -> dict:
    return {
        "bundle_id": bundle_id,
        "clause_kind": "ELIGIBILITY",
        "section_path": title.split(" > "),
        "chars": len(text),
        "unresolved_refs": 0,
        "skip_reason": None,
        "text": text,
    }

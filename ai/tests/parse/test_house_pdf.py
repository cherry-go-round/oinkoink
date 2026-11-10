"""주택목록 PDF → (머리글, 값) 행(514). Upstage를 부르지 않는다."""

import hashlib
from datetime import UTC, date, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract import SourceDocument
from oinkoink_ai.extract.houses import build_houses, list_house_rents
from oinkoink_ai.parse import house_pdf
from oinkoink_ai.parse.document import parse_document
from oinkoink_ai.parse.house_pdf import read_house_pdf_rows
from oinkoink_ai.schema.codes import (
    DocumentKind,
    FileFormat,
    LocatorKind,
    RecruitUnitKind,
    SupplyFrame,
)
from oinkoink_ai.schema.models import Document, RecruitUnit
from oinkoink_ai.store.object_store import FileObjectStore

# SH 305240 「2026년 상반기 청년 매입임대 우선공급 주택목록」 1쪽, 25호
SH_305240 = Path(__file__).parents[1] / "fixtures" / "house_list" / "sh_305240.pdf"


class _NoUpstage:
    def parse(self, *args, **kwargs):
        raise AssertionError("주택목록 PDF는 Upstage를 부르지 않는다")


def _document(content: bytes) -> Document:
    content_hash = hashlib.sha256(content).hexdigest()
    return Document(
        document_id=f"DOC-{content_hash[:16]}",
        notice_version_id="NV-SH-305240-1",
        document_kind=DocumentKind.HOUSE_LIST,
        file_format=FileFormat.PDF,
        source_label="주택목록.pdf",
        source_url="https://example.invalid/house-list.pdf",
        s3_key=f"raw/{content_hash}.pdf",
        content_hash=content_hash,
        collected_at=datetime(2026, 11, 10, tzinfo=UTC),
    )


def test_sh_house_list_pdf_reads_rows_with_headers() -> None:
    rows = read_house_pdf_rows(SH_305240.read_bytes())

    assert len(rows) == 25
    first = dict(rows[0].cells)
    assert first["호"] == "0203"
    assert first["전용면적(㎡)"] == "32.49"
    assert first["임대보증금(원)"] == "1,000,000"  # 「1 ,000,000」의 공백을 붙였다
    assert first["월 임대료(원)"] == "315,600"  # 「3 15,600」
    assert first["소재지 주소"].startswith("서울특별시 강동구 양재대로95길")
    assert rows[0].page_index == 0 and rows[0].bbox is not None


def test_house_list_pdf_makes_houses_without_upstage(tmp_path) -> None:
    content = SH_305240.read_bytes()
    document = _document(content)

    result = parse_document(
        document, content, upstage=_NoUpstage(), store=FileObjectStore(tmp_path)
    )
    source = SourceDocument(DocumentKind.HOUSE_LIST, result.clauses, result.extras)
    unit = RecruitUnit(
        recruit_unit_id="RU-1",
        notice_version_id="NV-SH-305240-1",
        recruit_group_id="RG-1",
        unit_kind=RecruitUnitKind.HOUSE_GROUP,
        name="청년 매입임대",
        criteria_group="DEFAULT",
        evidence_clause_ids=["C-aaaaaaaa-0001"],
        natural_key="청년 매입임대",
    )
    built = build_houses([source], [unit], SupplyFrame.UNIT, "NV-SH-305240-1")
    rents = list_house_rents([source], built.houses, date(2026, 1, 1))

    assert result.page_count == 1
    assert {c.locator_kind for c in result.clauses} == {LocatorKind.PDF_TABLE_ROW}
    assert len(built.houses) == 25
    assert built.houses[0].ho == "0203" and built.houses[0].exclusive_area_m2 == 32.49
    assert (rents.rent_conditions[0].deposit, rents.rent_conditions[0].monthly_rent) == (
        1_000_000,
        315_600,
    )


def _fake_pages(*pages: list[list[list[str | None]]]) -> list[SimpleNamespace]:
    """pdfplumber 모양의 가짜 쪽. 쪽마다 표 목록, 표마다 행 목록."""

    def table(rows):
        boxes = [SimpleNamespace(bbox=(0, 10 * i, 100, 10 * i + 10)) for i in range(len(rows))]
        return SimpleNamespace(extract=lambda: rows, rows=boxes)

    return [
        SimpleNamespace(width=100, height=200, find_tables=lambda t=tables: [table(x) for x in t])
        for tables in pages
    ]


class _Opened:
    def __init__(self, pages):
        self.pages = pages

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


HEAD = ["번호", "주소", "호", "전용면적"]


@pytest.mark.parametrize(
    ("second", "expected"),
    [
        ([["2", "서울 강동구 2", "0102", "40.1"]], 2),  # 머리행을 다시 적지 않은 이어짐
        ([["구분", "합계"], ["강동구", "2"]], 1),  # 열 수가 다른 요약표는 읽지 않는다
    ],
)
def test_headless_next_page_table_uses_previous_headers(monkeypatch, second, expected) -> None:
    pages = _fake_pages([[HEAD, ["1", "서울 강동구 1", "0101", "40.0"]]], [second])
    monkeypatch.setattr(house_pdf.pdfplumber, "open", lambda _: _Opened(pages))

    rows = read_house_pdf_rows(b"%PDF")

    assert len(rows) == expected
    assert dict(rows[-1].cells)["호"] in {"0101", "0102"}


def test_summary_only_pdf_has_no_rows(monkeypatch) -> None:
    pages = _fake_pages([[["구", "호수"], ["강동구", "12"]]])
    monkeypatch.setattr(house_pdf.pdfplumber, "open", lambda _: _Opened(pages))

    assert read_house_pdf_rows(b"%PDF") == []


def test_broken_pdf_has_no_rows() -> None:
    assert read_house_pdf_rows(b"not a pdf") == []

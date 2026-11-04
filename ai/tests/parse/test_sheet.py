"""주택목록 xlsx 읽기(285): 실제 LH·SH 파일과 병합·빈 행·숨김 시트 합성 파일. 외부 호출 없음."""

import hashlib
import io
from datetime import UTC, datetime
from pathlib import Path

import pytest
from openpyxl import Workbook

import oinkoink_ai.parse.sheet as sheet_module
from oinkoink_ai.parse import DocumentParseError, parse_document
from oinkoink_ai.parse.sheet import read_sheet_rows
from oinkoink_ai.schema.codes import (
    ClauseKind,
    DocumentKind,
    FileFormat,
    LocatorKind,
    ProcessingFailureDetail,
)
from oinkoink_ai.schema.models import Document
from oinkoink_ai.store.object_store import MemoryObjectStore

FIXTURES = Path(__file__).parents[1] / "fixtures" / "house_list"


class _NoUpstage:
    def parse(self, *args, **kwargs):
        raise AssertionError("xlsx는 Upstage를 부르지 않는다")


def _to_bytes(workbook: Workbook) -> bytes:
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _workbook(rows: list[list[object]]) -> Workbook:
    workbook = Workbook()
    for row in rows:
        workbook.active.append(row)
    return workbook


def _document(content: bytes) -> Document:
    content_hash = hashlib.sha256(content).hexdigest()
    return Document(
        document_id=f"DOC-{content_hash[:16]}",
        notice_version_id="NV-TEST-1",
        document_kind=DocumentKind.HOUSE_LIST,
        file_format=FileFormat.XLSX,
        source_label="주택목록.xlsx",
        source_url="https://example.com/house.xlsx",
        s3_key=f"raw/{content_hash}.xlsx",
        content_hash=content_hash,
        collected_at=datetime(2026, 11, 4, tzinfo=UTC),
    )


def _values(row, header: str) -> list[str]:
    return [value for name, value in row.cells if name == header]


def test_lh_file_finds_header_below_title_rows() -> None:
    """LH 제주: 머리글이 7행이고 "주     소"처럼 칸 안에 공백이 있다."""
    rows = read_sheet_rows((FIXTURES / "lh_jeju.xlsx").read_bytes())

    assert len(rows) == 23
    first = rows[0]
    assert (first.sheet_name, first.row_index) == ("제주시(23)", 8)
    assert _values(first, "주 소")[0].startswith("제주시 산천단동3길")
    assert _values(first, "호") == ["401"]
    assert first.text.startswith("순번: 1 | 지역 본부: 제주")


def test_sh_file_skips_merged_header_rows_and_pivot_sheet() -> None:
    """SH: 병합 머리글로 4·5행이 비고, 피벗 시트에는 주소·호 머리글이 없다."""
    rows = read_sheet_rows((FIXTURES / "sh_255367.xlsx").read_bytes())

    assert len(rows) == 37
    assert {row.sheet_name for row in rows} == {"주택목록(원본)"}
    assert rows[0].row_index == 6
    assert _values(rows[0], "호") == ["0203"]
    assert _values(rows[0], "전용면적(㎡)") == ["33.92"]


def test_multi_level_header_is_joined_by_column() -> None:
    workbook = _workbook(
        [
            ["주택목록"],
            ["연번", "소재지 주소", "호", "보증금 및 임대료(원)", None],
            [None, None, None, "1순위", None],
            [None, None, None, "보증금", "임대료"],
            [1, "서울 강남구 1", "0201", 1000000, 200000],
        ]
    )
    sheet = workbook.active
    for column in ("A", "B", "C"):
        sheet.merge_cells(f"{column}2:{column}4")
    sheet.merge_cells("D2:E2")
    sheet.merge_cells("D3:E3")

    [row] = read_sheet_rows(_to_bytes(workbook))

    assert row.row_index == 5
    assert row.cells == (
        ("연번", "1"),
        ("소재지 주소", "서울 강남구 1"),
        ("호", "0201"),
        ("보증금 및 임대료(원) 1순위 보증금", "1000000"),
        ("보증금 및 임대료(원) 1순위 임대료", "200000"),
    )


def test_merged_data_cells_are_filled_and_blank_rows_skipped() -> None:
    workbook = _workbook(
        [
            ["자치구", "주소", "호"],
            ["강동구", "주소 1", 201.0],
            [None, "주소 2", 202],
            [None, None, None],
            ["합계", None, None],
        ]
    )
    workbook.active.merge_cells("A2:A3")

    rows = read_sheet_rows(_to_bytes(workbook))

    assert [row.row_index for row in rows] == [2, 3, 5]
    assert _values(rows[1], "자치구") == ["강동구"]
    assert _values(rows[0], "호") == ["201"]  # 정수로 저장된 소수점 없는 값


def test_hidden_sheet_and_sheet_without_header_are_skipped() -> None:
    workbook = _workbook([["자치구 코드", "사업코드"], ["A", "81301"]])
    hidden = workbook.create_sheet("숨김")
    hidden.append(["주소", "호"])
    hidden.append(["숨긴 주소", "101"])
    hidden.sheet_state = "hidden"

    assert read_sheet_rows(_to_bytes(workbook)) == []


def test_header_only_sheet_has_no_rows() -> None:
    assert read_sheet_rows(_to_bytes(_workbook([["주소", "호"]]))) == []


def test_parse_document_builds_sheet_clauses_without_upstage() -> None:
    content = (FIXTURES / "lh_jeju.xlsx").read_bytes()
    store = MemoryObjectStore()
    document = _document(content)

    result = parse_document(document, content, upstage=_NoUpstage(), store=store)
    again = parse_document(document, content, upstage=_NoUpstage(), store=store)

    clause = result.clauses[0]
    assert clause.clause_id == f"C-{document.content_hash[:8]}-s1-r00008"
    assert clause.locator_kind == LocatorKind.SHEET_ROW
    assert (clause.sheet_name, clause.row_index, clause.page_index) == ("제주시(23)", 8, None)
    assert clause.clause_kind == ClauseKind.DATA and clause.section_path == ["제주시(23)"]
    assert result.extras[clause.clause_id].sheet_cells[0] == ("순번", "1")
    assert result.page_count == 0 and not result.reused
    assert store.has_object(result.parse_result_key)
    assert again.reused and again.clauses == result.clauses


def test_broken_file_is_parse_failed() -> None:
    content = b"not a zip file"
    with pytest.raises(DocumentParseError) as error:
        parse_document(_document(content), content, upstage=_NoUpstage(), store=MemoryObjectStore())
    assert error.value.failure_detail == ProcessingFailureDetail.PARSE_FAILED


def test_too_many_rows_is_parse_failed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sheet_module, "MAX_ROWS", 1)
    content = _to_bytes(_workbook([["주소", "호"], ["주소 1", "101"]]))

    with pytest.raises(DocumentParseError, match="SheetTooLargeError"):
        parse_document(_document(content), content, upstage=_NoUpstage(), store=MemoryObjectStore())

"""주택목록 xlsx → 시트 행(285). Upstage·LLM을 부르지 않는다.

받은 파일을 믿지 않는다. 값만 읽고(수식·매크로를 실행하지 않는다) 행 수에 상한을 둔다.

- 머리글: 앞쪽 행에서 주소 칸과 호·전용면적 칸이 함께 있는 첫 행. 없는 시트(코드표·피벗)는 건너뛴다.
- 다단 머리글: 첫 데이터 행 앞까지 칸별로 글자를 잇는다("보증금 및 임대료(원) 1순위 청년 보증금").
- 병합 셀: 범위의 왼쪽 위 값을 모든 칸에 채운다.
- 숨긴 시트는 읽지 않는다.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from openpyxl import load_workbook
from openpyxl.worksheet.worksheet import Worksheet

MAX_ROWS = 20_000
_HEADER_SCAN_ROWS = 30
# 「도로명주소」「지번주소」는 SH 주택목록 PDF(514 310650·310653)
ADDRESS_HEADERS = frozenset(
    {"주소", "소재지주소", "소재지", "주택소재지", "도로명주소", "지번주소"}
)
HO_HEADERS = frozenset({"호", "호수"})
AREA_HEADERS = frozenset({"전용면적"})
_HEADER_NOISE = re.compile(r"\([^)]*\)|\s")


class SheetTooLargeError(ValueError):
    """행이 상한보다 많은 파일."""


@dataclass(frozen=True)
class SheetRow:
    """머리글 뒤의 값 있는 행 하나."""

    sheet_index: int  # 통합문서 안 시트 순서(1부터)
    sheet_name: str
    row_index: int  # 엑셀 행 번호(1부터)
    cells: tuple[tuple[str, str], ...]  # (머리글, 값). 값이 빈 칸은 뺀다

    @property
    def text(self) -> str:
        return " | ".join(f"{header}: {value}" if header else value for header, value in self.cells)


def normalize_header(text: str) -> str:
    """머리글 비교용. 공백과 괄호 설명을 뺀다("주     소", "전용면적(㎡)")."""
    return _HEADER_NOISE.sub("", text)


def read_sheet_rows(content: bytes) -> list[SheetRow]:
    """보이는 시트의 데이터 행을 차례로 돌려준다. 머리글을 못 찾은 시트는 건너뛴다."""
    workbook = load_workbook(io.BytesIO(content), data_only=True)
    try:
        sheets = [ws for ws in workbook.worksheets if ws.sheet_state == "visible"]
        if sum(ws.max_row for ws in sheets) > MAX_ROWS:
            raise SheetTooLargeError(f"행이 {MAX_ROWS}개를 넘는다")
        rows: list[SheetRow] = []
        for index, worksheet in enumerate(workbook.worksheets, 1):
            if worksheet.sheet_state == "visible":
                rows.extend(_read_sheet(worksheet, index))
        return rows
    finally:
        workbook.close()


def _read_sheet(worksheet: Worksheet, sheet_index: int) -> list[SheetRow]:
    return [
        SheetRow(sheet_index, worksheet.title, offset, cells)
        for offset, cells in read_grid_rows(_build_grid(worksheet))
    ]


def read_grid_rows(grid: list[list[str]]) -> list[tuple[int, tuple[tuple[str, str], ...]]]:
    """칸 글자 격자 → (격자 행 번호(1부터), (머리글, 값)) 데이터 행. 머리글이 없으면 빈 목록.

    주택목록 PDF 표(514)도 같은 규칙으로 읽는다.
    """
    found = find_grid_header(grid)
    if found is None:
        return []
    headers, data_at = found
    return read_data_rows(headers, grid, data_at)


def find_grid_header(grid: list[list[str]]) -> tuple[list[str], int] | None:
    """(이은 머리글, 첫 데이터 행 위치). 주소 칸과 호·전용면적 칸이 함께 있는 행이 없으면 None."""
    header_at = _find_header_row(grid)
    if header_at is None:
        return None
    address_columns = [
        col for col, text in enumerate(grid[header_at]) if normalize_header(text) in ADDRESS_HEADERS
    ]
    data_at = _find_first_data_row(grid, header_at, address_columns)
    return _join_headers(grid[header_at:data_at]), data_at


def read_data_rows(
    headers: list[str], grid: list[list[str]], start: int
) -> list[tuple[int, tuple[tuple[str, str], ...]]]:
    """`start`부터의 격자 행을 머리글과 짝짓는다. 값 있는 칸이 없는 행은 뺀다."""
    rows = []
    for offset, values in enumerate(grid[start:], start + 1):
        cells = _pair_cells(headers, values)
        if cells:
            rows.append((offset, cells))
    return rows


def _build_grid(worksheet: Worksheet) -> list[list[str]]:
    """셀 글자 격자. 병합 범위는 왼쪽 위 값으로 채운다."""
    grid = [
        [_format_cell(value) for value in row]
        for row in worksheet.iter_rows(values_only=True, max_col=worksheet.max_column)
    ]
    for merged in worksheet.merged_cells.ranges:
        if merged.min_row > len(grid):
            continue
        value = grid[merged.min_row - 1][merged.min_col - 1]
        for row in range(merged.min_row - 1, min(merged.max_row, len(grid))):
            for col in range(merged.min_col - 1, min(merged.max_col, len(grid[row]))):
                grid[row][col] = value
    return grid


def _format_cell(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, datetime | date):
        return value.isoformat()
    return " ".join(str(value).split())


def _find_header_row(grid: list[list[str]]) -> int | None:
    for index, row in enumerate(grid[:_HEADER_SCAN_ROWS]):
        names = {normalize_header(text) for text in row}
        if names & ADDRESS_HEADERS and names & (HO_HEADERS | AREA_HEADERS):
            return index
    return None


def _find_first_data_row(grid: list[list[str]], header_at: int, address_columns: list[int]) -> int:
    """주소 칸에 머리글이 아닌 값이 처음 나오는 행. 없으면 머리글 다음 행."""
    for index in range(header_at + 1, len(grid)):
        for col in address_columns:
            value = grid[index][col]
            if value and value != grid[header_at][col]:
                return index
    return header_at + 1


def _join_headers(rows: list[list[str]]) -> list[str]:
    """칸별로 머리글 행들을 잇는다. 병합으로 같은 글자가 반복되면 한 번만 쓴다."""
    headers = []
    for col in range(len(rows[0])):
        parts: list[str] = []
        for row in rows:
            if row[col] and row[col] not in parts:
                parts.append(row[col])
        headers.append(" ".join(parts))
    return headers


def _pair_cells(headers: list[str], values: list[str]) -> tuple[tuple[str, str], ...]:
    """값 있는 칸만 (머리글, 값)으로. 가로 병합으로 같은 쌍이 이어지면 하나만 남긴다."""
    cells: list[tuple[str, str]] = []
    for header, value in zip(headers, values, strict=True):
        if value and (not cells or cells[-1] != (header, value)):
            cells.append((header, value))
    return tuple(cells)

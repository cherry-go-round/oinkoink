"""주택목록 PDF → (머리글, 값) 행(514). Upstage를 부르지 않고 pdfplumber로 글자층 표를 읽는다.

Upstage는 주택목록 PDF의 칸을 섞어 읽는다(SH 310650: 한 칸에 「44.42 402호 0101 102호」). 글자층
표는 쪽마다 머리행이 반복되고 칸이 맞다. 시트와 같은 규칙으로 머리행(주소 칸과 호·전용면적 칸이
함께 있는 행)을 찾고 다단 머리글을 잇는다(`sheet.find_grid_header`).

- 머리행이 없는 표는 바로 앞 쪽 표의 이어짐일 때만(쪽 첫 표, 열 수 같음) 앞 머리글로 읽는다.
  요약표(주소 칸 없음)는 읽지 않는다.
- 숫자 안 공백(「2 54,400」「1 ,000,000」)은 붙이면 「1,234」 꼴일 때만 붙인다.
- 받은 파일을 믿지 않는다. 글자만 읽고, 행 수에 상한을 두며, 읽지 못하면 빈 목록이다.
"""

from __future__ import annotations

import io
import logging
import re
from dataclasses import dataclass

import pdfplumber

from oinkoink_ai.parse.sheet import MAX_ROWS, find_grid_header, read_data_rows

logger = logging.getLogger(__name__)

_SPACE = re.compile(r"\s+")
_SPACED_NUMBER = re.compile(r"^[\d][\d ,.]*\d$")
_GROUPED_NUMBER = re.compile(r"^\d{1,3}(?:,\d{3})+(?:\.\d+)?$")


@dataclass(frozen=True)
class HousePdfRow:
    """머리글 뒤의 값 있는 표 행 하나."""

    page_index: int  # 0부터
    table_index: int  # 문서 안 머리글 표 순서(1부터)
    row_index: int  # 문서 안 행 순서(1부터)
    bbox: list[float] | None  # 쪽 크기로 나눈 0~1 좌표
    cells: tuple[tuple[str, str], ...]

    @property
    def text(self) -> str:
        return " | ".join(f"{header}: {value}" if header else value for header, value in self.cells)


def read_house_pdf_rows(content: bytes) -> list[HousePdfRow]:
    """주택목록 PDF의 머리글 표 행. 머리글 표가 없거나 읽지 못하면 빈 목록."""
    try:
        return _read_rows(content)
    except Exception as e:  # 깨진 PDF·글자층 없음. 내용은 믿지 않으므로 예외 이름만 남긴다
        logger.warning("주택목록 PDF를 읽지 못함 (%s)", type(e).__name__)
        return []


def _read_rows(content: bytes) -> list[HousePdfRow]:
    rows: list[HousePdfRow] = []
    headers: list[str] | None = None  # 앞 쪽 마지막 표의 머리글
    table_index = 0
    with pdfplumber.open(io.BytesIO(content)) as pdf:
        for page_index, page in enumerate(pdf.pages):
            width, height = float(page.width), float(page.height)
            tables = page.find_tables()
            if not tables:
                headers = None
            for position, table in enumerate(tables):
                grid = [[_clean(cell) for cell in row] for row in table.extract()]
                if not grid:
                    continue
                found = find_grid_header(grid)
                if found is not None:
                    headers, start = found
                elif position == 0 and headers is not None and len(grid[0]) == len(headers):
                    start = 0  # 머리행을 다시 적지 않은 이어짐 표
                else:
                    headers = None
                    continue
                table_index += 1
                for offset, cells in read_data_rows(headers, grid, start):
                    bbox = _scale(table.rows[offset - 1].bbox, width, height)
                    rows.append(HousePdfRow(page_index, table_index, len(rows) + 1, bbox, cells))
                    if len(rows) > MAX_ROWS:
                        raise ValueError(f"행이 {MAX_ROWS}개를 넘는다")
    return rows


def _clean(cell: str | None) -> str:
    text = _SPACE.sub(" ", cell or "").strip()
    if " " in text and _SPACED_NUMBER.match(text):
        joined = text.replace(" ", "")
        if _GROUPED_NUMBER.match(joined):
            return joined
    return text


def _scale(
    bbox: tuple[float, float, float, float] | None, width: float, height: float
) -> list[float] | None:
    if bbox is None or width <= 0 or height <= 0:
        return None
    x0, top, x1, bottom = bbox
    box = [x0 / width, top / height, x1 / width, bottom / height]
    return [min(1.0, max(0.0, round(v, 4))) for v in box]

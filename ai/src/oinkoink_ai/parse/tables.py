"""표(P2 ⑤, 결정 56): 표 html → 칸 격자, 쪽을 넘는 표 잇기, 행 조항 글.

Upstage의 여러 쪽 표 병합 옵션은 효과가 없어서(149 B2) 이 코드가 잇는다. 앞 표가 그 쪽의 마지막
요소이고 다음 쪽 첫 요소가 표일 때만 본다. 머리행 유사도 0.8 이상이거나, 다음 쪽 표의 본문이
3행 이하거나, 다음 쪽 표에 머리행이 없고 열 수가 같으면(512) 앞 표에 이어 붙인다.
응답 html은 신뢰하지 않는 데이터라 글자만 읽는다(실행하지 않음).
"""

import re
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from html.parser import HTMLParser

from oinkoink_ai.parse.blocks import Block

HEAD_SIMILARITY = 0.8  # 같은 머리행을 쪽마다 조금씩 다르게 읽는다("공급 / 구분" vs "공급 구분")
SHORT_TABLE_ROWS = 3
_SPACE = re.compile(r"\s+")
# 숫자 안 쉼표 앞 공백("1 ,282,119", 512 LH 992). 글자층은 "1,282,119"다. 목록 "101,104, 105"와
# 칸이 합쳐진 "7 35,568,889"는 쉼표 뒤·숫자 사이 공백이라 건드리지 않는다
_NUMBER_SPACE = re.compile(r"(?<![\d,])(\d{1,3}) ,(?=\d{3}(?!\d))")
# 다음 쪽 표가 빈 <thead>로 와서 첫 데이터 행이 머리행이 됐다(512 LH 897 소득·자산 표: 열 수가
# 같은 이어짐 67개 공고 265건). 열 수가 다른 이어짐(앞 쪽 rowspan 열이 빠짐)은 514에서 본다
_JOIN_NO_HEAD = "머리행 없음·열 수 같음"
_ORDINAL_CELL = re.compile(r"^\s*(?:제\s*)?\d\s*순위\s*$")


@dataclass
class GridRow:
    is_head: bool
    cells: list[str]
    owns: list[bool]  # 이 행에서 시작한 칸이면 True(rowspan으로 펴 채운 칸은 False)


@dataclass
class TablePart:
    block: Block
    rows: list[GridRow]


@dataclass
class TableGroup:
    """이어 붙인 표 1개. table_index는 문서 안에서 1부터."""

    table_index: int
    parts: list[TablePart] = field(default_factory=list)
    join_reasons: list[str] = field(default_factory=list)


@dataclass
class TableRow:
    """행 조항 1개의 재료. 스키마 Clause(PDF_TABLE_ROW, parent_clause_id = 그 쪽 표 블록)가 된다."""

    group: TableGroup
    part: TablePart
    row_index: int
    cells: list[str]
    text: str
    grid_index: int  # part.rows 안의 위치(머리행 포함). 행 상자를 짝짓는다(269)


class _RowParser(HTMLParser):
    """맨 바깥 표의 행·칸(rowspan·colspan)을 모은다. 칸 안의 중첩 표는 글자로 펴서 넣는다."""

    def __init__(self) -> None:
        super().__init__()
        self.depth = 0
        self.in_head = False
        self.rows: list[tuple[bool, list[tuple[str, int, int]]]] = []
        self.row: list[tuple[str, int, int]] | None = None
        self.row_is_head = False
        self.cell: list[str] | None = None
        self.span = (1, 1)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "table":
            self.depth += 1
        elif self.depth != 1:
            if tag == "br" and self.cell is not None:
                self.cell.append(" ")
        elif tag == "thead":
            self.in_head = True
        elif tag == "tbody":
            self.in_head = False
        elif tag == "tr":
            self.row, self.row_is_head = [], self.in_head
        elif tag in ("td", "th"):
            if self.row is None:  # tr 없이 td가 오는 html도 있다
                self.row, self.row_is_head = [], self.in_head
            values = dict(attrs)
            self.cell = []
            self.span = (_to_span(values.get("rowspan")), _to_span(values.get("colspan")))
        elif tag == "br" and self.cell is not None:
            self.cell.append(" ")

    def handle_endtag(self, tag: str) -> None:
        if tag == "table":
            self.depth -= 1
        elif (
            self.depth == 1
            and tag in ("td", "th")
            and self.cell is not None
            and self.row is not None
        ):
            text = _NUMBER_SPACE.sub(r"\1,", _SPACE.sub(" ", "".join(self.cell)).strip())
            self.row.append((text, *self.span))
            self.cell = None
        elif self.depth == 1 and tag == "tr" and self.row is not None:
            self.rows.append((self.row_is_head, self.row))
            self.row = None

    def handle_data(self, data: str) -> None:
        if self.cell is not None:
            self.cell.append(data + (" " if self.depth > 1 else ""))


def build_grid(html: str) -> list[GridRow]:
    """표 html → 행 목록. rowspan·colspan은 펴서 채운다."""
    parser = _RowParser()
    parser.feed(html or "")
    if parser.row:  # 닫히지 않은 마지막 행
        parser.rows.append((parser.row_is_head, parser.row))
    grid: list[GridRow] = []
    carry: dict[int, tuple[str, int]] = {}  # 열 → (글자, 아래로 더 채울 행 수)
    for is_head, raw_cells in parser.rows:
        cells: list[str] = []
        owns: list[bool] = []
        queue = list(raw_cells)
        col = 0
        while queue or any(k >= col for k in carry):
            if col in carry:
                text, left = carry[col]
                cells.append(text)
                owns.append(False)
                if left - 1 <= 0:
                    del carry[col]
                else:
                    carry[col] = (text, left - 1)
                col += 1
                continue
            if not queue:
                break
            text, rowspan, colspan = queue.pop(0)
            for k in range(colspan):
                cells.append(text)
                owns.append(k == 0)
                if rowspan > 1:
                    carry[col] = (text, rowspan - 1)
                col += 1
        grid.append(GridRow(is_head=is_head, cells=cells, owns=owns))
    return grid


def build_header_labels(grid: list[GridRow]) -> list[str]:
    """머리행(thead)들을 열마다 위에서 아래로 이은 머리글. thead가 없으면 첫 행."""
    heads = [r.cells for r in grid if r.is_head] or ([grid[0].cells] if grid else [])
    width = max((len(h) for h in heads), default=0)
    labels = []
    for col in range(width):
        parts: list[str] = []
        for head in heads:
            if col < len(head) and head[col] and head[col] not in parts:
                parts.append(head[col])
        labels.append(" ".join(parts))
    return labels


def group_tables(blocks: list[Block]) -> list[TableGroup]:
    body = [b for b in blocks if not b.is_page_furniture]
    groups: list[TableGroup] = []
    previous: tuple[int, TablePart] | None = None  # (body 안 위치, 앞 표)
    for i, block in enumerate(body):
        if block.category != "table":
            continue
        part = TablePart(block=block, rows=build_grid(block.html))
        reason = _join_reason(body, i, part, previous)
        if reason and groups:
            if reason == _JOIN_NO_HEAD:
                _mark_repeated_head(part, groups[-1].parts[0].rows)
            groups[-1].parts.append(part)
            groups[-1].join_reasons.append(reason)
        else:
            groups.append(TableGroup(table_index=len(groups) + 1, parts=[part]))
        previous = (i, part)
    return groups


def build_table_rows(groups: list[TableGroup]) -> list[TableRow]:
    """표 행 조항 재료. 행 글은 "머리글: 값 | …".

    머리행(이어지는 쪽에 반복된 머리행 포함)은 행 조항으로 만들지 않는다.
    """
    rows: list[TableRow] = []
    for group in groups:
        first = group.parts[0].rows
        has_head = any(r.is_head for r in first)
        first_is_data = not has_head and _starts_with_ordinal_rows(first)
        header = [] if first_is_data else build_header_labels(first)
        row_index = 0
        for part_no, part in enumerate(group.parts):
            for k, grid_row in enumerate(part.rows):
                skip_first = not has_head and not first_is_data and part_no == 0 and k == 0
                if grid_row.is_head or skip_first:
                    continue
                row_index += 1
                labels = header + [""] * max(0, len(grid_row.cells) - len(header))
                text = " | ".join(
                    f"{h}: {v}" if h and h != v else v
                    for h, v in zip(labels, grid_row.cells, strict=False)
                    if v
                )
                rows.append(
                    TableRow(
                        group=group,
                        part=part,
                        row_index=row_index,
                        cells=grid_row.cells,
                        text=text,
                        grid_index=k,
                    )
                )
    return rows


def _starts_with_ordinal_rows(rows: list[GridRow]) -> bool:
    """머리행 없이 「1순위 | 조건」 행으로 시작하는 표(501 행복주택 순위 표, 개발셋 15개 공고).

    첫 행을 머리글로 쓰면 「1순위: 2순위 | (1순위 조건): (2순위 조건)」으로 틀어진다. 첫 행과 둘째
    행의 첫 칸이 둘 다 「N순위」면 첫 행도 데이터다.
    """
    return len(rows) >= 2 and all(r.cells and _ORDINAL_CELL.match(r.cells[0]) for r in rows[:2])


def _join_reason(
    body: list[Block], i: int, part: TablePart, previous: tuple[int, TablePart] | None
) -> str | None:
    if previous is None:
        return None
    prev_index, prev_part = previous
    block, prev_block = part.block, prev_part.block
    if block.page_index is None or prev_block.page_index is None:
        return None
    if block.page_index != prev_block.page_index + 1:
        return None
    first_on_page = i == 0 or body[i - 1].page_index != block.page_index
    prev_last_on_page = prev_index == i - 1
    if not (first_on_page and prev_last_on_page):
        return None
    has_head = any(r.is_head for r in part.rows)
    if has_head and _head_similarity(part.rows, prev_part.rows) >= HEAD_SIMILARITY:
        return "머리행 같음"
    if len([r for r in part.rows if not r.is_head]) <= SHORT_TABLE_ROWS:
        return "다음 쪽 첫 요소가 짧은 표"
    if not has_head and _count_columns(part.rows) == _count_columns(prev_part.rows):
        return _JOIN_NO_HEAD
    return None


def _count_columns(rows: list[GridRow]) -> int:
    return max((len(r.cells) for r in rows), default=0)


def _mark_repeated_head(part: TablePart, first_rows: list[GridRow]) -> None:
    """thead 없이 tbody 첫 행에 머리행을 다시 적은 표(LH 995)는 그 행을 머리행으로 돌린다."""
    if not part.rows:
        return
    header = _SPACE.sub("", "".join(build_header_labels(first_rows)))
    first = _SPACE.sub("", "".join(part.rows[0].cells))
    if SequenceMatcher(None, header, first).ratio() >= HEAD_SIMILARITY:
        part.rows[0].is_head = True


def _head_similarity(a: list[GridRow], b: list[GridRow]) -> float:
    def flat(grid: list[GridRow]) -> str:
        return _SPACE.sub("", "".join(build_header_labels(grid)))

    return SequenceMatcher(None, flat(a), flat(b)).ratio()


def _to_span(value: str | None) -> int:
    try:
        return max(1, int(value or 1))
    except ValueError:
        return 1

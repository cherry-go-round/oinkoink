"""번호 항목 재분할(P2 ④, 결정 57, 151 B5).

목록·문단 블록의 줄을 ①②·㉮㉯·"①-㉮" 기호로 다시 자른다. Upstage 요소 경계는 번호 항목과
맞지 않아서, 딸린 `*`·※ 줄이 **다음** 항목과 한 요소로 묶여 오는 일이 많다. 그래서 `*`·※ 줄은
바로 **앞** 항목에 붙인다. 표·제목이 끼거나 쪽이 바뀌면 앞 항목에 붙이지 않는다.
항목 좌표는 항목 줄의 단어(Upstage `words`)를 감싼 상자다. 단어로 못 찾으면 요소 상자다(269).
"""

import re
from dataclasses import dataclass, field

from oinkoink_ai.parse.blocks import Block
from oinkoink_ai.parse.coords import build_words_bbox

_CIRCLED_NUM = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"
_CIRCLED_KO = "".join(chr(c) for c in range(0x326E, 0x327C))  # ㉮~㉻
_ITEM_MARK = re.compile(rf"^\s*([{_CIRCLED_NUM}](?:\s*-\s*[{_CIRCLED_KO}])?|[{_CIRCLED_KO}])\s*")
_NOTE_MARK = re.compile(r"^\s*[*＊※]")
_SPLIT_CATEGORIES = frozenset({"list", "paragraph"})


@dataclass
class Item:
    """재분할 항목 1개. 스키마 Clause(PDF_BLOCK, parent_clause_id = 첫 블록)가 된다."""

    marker: str
    page_index: int | None
    printed_page: str | None
    section_path: list[str]
    lines: list[str]
    notes: list[str] = field(default_factory=list)
    blocks: list[Block] = field(default_factory=list)
    source_lines: list[tuple[Block, str]] = field(default_factory=list)  # 줄과 그 줄이 있던 요소

    @property
    def text(self) -> str:
        return "\n".join([" ".join(self.lines), *self.notes])


def split_items(blocks: list[Block]) -> list[Item]:
    items: list[Item] = []
    current: Item | None = None
    last_page: int | None = None
    for block in blocks:
        if block.category not in _SPLIT_CATEGORIES or block.is_page_furniture or block.is_heading:
            if not block.is_page_furniture:
                current = None
            continue
        if block.page_index != last_page:
            current = None
            last_page = block.page_index
        for line in (ln.strip() for ln in block.text.splitlines()):
            if not line:
                continue
            mark = _ITEM_MARK.match(line)
            if mark:
                current = Item(
                    marker=mark.group(1).replace(" ", ""),
                    page_index=block.page_index,
                    printed_page=block.printed_page,
                    section_path=list(block.section_path),
                    lines=[line],
                    blocks=[block],
                    source_lines=[(block, line)],
                )
                items.append(current)
            elif _NOTE_MARK.match(line) and current is not None:
                current.notes.append(line)
                current.source_lines.append((block, line))
                if block not in current.blocks:
                    current.blocks.append(block)
            elif current is not None and block in current.blocks:
                current.source_lines.append((block, line))
                # 같은 요소 안에서 줄이 바뀐 이어지는 글. *·※ 줄 다음이면 그 주석의 이어지는 글이다
                if current.notes:
                    current.notes[-1] += " " + line
                else:
                    current.lines.append(line)
            else:
                current = None  # 번호 없는 일반 문단은 재분할하지 않는다
    return items


def build_item_bbox(item: Item) -> list[float] | None:
    """항목 줄의 단어를 감싼 상자. 단어로 못 찾으면 항목이 걸친 요소 상자들을 감싼 상자.

    모두 같은 쪽이다(쪽이 바뀌면 항목이 끊긴다).
    """
    if all(b.words for b in item.blocks):
        words_bbox = build_words_bbox([(b.words, line) for b, line in item.source_lines])
        if words_bbox:
            return words_bbox
    boxes = [b.bbox for b in item.blocks if b.bbox]
    if not boxes:
        return None
    return [
        min(b[0] for b in boxes),
        min(b[1] for b in boxes),
        max(b[2] for b in boxes),
        max(b[3] for b in boxes),
    ]

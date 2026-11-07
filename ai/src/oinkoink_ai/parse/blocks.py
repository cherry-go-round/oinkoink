"""Upstage 응답 요소 → 블록(P2 ①), 인쇄 쪽 채우기(P2 ②)."""

import re
from dataclasses import dataclass, field
from typing import Any

PAGE_FURNITURE = frozenset({"header", "footer"})

# 쪽 번호만 있는 요소(LH 쪽 꼬리 "- 1 -", "23")
_PAGE_MARK = re.compile(r"^\s*[-–—]\s*(\d{1,3})\s*[-–—]\s*$|^\s*(\d{1,3})\s*$")
# 쪽 머리 앞·뒤 숫자(SH "23 Ⅰ. 공급개요")
_HEADER_NUMBER = re.compile(r"^\s*(\d{1,3})\b|\b(\d{1,3})\s*$")
# 「|」로 나눈 쪽 꼬리(SH 장기전세 "www.i-sh.co.kr | 5", "6 | 서울주택도시개발공사"). 못 읽으면 그
# 공고의 인쇄 쪽이 모두 비어 "공고문 29쪽" 참조가 풀리지 않았다(512: 4개 공고 103행)
_BAR_PAGE = re.compile(r"^\s*(\d{1,3})\s*\||\|\s*(\d{1,3})\s*$")


@dataclass(frozen=True)
class Word:
    """요소 안 단어 1개(Upstage `words`, 읽기 순서). 표 행·항목 좌표(269)에 쓴다."""

    text: str
    bbox: list[float]


@dataclass
class Block:
    """후처리 중의 Upstage 요소 1개. 끝나면 스키마 Clause(PDF_BLOCK)가 된다."""

    seq: int
    upstage_id: int | None
    category: str
    page_index: int | None
    bbox: list[float] | None
    text: str
    html: str
    printed_page: str | None = None
    section_path: list[str] = field(default_factory=list)
    is_heading: bool = False
    words: list[Word] = field(default_factory=list)

    @property
    def is_page_furniture(self) -> bool:
        return self.category in PAGE_FURNITURE


def build_bbox(coordinates: list[dict[str, float]] | None) -> list[float] | None:
    """꼭짓점 4개(0~1, 왼쪽 위 원점) → [x0, y0, x1, y1]. 0~1 밖으로 조금 나간 값은 자른다."""
    if not coordinates:
        return None
    xs = [_clip(p["x"]) for p in coordinates]
    ys = [_clip(p["y"]) for p in coordinates]
    return [round(min(xs), 4), round(min(ys), 4), round(max(xs), 4), round(max(ys), 4)]


def build_blocks(response: dict[str, Any]) -> list[Block]:
    """응답 요소를 읽기 순서대로 블록으로 바꾼다. page는 1부터라 page_index = page − 1."""
    elements = response.get("elements") or []
    pages = [e["page"] for e in elements if isinstance(e.get("page"), int)]
    # 문서에 0부터인지 적혀 있지 않아 응답으로 판단한다(PoC 148: 늘 1부터였다)
    page_base = 0 if pages and min(pages) == 0 else 1
    blocks = []
    for seq, element in enumerate(elements, 1):
        content = element.get("content") or {}
        page = element.get("page")
        blocks.append(
            Block(
                seq=seq,
                upstage_id=element.get("id"),
                category=element.get("category") or "",
                page_index=page - page_base if isinstance(page, int) else None,
                bbox=build_bbox(element.get("coordinates")),
                text=content.get("text") or "",
                html=content.get("html") or "",
                words=_build_words(element.get("words")),
            )
        )
    return blocks


def _build_words(raw: Any) -> list[Word]:
    """`words`가 없거나(옵션 끔·HWP) 모양이 다른 단어는 버린다."""
    words: list[Word] = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict) or not isinstance(item.get("text"), str):
            continue
        try:
            bbox = build_bbox(item.get("coordinates"))
        except (KeyError, TypeError, ValueError):
            continue
        if bbox:
            words.append(Word(text=item["text"], bbox=bbox))
    return words


def fill_printed_pages(blocks: list[Block]) -> None:
    """쪽 머리·꼬리 숫자로 인쇄 쪽을 채운다(151·174 J3: footer도 봐야 LH가 채워진다).

    한 PDF 쪽에 인쇄 면이 둘(2-up)이면 왼쪽·오른쪽 반에 번호가 하나씩 있어, 블록이 놓인 반쪽의
    번호를 쓴다. 번호가 없는 쪽은 비워 둔다(근거는 쪽 + 원문으로 연다).
    """
    halves: dict[int, dict[str, int]] = {}
    for block in blocks:
        number = _page_number(block)
        if number is not None and block.bbox and block.page_index is not None:
            side = "L" if _x_middle(block.bbox) < 0.5 else "R"
            halves.setdefault(block.page_index, {}).setdefault(side, number)
    for block in blocks:
        half = halves.get(block.page_index) if block.page_index is not None else None
        if not half:
            continue
        if len(half) == 2 and half["L"] != half["R"] and block.bbox:
            block.printed_page = str(half["L"] if _x_middle(block.bbox) < 0.5 else half["R"])
        else:
            block.printed_page = str(next(iter(half.values())))


def _page_number(block: Block) -> int | None:
    if not block.is_page_furniture:
        return None
    text = block.text.strip()
    match = _PAGE_MARK.match(text) or _BAR_PAGE.search(text)
    if not match and block.category == "header":
        match = _HEADER_NUMBER.search(text)
    return int(match.group(1) or match.group(2)) if match else None


def _x_middle(bbox: list[float]) -> float:
    return (bbox[0] + bbox[2]) / 2


def _clip(value: float) -> float:
    return min(max(float(value), 0.0), 1.0)

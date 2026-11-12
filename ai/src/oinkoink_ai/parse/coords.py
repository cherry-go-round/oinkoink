"""표 행·재분할 항목 좌표(P2 ⑥, 269). PoC 150의 `row_boxes_from_words`·`table_rulings`를 옮겼다.

- 표 행: 행 칸 글자를 그 표 요소의 단어(Upstage `words`)와 앞에서부터 맞춰 행의 글자 줄을 잡고,
  이웃한 두 행 사이 경계를 PDF 가로 괘선에 맞춘다. 괘선이 없으면 틈의 가운데로 나눈다.
- 항목: 항목 줄 글자를 그 요소의 단어 글자에서 찾아, 찾은 단어를 감싼 상자로 한다.
- 행 글자 낱말의 절반 이상이 맞아야 상자를 낸다. 못 내면 None이고, 부르는 쪽이 표·요소 상자로 둔다.

PDF는 내려받은 신뢰하지 않는 데이터라 선 좌표만 읽는다. 열거나 읽지 못하면 괘선 없이 계속한다.
"""

import io
import logging
import re
import unicodedata
from collections.abc import Sequence
from typing import Any

from oinkoink_ai.parse.blocks import Word
from oinkoink_ai.parse.tables import GridRow

logger = logging.getLogger(__name__)

MIN_MATCH_RATIO = 0.5  # 행·항목 글자 중 단어와 맞은 비율이 이보다 낮으면 상자를 내지 않는다
_SEARCH_AHEAD = 80  # 낱말 하나를 찾을 때 앞으로 볼 단어 수(PoC 150)
_RULING_MIN_WIDTH = 0.03  # 쪽 너비 대비. 글자 밑줄 같은 짧은 선은 괘선이 아니다
_RULING_MARGIN = 0.01  # 표 상자 위아래로 이만큼 벗어난 선까지 표 괘선으로 본다
_DOUBLE_RULING = 0.002  # 이보다 가까운 두 선(겹줄)은 하나로 본다
_SPACE = re.compile(r"\s+")


def normalize_word(text: str) -> str:
    return _SPACE.sub("", unicodedata.normalize("NFKC", text or ""))


class PdfRulings:
    """문서 1개의 쪽별 가로 괘선. PDF는 처음 필요할 때 한 번 연다. `close()`로 닫는다."""

    def __init__(self, content: bytes | None):
        self._content = content
        self._pdf: Any = None
        self._failed = content is None
        self._pages: dict[int, list[tuple[float, float, float]] | None] = {}

    def for_table(self, page_index: int, table_bbox: Sequence[float]) -> list[float] | None:
        """그 쪽 표 상자 안 가로 괘선의 y(0~1, 위 기준) 목록. PDF·쪽을 못 읽으면 None."""
        lines = self._page_lines(page_index)
        if lines is None:
            return None
        x0, y0, x1, y1 = table_bbox
        ys = sorted(
            y
            for y, left, right in lines
            if right > x0 and left < x1 and y0 - _RULING_MARGIN <= y <= y1 + _RULING_MARGIN
        )
        merged: list[float] = []
        for y in ys:
            if not merged or y - merged[-1] > _DOUBLE_RULING:
                merged.append(y)
        return merged

    def close(self) -> None:
        if self._pdf is not None:
            self._pdf.close()
            self._pdf = None

    def _page_lines(self, page_index: int) -> list[tuple[float, float, float]] | None:
        if page_index in self._pages:
            return self._pages[page_index]
        lines = None
        pdf = self._open()
        if pdf is not None:
            try:
                lines = _read_page_lines(pdf.pages[page_index])
            except Exception as e:  # 깨진 쪽·범위 밖. 내용은 믿지 않으므로 예외 이름만 남긴다
                logger.warning("rulings skip page=%d (%s)", page_index, type(e).__name__)
        self._pages[page_index] = lines
        return lines

    def _open(self) -> Any:
        if self._pdf is None and not self._failed:
            try:
                import pdfplumber

                self._pdf = pdfplumber.open(io.BytesIO(self._content or b""))
            except Exception as e:
                self._failed = True
                logger.warning("rulings skip pdf (%s)", type(e).__name__)
        return self._pdf


def _read_page_lines(page: Any) -> list[tuple[float, float, float]] | None:
    """쪽의 가로선 (y, x0, x1), 모두 0~1. 돌린 쪽은 좌표계가 달라 읽지 않는다."""
    if page.rotation % 360:
        return None
    width, height = float(page.width), float(page.height)
    if width <= 0 or height <= 0:
        return None
    return [
        (e["top"] / height, e["x0"] / width, e["x1"] / width)
        for e in page.edges
        if e.get("orientation") == "h" and e["x1"] - e["x0"] > _RULING_MIN_WIDTH * width
    ]


def build_row_boxes(
    words: Sequence[Word],
    rows: Sequence[GridRow],
    table_bbox: Sequence[float],
    rulings: Sequence[float] | None,
) -> list[list[float] | None]:
    """표 요소 1개의 행마다 상자([x0, y0, x1, y1]) 또는 None. 행 순서는 `rows`(머리행 포함)와 같다.

    행에서 시작한 칸(rowspan으로 펴 채운 칸 제외)의 낱말을 단어와 앞에서부터 맞춘다. 맞은 단어의
    가장 위 글자 줄을 그 행의 기준 높이로 삼는다. 이웃한 두 행이 모두 상자를 가지면 두 기준 높이
    사이의 괘선(없으면 틈 가운데)을 경계로 한다. 가로는 표 상자 너비다.
    """
    norms = [normalize_word(w.text) for w in words]
    pos = 0
    lines: list[_RowLine | None] = []
    for row in rows:
        tokens = [
            n
            for cell, own in zip(row.cells, row.owns, strict=False)
            if own
            for part in cell.split()
            if (n := normalize_word(part))
        ]
        matched: list[Word] = []
        for token in tokens:
            for j in range(pos, min(pos + _SEARCH_AHEAD, len(words))):
                if norms[j] == token:
                    matched.append(words[j])
                    pos = j + 1
                    break
        if not tokens or len(matched) < MIN_MATCH_RATIO * len(tokens):
            lines.append(None)
            continue
        lines.append(_RowLine.from_words(matched))

    rulings = list(rulings or [])
    for upper, lower in zip(lines, lines[1:], strict=False):
        if upper is None or lower is None:
            continue
        # 짝 행(소득있음/소득없음)은 위 행이 아래 행을 덮어 순서가 뒤집힐 수 있다
        gap_mid = (upper.bottom + lower.top) / 2
        between = [y for y in rulings if upper.anchor < y < lower.anchor]
        edge = min(between, key=lambda y: abs(y - gap_mid)) if between else gap_mid
        upper.bottom = lower.top = edge
        upper.bottom_fixed = lower.top_fixed = True
    for line in lines:
        if line is None:
            continue
        if not line.top_fixed:  # 이웃 행 상자가 없는 위쪽: 글자 줄 바로 위 괘선
            above = [y for y in rulings if y < line.anchor]
            if above:
                line.top = max(above)
        if not line.bottom_fixed:  # 아래쪽: 글자 줄 바로 아래 괘선
            below = [y for y in rulings if y > line.anchor]
            if below:
                line.bottom = min(below)

    x0, top_limit, x1, bottom_limit = table_bbox
    boxes: list[list[float] | None] = []
    for line in lines:
        if line is None:
            boxes.append(None)
            continue
        top = max(line.top, top_limit)
        bottom = min(line.bottom, bottom_limit)
        boxes.append([x0, round(top, 4), x1, round(bottom, 4)] if bottom > top else None)
    return boxes


class _RowLine:
    """행 1개의 글자 줄. anchor는 괘선을 고를 때 쓰는 기준 높이다."""

    def __init__(self, top: float, bottom: float, anchor: float):
        self.top = top
        self.bottom = bottom
        self.anchor = anchor
        self.top_fixed = False
        self.bottom_fixed = False

    @classmethod
    def from_words(cls, matched: list[Word]) -> "_RowLine":
        centers = sorted((w.bbox[1] + w.bbox[3]) / 2 for w in matched)
        heights = sorted(w.bbox[3] - w.bbox[1] for w in matched)
        mid = centers[len(centers) // 2]
        height = heights[len(heights) // 2] or 0.005
        near = [w for w in matched if abs((w.bbox[1] + w.bbox[3]) / 2 - mid) <= 0.8 * height]
        # 기준 높이는 가장 위 글자 줄(단어 2개 이상)이다. 두 행에 걸친 칸(단지명·면적)의 글자는
        # 두 행 가운데에 놓여 중앙값을 끌어내려, 짝 행(소득있음/소득없음) 사이 괘선을 건너뛰게
        # 한다(PoC 150)
        anchor, line = mid, []
        for y in centers:
            if line and y - line[0] > 0.6 * height:
                if len(line) >= 2:
                    break
                line = []
            line.append(y)
        if len(line) >= 2:
            anchor = sum(line) / len(line)
        return cls(
            top=min(w.bbox[1] for w in near), bottom=max(w.bbox[3] for w in near), anchor=anchor
        )


def build_words_bbox(sources: Sequence[tuple[Sequence[Word], str]]) -> list[float] | None:
    """(요소 단어, 그 요소의 줄) 목록 → 찾은 줄의 단어를 감싼 상자. 못 찾은 글자가 절반을 넘으면
    None.

    줄은 공백을 뺀 글자로 그 요소 단어 글자를 이은 문자열에서 앞에서부터 찾는다.
    """
    found: list[Word] = []
    total = hit = 0
    offsets: dict[int, int] = {}  # 요소(단어 목록 id)별로 다음 줄을 찾기 시작할 위치
    texts: dict[int, tuple[str, list[int]]] = {}
    for words, line in sources:
        target = normalize_word(line)
        if not target:
            continue
        total += len(target)
        key = id(words)
        if key not in texts:
            texts[key] = _join_words(words)
        joined, owner = texts[key]
        start = joined.find(target, offsets.get(key, 0))
        if start < 0:
            continue
        end = start + len(target)
        offsets[key] = end
        hit += len(target)
        found.extend(words[i] for i in sorted(set(owner[start:end])))
    if not found or hit < MIN_MATCH_RATIO * total:
        return None
    return [
        min(w.bbox[0] for w in found),
        min(w.bbox[1] for w in found),
        max(w.bbox[2] for w in found),
        max(w.bbox[3] for w in found),
    ]


def _join_words(words: Sequence[Word]) -> tuple[str, list[int]]:
    """단어 글자를 공백 없이 잇고, 글자마다 몇 번째 단어인지 적는다."""
    chars: list[str] = []
    owner: list[int] = []
    for i, word in enumerate(words):
        text = normalize_word(word.text)
        chars.append(text)
        owner.extend([i] * len(text))
    return "".join(chars), owner

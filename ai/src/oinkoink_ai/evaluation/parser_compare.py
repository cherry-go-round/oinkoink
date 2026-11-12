"""공고문 파싱 비교(519): 같은 공고의 HWPX를 정답으로 Upstage 응답과 pdfplumber 결과를 잰다.

    cd ai
    uv run python -m oinkoink_ai.evaluation.parser_compare --manifest <대상.json> [--out 표.md]

대상 파일은 `{"targets": [...]}`이고 항목마다 `notice_version_id`·`title`·`hwpx`·`pdf`·`upstage`·
`upstage_meta`가 있다(모두 파일 경로).
`upstage`는 저장된 응답(`parsed/<해시>/<옵션>.json`), `upstage_meta`는 그 호출 기록이다.
파일만 읽는다. Upstage·LLM을 부르지 않는다(비용 0).

정답은 HWPX `Contents/section*.xml`의 표(칸 위치·병합·글자)와 문단이다. 글자 있는 칸이 3개보다
적은 표는 꾸밈(글상자·제목 띠·빈 서식)으로 보고 본문에 넣는다(파서 쪽도 같다). 글자는 NFKC로
바꾸고 공백을 모두 지워 비교한다. 머리말·꼬리말·쪽 번호·그림은 뺀다.

pdfplumber 시간은 이 파일의 읽기 전체(표 찾기 + 칸마다 글자 뽑기 + 표 밖 줄)를 잰 값이다.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import unicodedata
import zipfile
from collections import Counter
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from io import BytesIO
from pathlib import Path
from typing import Any
from xml.etree import ElementTree

import pdfplumber

from oinkoink_ai.parse.tables import build_grid

USD_PER_UPSTAGE_PAGE = 0.01  # Document Parse standard
PARSERS = {"upstage": "Upstage", "pdfplumber": "pdfplumber"}
SAME_TEXT_MIN = 0.9  # 정답 글자가 PDF 글자층에 이만큼 없으면 다른 글로 본다
MIN_TABLE_OVERLAP = 0.5  # 칸 절반 이상이 겹치면 같은 표(의 조각)로 본다
MIN_TABLE_CELLS = 3  # 글자 있는 칸이 이보다 적으면 표가 아니라 꾸밈(글상자·제목 띠·빈 서식)이다
MIN_UNIT_CHARS = 2  # 이보다 짧은 줄·칸은 정답 글에서 자리를 찾지 않고 남은 글자끼리 맞춘다
_HP = "{http://www.hancom.co.kr/hwpml/2011/paragraph}"
_SKIPPED_CONTROLS = {f"{_HP}header", f"{_HP}footer", f"{_HP}pageNum", f"{_HP}autoNum"}
_UPSTAGE_SKIPPED = {"header", "footer", "figure"}
_PAGE_NUMBER = re.compile(r"^-?\d{1,3}-?$|^\d{1,3}/\d{1,3}$")
_SPACE = re.compile(r"\s+")


@dataclass
class Cell:
    row: int
    col: int
    rowspan: int
    colspan: int
    text: str  # 공백 지운 글자


@dataclass
class Table:
    cells: list[Cell]
    nested: bool = False  # 다른 표의 칸 안에 든 표(정답에서만 안다)

    def list_rows(self) -> list[list[Cell]]:
        """행마다 그 행에 걸친 칸(위에서 내려온 병합 칸 포함)을 열 순서로."""
        height = max((c.row + c.rowspan for c in self.cells), default=0)
        rows: list[list[Cell]] = [[] for _ in range(height)]
        for cell in sorted(self.cells, key=lambda c: (c.col, c.row)):
            for r in range(cell.row, cell.row + cell.rowspan):
                rows[r].append(cell)
        return rows


@dataclass
class ParsedDoc:
    tables: list[Table] = field(default_factory=list)
    units: list[str] = field(default_factory=list)  # 문서 순서의 문단·칸 글자(공백 지움)
    seconds: float | None = None
    pages: int | None = None

    @property
    def text(self) -> str:
        return "".join(self.units)


def normalize(text: str | None) -> str:
    return _SPACE.sub("", unicodedata.normalize("NFKC", text or ""))


# ---------- 정답: HWPX ----------


def read_hwpx(content: bytes) -> ParsedDoc:
    doc = ParsedDoc()
    with zipfile.ZipFile(BytesIO(content)) as archive:
        names = sorted(
            (n for n in archive.namelist() if re.fullmatch(r"Contents/section\d+\.xml", n)),
            key=lambda n: int(re.findall(r"\d+", n)[0]),
        )
        for name in names:
            root = ElementTree.fromstring(archive.read(name))
            for paragraph in root.findall(f"{_HP}p"):
                _read_paragraph(paragraph, doc, None)
    return doc


def _read_paragraph(paragraph: ElementTree.Element, doc: ParsedDoc, sink: list[str] | None) -> None:
    """문단 글자를 sink(칸 안)나 doc.units(본문)에 넣고, 안의 표·글상자를 차례로 읽는다."""
    parts: list[str] = []

    def flush() -> None:
        text = normalize("".join(parts))
        parts.clear()
        if text:
            (sink if sink is not None else doc.units).append(text)

    def walk(node: ElementTree.Element) -> None:
        if node.tag in _SKIPPED_CONTROLS:
            return
        if node.tag == f"{_HP}t":
            parts.append("".join(node.itertext()))
            return
        if node.tag == f"{_HP}tbl":
            flush()
            _read_table(node, doc, sink)
            return
        if node.tag == f"{_HP}p":  # 글상자·각주 안의 문단
            flush()
            _read_paragraph(node, doc, sink)
            return
        for child in node:
            walk(child)

    for child in paragraph:
        walk(child)
    flush()


def _read_table(node: ElementTree.Element, doc: ParsedDoc, sink: list[str] | None) -> None:
    cell_nodes = node.findall(f"{_HP}tr/{_HP}tc")
    if len(cell_nodes) <= 1:  # 글상자로 쓰는 1칸 표
        for cell_node in cell_nodes:
            for paragraph in cell_node.findall(f"{_HP}subList/{_HP}p"):
                _read_paragraph(paragraph, doc, sink)
        return
    table = Table(cells=[], nested=sink is not None)
    doc.tables.append(table)  # 안쪽 표보다 먼저 넣어 문서 순서를 지킨다
    for cell_node in cell_nodes:
        texts: list[str] = []
        for paragraph in cell_node.findall(f"{_HP}subList/{_HP}p"):
            _read_paragraph(paragraph, doc, texts)
        address = cell_node.find(f"{_HP}cellAddr")
        span = cell_node.find(f"{_HP}cellSpan")
        text = "".join(texts)
        table.cells.append(
            Cell(
                row=int(address.get("rowAddr", 0)) if address is not None else 0,
                col=int(address.get("colAddr", 0)) if address is not None else 0,
                rowspan=int(span.get("rowSpan", 1)) if span is not None else 1,
                colspan=int(span.get("colSpan", 1)) if span is not None else 1,
                text=text,
            )
        )
        if sink is None and text:
            doc.units.append(text)
    table.cells.sort(key=lambda c: (c.row, c.col))
    if not _is_real_table(table.cells):
        doc.tables.remove(table)


def _is_real_table(cells: list[Cell]) -> bool:
    return sum(1 for c in cells if c.text) >= MIN_TABLE_CELLS


# ---------- Upstage 저장 응답 ----------


def read_upstage(response: dict[str, Any], meta: dict[str, Any] | None = None) -> ParsedDoc:
    doc = ParsedDoc(
        seconds=(meta or {}).get("elapsed_seconds"), pages=(meta or {}).get("usage_pages")
    )
    for element in response.get("elements", []):
        category = element.get("category")
        content = element.get("content") or {}
        if category in _UPSTAGE_SKIPPED:
            continue
        if category == "table":
            _add_table(doc, _build_cells_from_grid(content.get("html") or ""))
            continue
        for line in (content.get("text") or "").splitlines():
            _add_line(doc, line)
    return doc


def _build_cells_from_grid(html: str) -> list[Cell]:
    """`parse.tables.build_grid`의 펴 채운 격자에서 칸 시작 위치와 병합 크기를 되찾는다."""
    grid = build_grid(html)
    cells: list[Cell] = []
    for r, row in enumerate(grid):
        for c, text in enumerate(row.cells):
            if not row.owns[c]:
                continue
            colspan = 1
            while c + colspan < len(row.cells) and _is_copy(row, c + colspan):
                colspan += 1
            rowspan = 1
            while r + rowspan < len(grid) and _is_carried(grid[r + rowspan], c, text):
                rowspan += 1
            cells.append(Cell(r, c, rowspan, colspan, normalize(text)))
    return cells


def _is_copy(row: Any, col: int) -> bool:
    return not row.owns[col] and col < len(row.copies) and row.copies[col]


def _is_carried(row: Any, col: int, text: str) -> bool:
    return (
        col < len(row.cells)
        and not row.owns[col]
        and row.cells[col] == text
        and not (col < len(row.copies) and row.copies[col])
    )


# ---------- pdfplumber ----------


def read_pdfplumber(content: bytes) -> ParsedDoc:
    """괘선 기준 표(기본 설정)와 표 밖 글자 줄. 병합은 칸 상자가 걸친 격자 줄 수로 센다."""
    doc = ParsedDoc()
    started = time.perf_counter()
    with pdfplumber.open(BytesIO(content)) as pdf:
        doc.pages = len(pdf.pages)
        for page in pdf.pages:
            found = page.find_tables()
            boxes = [t.bbox for t in found]
            segments: list[tuple[float, Any]] = [
                (t.bbox[1], _build_cells_from_boxes(page, t)) for t in found
            ]
            outside = page.filter(lambda obj, boxes=boxes: not _is_inside(obj, boxes))
            for line in outside.extract_text_lines():
                segments.append((line["top"], line["text"]))
            for _, item in sorted(segments, key=lambda s: s[0]):
                if isinstance(item, str):
                    _add_line(doc, item)
                else:
                    _add_table(doc, item)
    doc.seconds = round(time.perf_counter() - started, 2)
    return doc


def _is_inside(obj: dict[str, Any], boxes: list[tuple[float, float, float, float]]) -> bool:
    if obj.get("object_type") != "char":
        return False
    x, y = (obj["x0"] + obj["x1"]) / 2, (obj["top"] + obj["bottom"]) / 2
    return any(x0 <= x <= x1 and top <= y <= bottom for x0, top, x1, bottom in boxes)


def _build_cells_from_boxes(page: Any, table: Any) -> list[Cell]:
    boxes = [box for box in table.cells if box]
    xs = sorted({round(box[0], 1) for box in boxes})
    tops = sorted({round(box[1], 1) for box in boxes})
    cells: list[Cell] = []
    for x0, top, x1, bottom in boxes:
        text = page.crop((x0, top, x1, bottom), strict=False).extract_text() or ""
        cells.append(
            Cell(
                row=tops.index(round(top, 1)),
                col=xs.index(round(x0, 1)),
                rowspan=sum(1 for t in tops if top - 0.5 <= t < bottom - 0.5),
                colspan=sum(1 for x in xs if x0 - 0.5 <= x < x1 - 0.5),
                text=normalize(text),
            )
        )
    return sorted(cells, key=lambda c: (c.row, c.col))


def _add_table(doc: ParsedDoc, cells: list[Cell]) -> None:
    if _is_real_table(cells):
        doc.tables.append(Table(cells=cells))
    doc.units.extend(c.text for c in cells if c.text)


def _add_line(doc: ParsedDoc, line: str) -> None:
    text = normalize(line)
    if text and not _PAGE_NUMBER.match(text):
        doc.units.append(text)


# ---------- 채점 ----------


def score_tables(truth: ParsedDoc, parsed: ParsedDoc) -> dict[str, Any]:
    """정답 표마다 파서 표 조각을 짝짓고 칸·행·병합을 센다."""
    pieces_by_truth, absorbed, unmatched = _match_tables(truth.tables, parsed.tables)
    counts: Counter[str] = Counter(
        truth_tables=len(truth.tables),
        truth_nested=sum(t.nested for t in truth.tables),
        parser_tables=len(parsed.tables),
        parser_tables_unmatched=unmatched,
    )
    misses: list[dict[str, Any]] = []
    for index, table in enumerate(truth.tables):
        pieces = [parsed.tables[j] for j in pieces_by_truth[index]]
        counts["truth_tables_found"] += bool(pieces)
        counts["truth_nested_found"] += bool(pieces) and table.nested
        counts["truth_tables_split"] += len(pieces) > 1
        counts["truth_tables_absorbed"] += index in absorbed
        parser_rows = [row for piece in pieces for row in piece.list_rows()]
        pool = Counter(c.text for piece in pieces for c in piece.cells if c.text)
        spans: dict[str, set[tuple[int, int]]] = {}
        for piece in pieces:
            for c in piece.cells:
                spans.setdefault(c.text, set()).add((c.rowspan, c.colspan))
        used: set[int] = set()
        for row_index, row in enumerate(table.list_rows()):
            own = [c for c in row if c.row == row_index and c.text]
            if not own:
                continue
            wanted = [c.text for c in row if c.text]
            best = _find_best_row(wanted, parser_rows, used)
            best_texts = [c.text for c in parser_rows[best] if c.text] if best is not None else []
            if best is not None:
                used.add(best)
            counts["rows"] += 1
            counts["rows_exact"] += best_texts == wanted
            for cell in own:
                counts["cells"] += 1
                in_row = cell.text in best_texts
                in_table = pool[cell.text] > 0
                counts["cells_in_row"] += in_row
                counts["cells_in_table"] += in_table
                if in_table:
                    pool[cell.text] -= 1
                if cell.rowspan > 1 or cell.colspan > 1:
                    counts["merged"] += 1
                    counts["merged_text"] += in_table
                    counts["merged_span"] += (cell.rowspan, cell.colspan) in spans.get(
                        cell.text, ()
                    )
                if not in_row and len(misses) < 300:
                    misses.append(
                        {
                            "table": index + 1,
                            "row": row_index + 1,
                            "col": cell.col + 1,
                            "text": cell.text[:60],
                            "kind": "다른 행" if in_table else "없음",
                        }
                    )
    return {"counts": dict(counts), "misses": misses}


def _match_tables(truth: list[Table], parsed: list[Table]) -> tuple[list[list[int]], set[int], int]:
    """(정답 표마다 파서 표 번호들, 더 큰 파서 표에 섞여 나온 정답 표, 짝 없는 파서 표 수).

    파서 표는 칸 글자가 가장 많이 겹치는 정답 표의 조각이다(쪽에서 끊긴 표는 조각이 여럿).
    조각이 없는 정답 표는 제 칸의 절반 이상을 가진 파서 표를 함께 쓴다(표 둘이 하나로 나온 경우).
    """
    truth_bags = [Counter(c.text for c in t.cells if c.text) for t in truth]
    sizes = [sum(bag.values()) for bag in truth_bags]
    parser_bags = [Counter(c.text for c in t.cells if c.text) for t in parsed]
    pieces: list[list[int]] = [[] for _ in truth]
    filled = [0] * len(truth)
    used: set[int] = set()
    for j, bag in enumerate(parser_bags):
        overlaps = [sum((bag & truth_bag).values()) for truth_bag in truth_bags]
        best = max(overlaps, default=0)
        if not best or best / sum(bag.values()) < MIN_TABLE_OVERLAP:
            continue
        candidates = [i for i, overlap in enumerate(overlaps) if overlap == best]
        # 같은 표가 여러 번 나오는 글(서식 반복)은 아직 덜 찬 정답 표에 준다
        owner = next((i for i in candidates if filled[i] < sizes[i]), candidates[0])
        pieces[owner].append(j)
        filled[owner] += best
        used.add(j)
    absorbed: set[int] = set()
    for i, truth_bag in enumerate(truth_bags):
        if pieces[i] or not sizes[i]:
            continue
        overlaps = [sum((bag & truth_bag).values()) for bag in parser_bags]
        best = max(overlaps, default=0)
        if best / sizes[i] >= MIN_TABLE_OVERLAP:
            j = overlaps.index(best)
            pieces[i].append(j)
            absorbed.add(i)
            used.add(j)
    return pieces, absorbed, len(parsed) - len(used)


def _find_best_row(wanted: list[str], rows: list[list[Cell]], used: set[int]) -> int | None:
    best, best_score = None, 0
    bag = Counter(wanted)
    for index, row in enumerate(rows):
        if index in used:
            continue
        score = sum((bag & Counter(c.text for c in row if c.text)).values())
        if score > best_score:
            best, best_score = index, score
    return best


def score_text(truth: ParsedDoc, parsed: ParsedDoc) -> dict[str, Any]:
    """파서가 낸 줄·칸을 정답 글에서 찾아 덮고, 남은 글자끼리만 글자 단위로 맞춘다.

    글 순서는 보지 않는다(표·글상자가 놓이는 차례가 파서마다 다르다). 같은 글자를 두 번 덮지
    않으므로 쪽마다 되풀이되는 표 머리행 같은 글은 「덧붙은 글자」로 남는다.
    """
    target = truth.text
    covered = bytearray(len(target))
    leftover: list[str] = []
    hint = 0
    for unit in parsed.units:
        at = _find_uncovered(target, covered, unit, hint) if len(unit) >= MIN_UNIT_CHARS else -1
        if at < 0:
            leftover.append(unit)
            continue
        covered[at : at + len(unit)] = b"\x01" * len(unit)
        hint = at
    exact = sum(covered)
    rest = "".join(ch for ch, mark in zip(target, covered, strict=True) if not mark)
    missed, extra = _count_edits(rest, "".join(leftover))
    return {
        "chars": len(target),
        "chars_exact": exact,  # 파서의 줄·칸이 정답 글에 그대로 있어 덮인 글자
        "chars_missed": missed,  # 빠지거나 바뀐 정답 글자
        "chars_extra": extra,  # 정답에 없는데 파서가 낸 글자
    }


def _find_uncovered(target: str, covered: bytearray, unit: str, hint: int) -> int:
    """아직 덮이지 않은 unit 자리. 앞서 찾은 곳(hint) 뒤를 먼저 보고 없으면 처음부터 본다."""
    for start, end in ((hint, len(target)), (0, hint + len(unit))):
        at = target.find(unit, start, end)
        while at >= 0:
            if not any(covered[at : at + len(unit)]):
                return at
            at = target.find(unit, at + 1, end)
    return -1


def _count_edits(truth: str, parsed: str) -> tuple[int, int]:
    """(빠지거나 바뀐 정답 글자 수, 덧붙은 글자 수). difflib 맞춤이라 편집 거리의 어림이다."""
    if not truth or not parsed:
        return len(truth), len(parsed)
    matcher = SequenceMatcher(None, truth, parsed, autojunk=len(truth) * len(parsed) > 4_000_000)
    same = sum(block.size for block in matcher.get_matching_blocks())
    return len(truth) - same, len(parsed) - same


def score_target(target: dict[str, Any]) -> dict[str, Any]:
    truth = read_hwpx(Path(target["hwpx"]).read_bytes())
    meta = json.loads(Path(target["upstage_meta"]).read_text(encoding="utf-8"))
    parsed = {
        "upstage": read_upstage(
            json.loads(Path(target["upstage"]).read_text(encoding="utf-8")), meta
        ),
        "pdfplumber": read_pdfplumber(Path(target["pdf"]).read_bytes()),
    }
    result: dict[str, Any] = {
        "notice_version_id": target["notice_version_id"],
        "title": target.get("title"),
        "pages": parsed["pdfplumber"].pages,
        "truth": {
            "tables": len(truth.tables),
            "cells": sum(1 for t in truth.tables for c in t.cells if c.text),
            "chars": len(truth.text),
        },
        "parsers": {},
    }
    for key, doc in parsed.items():
        text = score_text(truth, doc)
        result["parsers"][key] = {
            "tables": score_tables(truth, doc),
            "text": text,
            "seconds": doc.seconds,
            "usd": round((doc.pages or 0) * USD_PER_UPSTAGE_PAGE, 2) if key == "upstage" else 0.0,
        }
    # 두 파서 가운데 나은 쪽이 정답 글자를 얼마나 살렸는지로 HWPX와 PDF가 같은 글인지 본다
    result["same_text"] = round(
        max(
            1 - p["text"]["chars_missed"] / max(p["text"]["chars"], 1)
            for p in result["parsers"].values()
        ),
        3,
    )
    return result


def run_parser_compare(targets: list[dict[str, Any]]) -> dict[str, Any]:
    notices = [score_target(target) for target in targets]
    kept = [n for n in notices if n["same_text"] >= SAME_TEXT_MIN]
    total: dict[str, Any] = {"notices": len(kept), "pages": sum(n["pages"] for n in kept)}
    for key in PARSERS:
        counts: Counter[str] = Counter()
        seconds = usd = 0.0
        for notice in kept:
            parser = notice["parsers"][key]
            counts.update(parser["tables"]["counts"])
            counts.update(parser["text"])
            seconds += parser["seconds"] or 0
            usd += parser["usd"]
        total[key] = {**counts, "seconds": round(seconds, 2), "usd": round(usd, 2)}
    return {
        "notices": notices,
        "excluded": [n["notice_version_id"] for n in notices if n not in kept],
        "total": total,
    }


# ---------- 표 내기 ----------


def _rate(part: int, whole: int) -> str:
    return f"{part}/{whole} ({part / whole:.1%})" if whole else "—"


def _percent(part: int, whole: int) -> str:
    return f"{part / whole:.1%}" if whole else "—"


def build_markdown(report: dict[str, Any]) -> str:
    total = report["total"]
    pages = total["pages"]
    lines = [
        f"## 합계 — 공고 {total['notices']}건, {pages}쪽",
        "",
        "| 지표 | " + " | ".join(PARSERS.values()) + " |",
        "| --- | " + " | ".join("---" for _ in PARSERS) + " |",
    ]
    rows = [
        ("표 개수(정답 → 파서)", lambda t: f"{t['truth_tables']} → {t['parser_tables']}"),
        ("찾은 정답 표", lambda t: _rate(t["truth_tables_found"], t["truth_tables"])),
        ("그중 칸 안의 표", lambda t: _rate(t["truth_nested_found"], t["truth_nested"])),
        ("여러 조각으로 나온 정답 표", lambda t: str(t["truth_tables_split"])),
        ("다른 표에 섞여 나온 정답 표", lambda t: str(t["truth_tables_absorbed"])),
        ("정답에 없는 파서 표", lambda t: str(t["parser_tables_unmatched"])),
        ("표 칸 일치(같은 행)", lambda t: _rate(t["cells_in_row"], t["cells"])),
        ("표 칸 글자 있음(행 무관)", lambda t: _rate(t["cells_in_table"], t["cells"])),
        ("행 전체 일치", lambda t: _rate(t["rows_exact"], t["rows"])),
        ("병합 칸: 글자 있음", lambda t: _rate(t["merged_text"], t["merged"])),
        ("병합 칸: 병합 크기까지", lambda t: _rate(t["merged_span"], t["merged"])),
        ("글자 오류율(빠짐·바뀜)", lambda t: _percent(t["chars_missed"], t["chars"])),
        ("덧붙은 글자 비율", lambda t: _percent(t["chars_extra"], t["chars"])),
        ("줄·칸째 그대로 맞은 글자", lambda t: _percent(t["chars_exact"], t["chars"])),
        ("비용(달러)", lambda t: f"{t['usd']:.2f} (쪽당 {t['usd'] / pages:.3f})" if pages else "—"),
        ("처리 시간(초)", lambda t: f"{t['seconds']:.1f} (쪽당 {t['seconds'] / pages:.2f})"),
    ]
    for label, render in rows:
        cells = [render(Counter(total[key])) for key in PARSERS]
        lines.append(f"| {label} | " + " | ".join(cells) + " |")
    lines += [
        "",
        "## 공고별",
        "",
        "| 공고 | 쪽 | 같은 글 | 정답 표·칸 | 파서 | 표 수 | 칸 일치 | 행 일치 | 병합 크기 "
        "| 글자 오류율 |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for notice in report["notices"]:
        for key, label in PARSERS.items():
            t = Counter(notice["parsers"][key]["tables"]["counts"])
            text = notice["parsers"][key]["text"]
            lines.append(
                f"| {notice['notice_version_id']} | {notice['pages']} | {notice['same_text']:.3f} "
                f"| {notice['truth']['tables']}·{notice['truth']['cells']} | {label} "
                f"| {t['parser_tables']} | {_rate(t['cells_in_row'], t['cells'])} "
                f"| {_rate(t['rows_exact'], t['rows'])} | {_rate(t['merged_span'], t['merged'])} "
                f"| {_percent(text['chars_missed'], text['chars'])} |"
            )
    if report["excluded"]:
        lines += ["", "합계에서 뺀 공고(PDF와 다른 글): " + ", ".join(report["excluded"])]
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="공고문 파싱 비교(519)")
    parser.add_argument("--manifest", type=Path, required=True, help="대상 목록 JSON")
    parser.add_argument("--out", type=Path, help="결과를 쓸 파일(없으면 화면)")
    parser.add_argument("--json", action="store_true", help="표 대신 JSON")
    args = parser.parse_args(argv)
    targets = json.loads(args.manifest.read_text(encoding="utf-8"))["targets"]
    report = run_parser_compare(targets)
    text = json.dumps(report, ensure_ascii=False, indent=1) if args.json else build_markdown(report)
    if args.out:
        args.out.write_text(text, encoding="utf-8", newline="\n")
    else:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")
        print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

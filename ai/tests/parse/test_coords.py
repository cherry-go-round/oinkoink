"""표 행·항목 좌표(269). SH 장기전세 공고 12쪽 임대표·39쪽 서류표(PoC 150: 25/25행, 19/19행).

응답: fixtures/upstage_responses/sh-309337-p12-words.json·p39-words.json
(쪽 하나만 보낸 응답이라 page = 1).
괘선: 원본 PDF 그 쪽에서 미리 읽은 값(sh-309337-rulings.json). 공고 PDF는 저장소에 넣지 않는다.
"""

import json
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.parse import coords
from oinkoink_ai.parse.blocks import Block, Word, build_blocks
from oinkoink_ai.parse.coords import build_row_boxes, build_words_bbox
from oinkoink_ai.parse.document import build_clauses
from oinkoink_ai.parse.items import build_item_bbox, split_items
from oinkoink_ai.parse.tables import group_tables
from oinkoink_ai.schema.codes import LocatorKind, RowCoordSource

FIXTURES = Path(__file__).parents[1] / "fixtures" / "upstage_responses"
RULINGS = json.loads((FIXTURES / "sh-309337-rulings.json").read_text("utf-8"))


def _response(tag: str) -> dict[str, Any]:
    return json.loads((FIXTURES / f"sh-309337-{tag}-words.json").read_text("utf-8"))


def _rulings(tag: str) -> dict[int, list[float]]:
    return {t["element_id"]: t["rulings"] for t in RULINGS[tag]["tables"]}


def _table_rows(tag: str, response: dict[str, Any] | None = None) -> list[Any]:
    """(표 블록, 행 상자, 본문 행 위치) 목록. 괘선은 녹화 값."""
    rulings = _rulings(tag)
    out = []
    for group in group_tables(build_blocks(response or _response(tag))):
        for part in group.parts:
            block = part.block
            assert block.bbox is not None
            boxes = build_row_boxes(
                block.words, part.rows, block.bbox, rulings[block.upstage_id or 0]
            )
            body = [k for k, row in enumerate(part.rows) if not row.is_head]
            if not any(r.is_head for r in part.rows):
                body = body[1:]  # 머리행 표시가 없으면 첫 행을 머리행으로 본다(행 조항 규칙과 같다)
            out.append((block, boxes, body))
    return out


@pytest.mark.parametrize(
    ("tag", "tables", "rows", "edges"), [("p12", 1, 25, 24), ("p39", 3, 19, 16)]
)
def test_every_body_row_gets_a_box_on_rulings(tag: str, tables: int, rows: int, edges: int) -> None:
    found = _table_rows(tag)
    assert len(found) == tables
    assert sum(len(body) for _, _, body in found) == rows
    on_ruling = 0
    for block, boxes, body in found:
        lines = _rulings(tag)[block.upstage_id]
        for k in body:
            box = boxes[k]
            assert box is not None, f"{tag} 표 {block.upstage_id} 행 {k}"
            assert box[0] == block.bbox[0] and box[2] == block.bbox[2]  # 가로는 표 너비
            assert block.bbox[1] <= box[1] < box[3] <= block.bbox[3]
        for upper, lower in zip(body, body[1:], strict=False):
            assert boxes[upper][3] == boxes[lower][1]  # 이웃 행은 경계를 나눠 갖는다
            on_ruling += boxes[upper][3] in lines
    assert on_ruling == edges  # 행 사이 경계가 모두 PDF 괘선 위(150과 같다)


def test_rows_with_too_few_words_fall_back() -> None:
    """서류표(39쪽 세 번째 표)의 단어를 앞 절반만 남기면 뒤 행은 상자를 못 낸다(150 확인 2)."""
    response = _response("p39")
    table = [e for e in response["elements"] if e["category"] == "table"][-1]
    table["words"] = table["words"][: len(table["words"]) // 2]
    block, boxes, body = _table_rows("p39", response)[-1]
    got = [boxes[k] is not None for k in body]
    assert got[0] and not got[-1]
    assert got == sorted(got, reverse=True)  # 앞 행은 상자, 뒤 행은 None


def test_without_rulings_rows_split_at_gap_middle() -> None:
    blocks = build_blocks(_response("p12"))
    part = group_tables(blocks)[0].parts[0]
    assert part.block.bbox is not None
    boxes = build_row_boxes(part.block.words, part.rows, part.block.bbox, None)
    body = [b for b in boxes[1:] if b]
    assert len(body) >= 20
    for upper, lower in zip(body, body[1:], strict=False):
        assert upper[3] == lower[1]
    assert all(b[1] < b[3] for b in body)


def test_build_clauses_marks_word_boxes(monkeypatch: pytest.MonkeyPatch) -> None:
    """pdf를 주면 그 쪽 괘선으로 행 경계를 맞추고 `WORDS`를 남긴다."""
    rulings = _rulings("p39")
    tables = {
        tuple(b.bbox or []): rulings[b.upstage_id or 0]
        for b in build_blocks(_response("p39"))
        if b.category == "table"
    }
    monkeypatch.setattr(
        coords.PdfRulings, "for_table", lambda self, page, bbox: tables[tuple(bbox)]
    )
    clauses, _ = build_clauses(_response("p39"), "DOC-sh", "c8036b71c670131f", pdf=b"%PDF")
    rows = [c for c in clauses if c.locator_kind == LocatorKind.PDF_TABLE_ROW]
    assert len(rows) == 19
    assert {c.row_coord_source for c in rows} == {RowCoordSource.WORDS}
    parents = {r.parent_clause_id for r in rows}
    table_boxes = {c.clause_id: c.bbox for c in clauses if c.clause_id in parents}
    assert all(c.bbox != table_boxes[c.parent_clause_id] for c in rows)


def test_build_clauses_without_words_keeps_table_box() -> None:
    response = _response("p12")
    for element in response["elements"]:
        element.pop("words", None)
    clauses, _ = build_clauses(response, "DOC-sh", "c8036b71c670131f", pdf=b"not a pdf")
    rows = [c for c in clauses if c.locator_kind == LocatorKind.PDF_TABLE_ROW]
    assert len(rows) == 25
    assert {c.row_coord_source for c in rows} == {RowCoordSource.TABLE}


def test_unreadable_pdf_skips_only_rulings(caplog: pytest.LogCaptureFixture) -> None:
    clauses, _ = build_clauses(_response("p12"), "DOC-sh", "c8036b71c670131f", pdf=b"not a pdf")
    rows = [c for c in clauses if c.locator_kind == LocatorKind.PDF_TABLE_ROW]
    assert len(rows) == 25
    assert {c.row_coord_source for c in rows} == {RowCoordSource.WORDS}
    assert "rulings skip pdf" in caplog.text


def _word(text: str, x0: float, y0: float, x1: float, y1: float) -> Word:
    return Word(text=text, bbox=[x0, y0, x1, y1])


def _list_block(seq: int, text: str, words: list[Word]) -> Block:
    return Block(
        seq=seq,
        upstage_id=seq,
        category="list",
        page_index=0,
        bbox=[0.1, 0.1, 0.9, 0.5],
        text=text,
        html="",
        words=words,
    )


def test_item_box_wraps_only_its_lines() -> None:
    words = [
        _word("①", 0.10, 0.10, 0.12, 0.12),
        _word("무주택", 0.13, 0.10, 0.20, 0.12),
        _word("세대구성원", 0.21, 0.10, 0.30, 0.12),
        _word("②", 0.10, 0.20, 0.12, 0.22),
        _word("소득", 0.13, 0.20, 0.18, 0.22),
        _word("기준", 0.19, 0.20, 0.24, 0.22),
        _word("이하", 0.13, 0.23, 0.17, 0.25),
    ]
    block = _list_block(1, "① 무주택 세대구성원\n② 소득 기준\n이하", words)
    first, second = split_items([block])
    assert build_item_bbox(first) == [0.10, 0.10, 0.30, 0.12]
    assert build_item_bbox(second) == [0.10, 0.20, 0.24, 0.25]


def test_item_box_joins_note_in_next_block() -> None:
    first = _list_block(1, "① 무주택", [_word("①무주택", 0.10, 0.10, 0.20, 0.12)])
    note = _list_block(
        2,
        "※ 세대원 포함",
        [
            _word("※", 0.10, 0.14, 0.11, 0.16),
            _word("세대원", 0.12, 0.14, 0.18, 0.16),
            _word("포함", 0.19, 0.14, 0.40, 0.16),
        ],
    )
    (item,) = split_items([first, note])
    assert build_item_bbox(item) == [0.10, 0.10, 0.40, 0.16]


def test_item_box_falls_back_to_element_box() -> None:
    block = _list_block(1, "① 무주택 세대구성원", [_word("전혀", 0.1, 0.1, 0.2, 0.2)])
    (item,) = split_items([block])
    assert build_item_bbox(item) == block.bbox
    no_words = _list_block(2, "① 무주택", [])
    (item,) = split_items([no_words])
    assert build_item_bbox(item) == no_words.bbox


def test_words_bbox_needs_half_of_the_text() -> None:
    words = [_word("가나다", 0.1, 0.1, 0.2, 0.2)]
    assert build_words_bbox([(words, "가나다"), (words, "라마바사아자")]) is None
    assert build_words_bbox([(words, "가나다"), (words, "라")]) == [0.1, 0.1, 0.2, 0.2]


def test_words_with_bad_shape_are_dropped() -> None:
    response = {
        "elements": [
            {
                "id": 0,
                "page": 1,
                "category": "paragraph",
                "content": {"text": "가"},
                "words": [
                    {"text": "가", "coordinates": [{"x": 0, "y": 0}, {"x": 1, "y": 1}]},
                    {"text": "나", "coordinates": [{"y": 0}]},
                    {"coordinates": [{"x": 0, "y": 0}]},
                    "다",
                ],
            }
        ]
    }
    (block,) = build_blocks(response)
    assert block.words == [Word(text="가", bbox=[0.0, 0.0, 1.0, 1.0])]

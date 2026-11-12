"""파싱 비교(519)를 작은 가짜 HWPX·표 html로 검사한다."""

import zipfile
from io import BytesIO

from oinkoink_ai.evaluation.parser_compare import (
    Cell,
    ParsedDoc,
    Table,
    build_markdown,
    read_hwpx,
    read_upstage,
    score_tables,
    score_text,
)

_NS = 'xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"'


def _p(text: str, inner: str = "") -> str:
    return f"<hp:p><hp:run><hp:t>{text}</hp:t>{inner}</hp:run></hp:p>"


def _tc(row: int, col: int, text: str, rowspan: int = 1, colspan: int = 1, inner: str = "") -> str:
    return (
        f"<hp:tc><hp:subList>{_p(text, inner)}</hp:subList>"
        f'<hp:cellAddr colAddr="{col}" rowAddr="{row}"/>'
        f'<hp:cellSpan colSpan="{colspan}" rowSpan="{rowspan}"/></hp:tc>'
    )


def _tbl(*cells: str) -> str:
    return f"<hp:tbl><hp:tr>{''.join(cells)}</hp:tr></hp:tbl>"


def _hwpx(body: str) -> bytes:
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("Contents/section0.xml", f"<hs:sec {_NS} xmlns:hs='s'>{body}</hs:sec>")
    return buffer.getvalue()


def _truth() -> ParsedDoc:
    inner = _tbl(_tc(0, 0, "가"), _tc(0, 1, "나"), _tc(0, 2, "다"))
    table = _tbl(
        _tc(0, 0, "구 분", rowspan=2),
        _tc(0, 1, "소득 기준", colspan=2),
        _tc(1, 1, "1인"),
        _tc(1, 2, "2인"),
        _tc(2, 0, "금액"),
        _tc(2, 1, "3,134,668"),
        _tc(2, 2, "안쪽 표 앞", inner=inner),
    )
    box = _tbl(_tc(0, 0, "글상자 안의 글"))
    header = (
        "<hp:ctrl><hp:header><hp:subList>" + _p("머리말") + "</hp:subList></hp:header></hp:ctrl>"
    )
    return read_hwpx(
        _hwpx(_p("첫 문단 입니다", header) + _p("", box) + _p("", table) + _p("끝 문단"))
    )


def test_read_hwpx_reads_cells_spans_and_nested_tables() -> None:
    doc = _truth()

    assert len(doc.tables) == 2  # 1칸 글상자는 표가 아니다
    outer, inner = doc.tables
    assert (outer.nested, inner.nested) == (False, True)
    assert [(c.row, c.col, c.rowspan, c.colspan, c.text) for c in outer.cells[:2]] == [
        (0, 0, 2, 1, "구분"),
        (0, 1, 1, 2, "소득기준"),
    ]
    assert outer.cells[-1].text == "안쪽표앞"  # 안쪽 표의 글자는 바깥 칸에 넣지 않는다
    assert [c.text for c in inner.cells] == ["가", "나", "다"]
    assert doc.units[:2] == ["첫문단입니다", "글상자안의글"]
    assert "머리말" not in doc.text and doc.units[-1] == "끝문단"


def test_read_upstage_restores_spans_and_skips_footer() -> None:
    html = (
        "<table><tr><td rowspan='2'>구분</td><td colspan='2'>소득 기준</td></tr>"
        "<tr><td>1인</td><td>2인</td></tr><tr><td>금액</td><td>3,134,668</td><td>-</td></tr></table>"
    )
    response = {
        "elements": [
            {"category": "paragraph", "content": {"text": "첫 문단\n입니다"}},
            {"category": "table", "content": {"html": html}},
            {"category": "footer", "content": {"text": "- 3 -"}},
            {"category": "paragraph", "content": {"text": "- 3 -"}},
        ]
    }

    doc = read_upstage(response, {"elapsed_seconds": 1.5, "usage_pages": 2})

    assert (doc.seconds, doc.pages) == (1.5, 2)
    assert [(c.rowspan, c.colspan, c.text) for c in doc.tables[0].cells[:2]] == [
        (2, 1, "구분"),
        (1, 2, "소득기준"),
    ]
    assert doc.units[:2] == ["첫문단", "입니다"] and "-3-" not in doc.units


def test_score_tables_counts_cells_rows_and_merges() -> None:
    truth = _truth()
    parsed = ParsedDoc(
        tables=[
            # 쪽에서 끊긴 두 조각. 병합은 하나만 맞고, 금액은 한 글자 틀렸다. 안쪽 표는 칸에 펴졌다
            Table(
                cells=[
                    Cell(0, 0, 2, 1, "구분"),
                    Cell(0, 1, 1, 1, "소득기준"),
                    Cell(1, 1, 1, 1, "1인"),
                ]
            )
        ]
    )
    parsed.tables[0].cells.append(Cell(1, 2, 1, 1, "2인"))
    parsed.tables.append(
        Table(
            cells=[
                Cell(0, 0, 1, 1, "금액"),
                Cell(0, 1, 1, 1, "3,134,663"),
                Cell(0, 2, 1, 1, "안쪽표앞"),
            ]
        )
    )

    result = score_tables(truth, parsed)

    c = result["counts"]
    assert (c["truth_tables"], c["truth_nested"], c["parser_tables"]) == (2, 1, 2)
    assert (c["truth_tables_found"], c.get("truth_nested_found", 0)) == (1, 0)
    assert (c["truth_tables_split"], c["parser_tables_unmatched"]) == (1, 0)
    assert (c["cells"], c["cells_in_row"], c["cells_in_table"]) == (10, 6, 6)
    assert (c["rows"], c["rows_exact"]) == (4, 2)
    assert (c["merged"], c["merged_text"], c["merged_span"]) == (2, 2, 1)
    assert [m["text"] for m in result["misses"]] == ["3,134,668", "가", "나", "다"]


def test_score_text_ignores_order_and_counts_repeats_as_extra() -> None:
    truth = ParsedDoc(units=["가나다라마", "바사아자차", "12"])
    parsed = ParsedDoc(units=["바사아자차", "가나다", "라마", "바사아자차", "13"])

    result = score_text(truth, parsed)

    # 「12」→「13」 한 글자가 바뀌었고, 되풀이된 줄 5자와 틀린 1자가 덧붙었다
    assert result == {"chars": 12, "chars_exact": 10, "chars_missed": 1, "chars_extra": 6}


def test_build_markdown_shows_totals() -> None:
    truth = _truth()
    counts = score_tables(truth, truth)["counts"]
    text = score_text(truth, truth)
    parser = {"tables": {"counts": counts, "misses": []}, "text": text, "seconds": 2.0, "usd": 0.02}
    notice = {
        "notice_version_id": "NV-T-1",
        "pages": 2,
        "same_text": 1.0,
        "truth": {"tables": 2, "cells": 10},
        "parsers": {"upstage": parser, "pdfplumber": {**parser, "usd": 0.0}},
    }
    total = {
        "notices": 1,
        "pages": 2,
        "upstage": {**counts, **text, "seconds": 2.0, "usd": 0.02},
        "pdfplumber": {**counts, **text, "seconds": 2.0, "usd": 0.0},
    }

    markdown = build_markdown({"notices": [notice], "excluded": [], "total": total})

    assert "| 표 칸 일치(같은 행) | 10/10 (100.0%) | 10/10 (100.0%) |" in markdown
    assert "| 병합 칸: 병합 크기까지 | 2/2 (100.0%) | 2/2 (100.0%) |" in markdown
    assert "| 글자 오류율(빠짐·바뀜) | 0.0% | 0.0% |" in markdown
    assert "| 비용(달러) | 0.02 (쪽당 0.010) | 0.00 (쪽당 0.000) |" in markdown

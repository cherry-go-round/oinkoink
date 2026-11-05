"""후처리 단계별 시험(P2). 작은 가짜 Upstage 응답으로 본다."""

from oinkoink_ai.parse.blocks import Block, build_bbox, build_blocks, fill_printed_pages
from oinkoink_ai.parse.clause_kind import classify_clause_kind
from oinkoink_ai.parse.items import build_item_bbox, split_items
from oinkoink_ai.parse.sections import fill_section_paths, find_heading_level
from oinkoink_ai.parse.tables import build_grid, build_table_rows, group_tables
from oinkoink_ai.parse.text_hash import build_text_hash
from oinkoink_ai.schema.codes import ClauseKind


def _element(n: int, page: int, category: str, text: str, box=(0.1, 0.1, 0.9, 0.2), html=""):
    x0, y0, x1, y1 = box
    return {
        "id": n,
        "page": page,
        "category": category,
        "content": {"text": text, "html": html, "markdown": ""},
        "coordinates": [
            {"x": x0, "y": y0},
            {"x": x1, "y": y0},
            {"x": x1, "y": y1},
            {"x": x0, "y": y1},
        ],
    }


def _blocks(*elements) -> list[Block]:
    blocks = build_blocks({"elements": list(elements)})
    fill_printed_pages(blocks)
    fill_section_paths(blocks)
    return blocks


# ---- text_hash ----


def test_text_hash_ignores_space_and_page_tail_only() -> None:
    assert build_text_hash("공급 호수\n 23호 - 12 -") == build_text_hash("공급호수 23호")
    # 끝에 띄어 쓴 숫자는 값이라 지우지 않는다(151)
    assert build_text_hash("일반: 77") != build_text_hash("일반: 78")
    assert len(build_text_hash("x")) == 16


# ---- 블록·좌표·인쇄 쪽 ----


def test_blocks_use_zero_based_page_and_rect() -> None:
    blocks = build_blocks({"elements": [_element(0, 1, "paragraph", "가", (0.2, 0.3, 0.6, 0.4))]})

    assert blocks[0].page_index == 0
    assert blocks[0].bbox == [0.2, 0.3, 0.6, 0.4]
    assert build_bbox([{"x": -0.01, "y": 0.5}, {"x": 1.02, "y": 0.6}]) == [0.0, 0.5, 1.0, 0.6]
    assert build_bbox(None) is None


def test_printed_page_from_footer_and_header() -> None:
    blocks = _blocks(
        _element(0, 1, "paragraph", "본문"),
        _element(1, 1, "footer", "- 7 -", (0.45, 0.95, 0.55, 0.97)),
        _element(2, 2, "header", "8 Ⅰ. 공급개요", (0.05, 0.02, 0.4, 0.04)),
        _element(3, 2, "paragraph", "본문"),
        _element(4, 3, "paragraph", "쪽 번호 없는 양식"),
    )

    assert [b.printed_page for b in blocks] == ["7", "7", "8", "8", None]


def test_printed_page_two_up_uses_half() -> None:
    blocks = _blocks(
        _element(0, 1, "footer", "22", (0.2, 0.95, 0.25, 0.97)),
        _element(1, 1, "footer", "23", (0.75, 0.95, 0.8, 0.97)),
        _element(2, 1, "paragraph", "왼쪽", (0.1, 0.3, 0.4, 0.4)),
        _element(3, 1, "paragraph", "오른쪽", (0.6, 0.3, 0.9, 0.4)),
    )

    assert [b.printed_page for b in blocks[2:]] == ["22", "23"]


# ---- 제목 경로 ----


def test_section_path_from_heading_marks() -> None:
    blocks = _blocks(
        _element(0, 1, "heading1", "4-2 대학생 계층"),
        _element(1, 1, "paragraph", "○ 일반공급"),
        _element(2, 1, "heading1", "▷ 일반공급 순위"),
        _element(3, 1, "list", "① 본인"),
        _element(4, 1, "paragraph", "○ 우선공급"),
        _element(5, 1, "list", "② 부모"),
        _element(6, 1, "heading1", "4-3 청년 계층"),
        _element(7, 1, "footer", "- 1 -"),
    )

    assert blocks[3].section_path == ["4-2 대학생 계층", "○ 일반공급", "▷ 일반공급 순위"]
    assert blocks[5].section_path == ["4-2 대학생 계층", "○ 우선공급"]
    assert blocks[6].section_path == ["4-3 청년 계층"]
    assert blocks[7].section_path == []
    assert [b.is_heading for b in blocks[:3]] == [True, True, True]


def test_heading_rules() -> None:
    blocks = _blocks(
        _element(0, 1, "paragraph", "• 목록 줄은 제목이 아니다"),
        _element(1, 1, "heading1", "• 순위"),
        _element(2, 1, "heading1", "* 계층별 동의서 제출 대상자"),
        _element(3, 1, "heading1", "임대 대상 및 금액"),
        _element(4, 1, "paragraph", "○ " + "아주 긴 문장" * 10),
    )

    assert [find_heading_level(b) for b in blocks] == [None, 6, None, 1, None]


def test_numbered_chapters_follow_number_order() -> None:
    """408: 종류가 paragraph여도 다음 번호면 장이고, 번호 붙은 본문은 장이 아니다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "2. 임대대상"),
        _element(1, 1, "paragraph", "3. 신청자격 및 입주자 선정방법"),  # 763
        _element(2, 1, "paragraph", "1. 번호 붙은 본문"),
        _element(3, 1, "list", "4. 목록 줄"),
        _element(4, 1, "paragraph", "5. 다음 번호가 아닌 본문"),
        _element(5, 1, "heading1", "2. 위 순위 내에서 경쟁이 있을 경우"),  # 786
        _element(6, 1, "paragraph", "본문"),
        _element(7, 1, "heading1", "5. 입주자 선정"),
    )

    assert blocks[1].section_path == ["3. 신청자격 및 입주자 선정방법"]
    assert blocks[2].section_path == ["3. 신청자격 및 입주자 선정방법"]
    assert not blocks[2].is_heading and not blocks[3].is_heading and not blocks[4].is_heading
    assert blocks[6].section_path == [
        "3. 신청자격 및 입주자 선정방법",
        "2. 위 순위 내에서 경쟁이 있을 경우",
    ]
    assert blocks[7].section_path == ["5. 입주자 선정"]


def test_long_chapter_measures_title_without_parentheses() -> None:
    """408 793: 뒤 괄호가 긴 번호 장도 장이고, 괄호를 빼도 긴 번호 줄은 장이 아니다."""
    chapter = "8. 신청서류 제출안내 ( 입주자모집공고일 2026.05.28 이후 발급한 서류에 한함 )"
    body = (
        "9. 신청자는 공고일 현재 무주택세대구성원이어야 하며 "
        "소득과 자산 기준을 모두 충족하여야 합니다"
    )
    blocks = _blocks(
        _element(0, 1, "heading1", "7. 입주자 선정방법"),
        _element(1, 1, "paragraph", chapter),
        _element(2, 1, "paragraph", "본문"),
        _element(3, 1, "paragraph", body),
    )

    assert blocks[1].is_heading
    assert blocks[2].section_path == [chapter]
    assert not blocks[3].is_heading
    assert blocks[3].section_path == [chapter]


def test_plain_heading_keeps_chapter_and_items_nest() -> None:
    """408 793·308340: 기호 없는 큰 제목이 장을 덮지 않고 ①·(1)은 그 아래에 쌓인다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "5. 기본 입주자격"),
        _element(1, 1, "heading1", "우선공급"),
        _element(2, 1, "heading1", "① 철거민 등"),
        _element(3, 1, "heading1", "(1) 다음의 어느 하나"),
        _element(4, 1, "heading1", "② 국가유공자 등"),
        _element(5, 1, "heading1", "■ 세부 신청자격"),
        _element(6, 1, "paragraph", "가. 목록 줄은 제목이 아니다"),
        _element(7, 1, "heading1", "일반공급"),
    )

    assert blocks[3].section_path == [
        "5. 기본 입주자격",
        "우선공급",
        "① 철거민 등",
        "(1) 다음의 어느 하나",
    ]
    assert blocks[5].section_path == [
        "5. 기본 입주자격",
        "우선공급",
        "② 국가유공자 등",
        "■ 세부 신청자격",
    ]
    assert not blocks[6].is_heading
    assert blocks[7].section_path == ["5. 기본 입주자격", "일반공급"]


def test_plain_headings_without_chapter_stay_siblings() -> None:
    """번호 장이 없는 공고는 기호 없는 큰 제목끼리 서로 덮는다(이전과 같다)."""
    blocks = _blocks(
        _element(0, 1, "heading1", "임대 대상"),
        _element(1, 1, "heading1", "■ 세부"),
        _element(2, 1, "heading1", "신청 자격"),
    )

    assert blocks[1].section_path == ["임대 대상", "■ 세부"]
    assert blocks[2].section_path == ["신청 자격"]


# ---- 번호 항목 재분할 ----


def test_split_items_like_sh_page_23() -> None:
    blocks = _blocks(
        _element(0, 1, "heading1", "4-2 대학생 계층"),
        _element(
            1, 1, "list", "①-㉮ 대학에 재학 중인 사람\n①-㉯ 입학·복학 예정자", (0.1, 0.2, 0.9, 0.3)
        ),
        _element(
            2,
            1,
            "list",
            "* 모든 학기 휴학 중인 사람 제외\n② 대학 졸업 2년 이내\n"
            "③ 소득 기준 충족\n※ 단, 1인 가구는",
            (0.1, 0.3, 0.9, 0.4),
        ),
        _element(3, 1, "list", "이어지는 주석 글\n④ 자산 기준 충족", (0.1, 0.4, 0.9, 0.5)),
    )

    items = split_items(blocks)

    assert [i.marker for i in items] == ["①-㉮", "①-㉯", "②", "③", "④"]
    assert items[1].notes == ["* 모든 학기 휴학 중인 사람 제외"]
    assert items[3].notes == ["※ 단, 1인 가구는"]
    assert items[1].section_path == ["4-2 대학생 계층"]
    assert build_item_bbox(items[1]) == [0.1, 0.2, 0.9, 0.4]  # 두 요소에 걸침


def test_split_items_stops_at_table_and_page() -> None:
    blocks = _blocks(
        _element(0, 1, "list", "① 첫 항목"),
        _element(1, 1, "table", "표", html="<table><tr><td>a</td></tr></table>"),
        _element(2, 1, "list", "※ 표 뒤 주석은 붙이지 않는다"),
        _element(3, 2, "list", "② 다음 쪽"),
        _element(4, 3, "list", "※ 쪽이 바뀌면 붙이지 않는다"),
    )

    items = split_items(blocks)

    assert [(i.marker, i.notes) for i in items] == [("①", []), ("②", [])]


# ---- 표 ----


def test_grid_expands_rowspan_and_colspan() -> None:
    html = (
        "<table><thead><tr><th rowspan='2'>구분</th><th colspan='2'>소득</th></tr>"
        "<tr><th>1인</th><th>2인</th></tr></thead>"
        "<tbody><tr><td>기준</td><td>100</td><td>150</td></tr></tbody></table>"
    )

    grid = build_grid(html)

    assert [r.cells for r in grid] == [
        ["구분", "소득", "소득"],
        ["구분", "1인", "2인"],
        ["기준", "100", "150"],
    ]
    assert grid[1].owns == [False, True, True]
    assert [r.is_head for r in grid] == [True, True, False]


def test_tables_join_across_pages_and_make_rows() -> None:
    head = "<thead><tr><th>순위</th><th>자격</th></tr></thead>"
    blocks = _blocks(
        _element(0, 1, "heading1", "■ 입주순위"),
        _element(
            1,
            1,
            "table",
            "",
            html=f"<table>{head}<tbody><tr><td>1순위</td><td>수급자</td></tr></tbody></table>",
        ),
        _element(
            2,
            2,
            "table",
            "",
            html=f"<table>{head}<tbody><tr><td>2순위</td><td>부모 소득</td></tr></tbody></table>",
        ),
        _element(3, 2, "paragraph", "끝"),
        _element(
            4,
            3,
            "table",
            "",
            html="<table><tr><td>a</td></tr><tr><td>b</td></tr></table>",
        ),
    )

    groups = group_tables(blocks)
    rows = build_table_rows(groups)

    assert [len(g.parts) for g in groups] == [
        2,
        1,
    ]  # 3쪽 표는 앞 쪽 마지막 요소가 표가 아니라 안 이음
    assert groups[0].join_reasons == ["머리행 같음"]
    assert [(r.group.table_index, r.row_index, r.text) for r in rows] == [
        (1, 1, "순위: 1순위 | 자격: 수급자"),
        (1, 2, "순위: 2순위 | 자격: 부모 소득"),
        (2, 1, "a: b"),  # 머리행(thead)이 없는 표는 첫 행을 머리글로 보고 행 조항에서 뺀다
    ]


# ---- 조항 종류 ----


def test_clause_kind_from_section_words() -> None:
    assert classify_clause_kind(["2 입주자격 및 입주자 선정기준", "■ 소득·자산 기준"]) == (
        ClauseKind.CONDITION
    )
    assert classify_clause_kind(["5. 입주자 선정", "가. 일반공급(일반)"]) == ClauseKind.CONDITION
    assert classify_clause_kind(["7. 입주자 선정방법", "■ 우선공급"]) == ClauseKind.CONDITION
    assert classify_clause_kind(["6. 입주대상자 선정 방법"]) == ClauseKind.CONDITION
    assert classify_clause_kind(["1 공급개요", "■ 공급대상 주택"]) == ClauseKind.DATA
    assert classify_clause_kind(["5 계약 안내"]) == ClauseKind.GUIDE
    assert classify_clause_kind([]) == ClauseKind.GUIDE
    # 둘 다 있으면 조건 쪽(보수적)
    assert classify_clause_kind(["임대조건", "순위별 자격"]) == ClauseKind.CONDITION

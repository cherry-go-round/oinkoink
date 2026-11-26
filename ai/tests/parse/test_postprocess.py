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


def test_printed_page_from_bar_footer() -> None:
    """SH 장기전세 쪽 꼬리 "www.i-sh.co.kr | 5", "6 | 서울주택도시개발공사"(512 303557)."""
    blocks = _blocks(
        _element(0, 1, "paragraph", "본문"),
        _element(1, 1, "footer", "www.i-sh.co.kr | 5", (0.6, 0.95, 0.9, 0.97)),
        _element(2, 2, "footer", "6 | 서울주택도시개발공사", (0.1, 0.95, 0.4, 0.97)),
        _element(3, 2, "paragraph", "본문"),
    )

    assert [b.printed_page for b in blocks] == ["5", "5", "6", "6"]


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


def test_print_time_and_repeated_footer_are_not_titles() -> None:
    """863 LH 서울삼전: 쪽마다 찍힌 출력 시각이 몇 쪽만 paragraph로 와 번호 제목이 됐다."""
    footer = (0.45, 0.975, 0.55, 0.989)
    stamp = "2026-11-18 14:44:24"
    blocks = _blocks(
        _element(0, 1, "heading1", "3. 신청자격 및 입주자 선정방법"),
        _element(1, 1, "footer", stamp, box=footer),
        _element(2, 2, "paragraph", stamp, box=footer),
        _element(3, 3, "paragraph", "■ 불법전대자 입주자격 제한"),
        _element(
            4, 3, "footer", f"{stamp} 공사 승인없이 무단유출 시 법적책임이 있습니다.", box=footer
        ),
        _element(5, 4, "footer", stamp, box=footer),
    )

    assert blocks[2].is_heading is False
    assert blocks[3].section_path == [
        "3. 신청자격 및 입주자 선정방법",
        "■ 불법전대자 입주자격 제한",
    ]


def test_heading_rules_skip_time_and_page_number_lines() -> None:
    """시각·쪽 번호 꼴은 위치를 몰라도 제목이 아니다. 본문에 한 번 나온 제목은 그대로다."""
    for text in ("2026-11-18 14:44:24", "14:44:24", "- 12 -", "3 / 35"):
        assert find_heading_level(_blocks(_element(0, 1, "heading1", text))[0]) is None, text
    blocks = _blocks(
        _element(0, 1, "paragraph", "4-2 청년 계층"),
        _element(1, 2, "paragraph", "4-2 청년 계층", box=(0.1, 0.95, 0.9, 0.99)),
    )
    assert blocks[0].is_heading is True
    # 쪽마다 번호만 다른 서식 제목(LH 순천 「<제출서류 양식2-공통>」)은 되풀이 글이 아니다
    top = (0.1, 0.02, 0.9, 0.06)
    forms = _blocks(
        *(_element(n, n + 1, "heading1", f"<제출서류 양식{n + 1}-공통>", box=top) for n in range(4))
    )
    assert all(b.is_heading for b in forms)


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


def test_headless_continuation_joins_and_drops_repeated_head() -> None:
    """다음 쪽 표가 빈 thead면 열 수가 같을 때 잇는다(512 LH 897). 반복 머리행은 뺀다(LH 995)."""
    head = "<thead><tr><th>구분</th><th>소득</th></tr></thead>"
    blocks = _blocks(
        _element(
            0,
            1,
            "table",
            "",
            html=f"<table>{head}<tbody><tr><td>1인</td><td>90%</td></tr></tbody></table>",
        ),
        _element(
            1,
            2,
            "table",
            "",
            html="<table><thead></thead><tbody>"
            + "".join(f"<tr><td>{n}인</td><td>80%</td></tr>" for n in range(2, 7))
            + "</tbody></table>",
        ),
        _element(2, 2, "paragraph", "끝"),
        _element(3, 3, "paragraph", "다음 표"),
        _element(
            4,
            3,
            "table",
            "",
            html=f"<table>{head}<tbody><tr><td>1인</td><td>1,0</td></tr></tbody></table>",
        ),
        _element(
            5,
            4,
            "table",
            "",
            html="<table><tbody><tr><td>구분</td><td>소득</td></tr>"
            + "".join(f"<tr><td>{n}인</td><td>2,0</td></tr>" for n in range(2, 7))
            + "</tbody></table>",
        ),
    )

    groups = group_tables(blocks)
    rows = build_table_rows(groups)

    assert [len(g.parts) for g in groups] == [2, 2]
    assert groups[0].join_reasons == ["머리행 없음·열 수 같음"]
    assert [r.text for r in rows if r.group is groups[0]][:2] == [
        "구분: 1인 | 소득: 90%",
        "구분: 2인 | 소득: 80%",  # 이 행이 머리글이 되어 사라지면 안 된다
    ]
    assert len([r for r in rows if r.group is groups[1]]) == 6  # 반복 머리행은 행 조항이 아니다


def test_rank_table_without_head_keeps_first_row() -> None:
    """머리행 없는 순위 표(501 정선 B12): 첫 행 「1순위 | …」도 데이터 행이다."""
    blocks = _blocks(
        _element(
            0,
            1,
            "table",
            "",
            html="<table><tr><td>1순위</td><td>정선군 거주</td></tr>"
            "<tr><td>2순위</td><td>강원 거주</td></tr>"
            "<tr><td>3순위</td><td>그 밖</td></tr></table>",
        ),
    )

    rows = build_table_rows(group_tables(blocks))

    assert [r.text for r in rows] == ["1순위 | 정선군 거주", "2순위 | 강원 거주", "3순위 | 그 밖"]


def test_rank_table_with_spaced_ordinal_keeps_first_row() -> None:
    """657 GH 경기행복주택 단지별 1순위 표: 「1 순 위」처럼 띄어 써도 첫 행(다산역A2)이 데이터
    행이다. 첫 행을 머리글로 읽으면 다산역A2의 연접지역이 행 글에서 빠진다."""
    blocks = _blocks(
        _element(
            0,
            1,
            "table",
            "",
            html="<table><tr><td>1 순 위</td><td>다산역 A2</td><td>남양주시·구리시</td></tr>"
            "<tr><td>1 순 위</td><td>수원광교</td><td>수원시·의왕시</td></tr></table>",
        ),
    )

    rows = build_table_rows(group_tables(blocks))

    assert [r.text for r in rows] == [
        "1 순 위 | 다산역 A2 | 남양주시·구리시",
        "1 순 위 | 수원광교 | 수원시·의왕시",
    ]


def test_table_without_head_keeps_long_first_row() -> None:
    """667 GH 국민임대 p.4: 머리행 없는 표의 첫 행에 40자 이상 칸이 있으면 데이터 행이다.
    첫 행(39·49형 순위)을 머리행으로 건너뛰면 「39형/49형」이 59형 행의 머리글로 붙는다."""
    first = "- (1순위) 공고일 현재 안성시 거주자 - (2순위) 공고일 현재 평택시, 용인시 거주자"
    second = (
        "- (1순위) 주택청약종합저축에 가입하여 24회 이상 납입한 사람 - (2순위) 6회 이상 납입한 사람"
    )
    blocks = _blocks(
        _element(
            0,
            1,
            "table",
            "",
            html=f"<table><tr><td>39형/49형</td><td>{first}</td></tr>"
            f"<tr><td>59형</td><td>{second}</td></tr></table>",
        ),
    )

    rows = build_table_rows(group_tables(blocks))

    assert [r.text for r in rows] == [f"39형/49형 | {first}", f"59형 | {second}"]


def test_table_cell_drops_space_before_thousands_comma() -> None:
    """「1 ,282,119」(512 LH 992). 쉼표 뒤 공백 목록·칸이 합쳐진 숫자는 그대로 둔다."""
    grid = build_grid(
        "<table><tr><td>1 ,282,119</td><td>101,104, 105</td><td>7 35,568,889</td></tr></table>"
    )

    assert grid[0].cells == ["1,282,119", "101,104, 105", "7 35,568,889"]


def test_table_cell_joins_digits_spaced_one_by_one() -> None:
    """514 GH 800: 글자마다 띄운 숫자는 붙인다. 붙여도 「1,234」 꼴이 아니면 그대로 둔다."""
    grid = build_grid(
        "<table><tr><td>1 9 0,5 0 0</td><td>1 6 ,95 3</td><td>1 2 3</td><td>8 · 8 · 16</td>"
        "</tr></table>"
    )

    assert grid[0].cells == ["190,500", "16,953", "1 2 3", "8 · 8 · 16"]


def _one_table(html: str) -> list[Block]:
    return _blocks(_element(0, 1, "table", "", html=html))


def test_colspan_head_is_written_once_per_row() -> None:
    """514 LH 897: 머리글 윗부분(colspan)이 같은 이어진 칸은 「윗머리글 [아래: 값 | …]」로 쓴다."""
    blocks = _one_table(
        "<table><thead><tr><th rowspan='2'>가구원수</th><th colspan='3'>월평균 소득(원)</th>"
        "</tr><tr><th>50%</th><th>60%</th><th>70%</th></tr></thead>"
        "<tbody><tr><td>1인</td><td>100</td><td>200</td><td>300</td></tr></tbody></table>"
    )

    rows = build_table_rows(group_tables(blocks))

    assert [r.text for r in rows] == [
        "가구원수: 1인 | 월평균 소득(원) [50%: 100 | 60%: 200 | 70%: 300]"
    ]
    assert rows[0].cells == ["1인", "100", "200", "300"]  # text_hash는 칸 글자로 만든다


def test_colspan_value_is_written_once() -> None:
    """514: 가로 병합으로 같은 값이 이어지면 머리글을 묶어 한 번만 쓴다."""
    blocks = _one_table(
        "<table><thead><tr><th>구분</th><th>우선공급</th><th>일반공급</th></tr></thead>"
        "<tbody><tr><td>고령자</td><td colspan='2'>해당 없음</td></tr></tbody></table>"
    )

    rows = build_table_rows(group_tables(blocks))

    assert [r.text for r in rows] == ["구분: 고령자 | 우선공급·일반공급: 해당 없음"]


def test_long_rowspan_cell_is_shortened_only_for_rendering() -> None:
    """514: 위 행에서 내려온 40자 이상 칸은 렌더링 글에서 「(위 행과 같음)」. 행 글은 그대로다."""
    long = "공고일 현재 무주택세대구성원으로서 해당 세대의 월평균소득이 기준 이하인 사람"
    blocks = _one_table(
        "<table><thead><tr><th>자격</th><th>순위</th></tr></thead><tbody>"
        f"<tr><td rowspan='2'>{long}</td><td>1순위</td></tr><tr><td>2순위</td></tr>"
        "</tbody></table>"
    )

    rows = build_table_rows(group_tables(blocks))

    assert [r.text for r in rows] == [f"자격: {long} | 순위: 1순위", f"자격: {long} | 순위: 2순위"]
    assert [r.short_text for r in rows] == [None, "자격: (위 행과 같음) | 순위: 2순위"]


def test_narrow_continuation_joins_and_pads_left() -> None:
    """514 LH 907: 다음 쪽 표가 머리행 없이 열이 1개 적으면(왼쪽 rowspan 열이 빠짐) 잇고 짧은 행
    왼쪽을 빈 칸으로 채운다. 빠진 값(「총자산」)은 추측하지 않는다."""
    blocks = _blocks(
        _element(
            0,
            1,
            "table",
            "",
            html="<table><thead><tr><th colspan='2'>구분</th><th>산정방법</th></tr></thead>"
            "<tbody><tr><td>총자산</td><td>금융 자산</td><td>• 보통예금</td></tr></tbody></table>",
        ),
        _element(
            1,
            2,
            "table",
            "",
            html="<table><tbody>"
            + "".join(
                f"<tr><td>{a}</td><td>{b}</td></tr>"
                for a, b in [("기타 자산", "• 지방세법"), ("부채", "• 금융기관 대출금")]
                + [("자동차", "• 차량가액"), ("토지", "• 공시지가")]
            )
            + "</tbody></table>",
        ),
    )

    groups = group_tables(blocks)
    rows = build_table_rows(groups)

    assert groups[0].join_reasons == ["머리행 없음·열 적음"]
    assert [r.text for r in rows][:2] == [
        "구분: 총자산 | 구분: 금융 자산 | 산정방법: • 보통예금",
        "구분: 기타 자산 | 산정방법: • 지방세법",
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


def test_recruit_overview_is_data_even_when_spaced() -> None:
    """596: SH 수요자맞춤형은 일정·공급·임대가격을 「1. 모집개요」에 둔다.

    글자 사이가 떨어지기도 한다.
    """
    assert classify_clause_kind(["1. 모집개요"]) == ClauseKind.DATA
    assert classify_clause_kind(["1 . 모 집 개 요", "● 신혼부부 2 차 (…)"]) == ClauseKind.DATA
    assert classify_clause_kind(["1. 모집개요", "■ 신청자격"]) == ClauseKind.CONDITION


def test_housing_requirement_title_is_condition() -> None:
    """640: 무주택 요건 제목은 「공급대상」 장 아래로 잘못 들어가도 조건이다(LH 10년 평택·안성)."""
    path = ["1 공급규모․공급대상 및 공급가격 등", "[주택 및 분양권등]"]
    assert classify_clause_kind(path) == ClauseKind.CONDITION
    assert classify_clause_kind(["1 공급대상", "[주택 및 분양권 등]"]) == ClauseKind.CONDITION
    # 대괄호 제목만 본다. 소유 기준일 안내·주택 범위 설명은 그대로
    assert classify_clause_kind(["￭ 주택 및 분양권등의 소유 기준일"]) == ClauseKind.GUIDE
    assert classify_clause_kind(["1 공급대상", "■ 주택(분양권 등 포함)의 범위"]) == ClauseKind.DATA


def test_spaced_titles_are_classified_without_blanks() -> None:
    """613: 「2 . 입 주 자 격 및 순 위」(SH 311965)·「4 신 청 자 격」(GH 800)·「1 공 급 개 요」."""
    assert classify_clause_kind(["2 . 입 주 자 격 및 순 위", "( 예비 ) 신혼부부"]) == (
        ClauseKind.CONDITION
    )
    assert classify_clause_kind(["4 신 청 자 격", "▮ 성년자"]) == ClauseKind.CONDITION
    assert classify_clause_kind(["1 공 급 개 요"]) == ClauseKind.DATA
    # 제목끼리는 잇지 않는다: 앞 제목 끝 「자」와 뒤 제목 첫 「격」이 「자격」이 되지 않는다
    assert classify_clause_kind(["3 계약자", "격려 말씀"]) == ClauseKind.GUIDE


def test_bare_number_bar_and_roman_chapters() -> None:
    """511: 점 없는 번호(SH 행복), 「NN |」(SH 장기전세), 로마숫자(LH 10년)도 장이다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "4 신청자격 및 소득·자산 기준"),
        _element(1, 1, "paragraph", "본문"),
        _element(2, 2, "paragraph", "05 | 입주자 선정"),
        _element(3, 2, "paragraph", "본문"),
        _element(4, 3, "heading1", "Ⅱ 신청자격 및 예비입주자 선정방법"),
        _element(5, 3, "paragraph", "본문"),
    )

    assert blocks[1].section_path == ["4 신청자격 및 소득·자산 기준"]
    assert blocks[3].section_path == ["05 | 입주자 선정"]
    # 로마숫자 Ⅱ는 2번 장이라 앞 장(5)보다 작아 장이 아니다. 기호 없는 큰 제목으로 남는다
    assert blocks[5].section_path == ["05 | 입주자 선정", "Ⅱ 신청자격 및 예비입주자 선정방법"]


def test_roman_chapters_in_order() -> None:
    blocks = _blocks(
        _element(0, 1, "heading1", "Ⅰ 공급규모 및 공급대상"),
        _element(1, 1, "heading1", "주택소유 판정"),
        _element(2, 2, "heading1", "Ⅱ 신청자격 및 예비입주자 선정방법"),
        _element(3, 2, "paragraph", "본문"),
    )

    assert blocks[1].section_path == ["Ⅰ 공급규모 및 공급대상", "주택소유 판정"]
    assert blocks[3].section_path == ["Ⅱ 신청자격 및 예비입주자 선정방법"]


def test_sentence_and_bullet_headings_are_not_titles() -> None:
    """511: 글머리 줄·문장·날짜·서식 낱말·항목 요건 줄은 heading으로 와도 제목이 아니다."""
    chapter = "5. 기본 입주자격"
    blocks = _blocks(
        _element(0, 1, "heading1", chapter),
        _element(1, 1, "heading1", "■ 주택소유여부 판정 기준"),
        _element(2, 1, "heading1", "- 분양권등의 경우"),
        _element(3, 1, "heading1", "○ 외국인은 신청할 수 없습니다."),
        _element(4, 1, "heading1", "(3) 혼인 중이 아닐 것"),
        _element(5, 1, "heading1", "① 신혼부부 맞벌이 우대비율 : 30%p 가산"),
        _element(6, 1, "heading1", "2026. 10. 28."),
        _element(7, 1, "heading1", "위 임 장"),
        _element(8, 1, "heading1", "행복주택이 위치하는 과천시에 거주하거나 소득 근거지인 자"),
        _element(9, 1, "paragraph", "본문"),
    )

    assert [b.is_heading for b in blocks[2:9]] == [False] * 7
    assert blocks[9].section_path == [chapter, "■ 주택소유여부 판정 기준"]


def test_case_subtitle_stays_title() -> None:
    """「~경우」로 끝나는 소제목은 문장 규칙에 걸리지 않는다(408 786)."""
    blocks = _blocks(
        _element(0, 1, "heading1", "3. 입주자 선정"),
        _element(1, 1, "heading1", "위 순위 내에서 경쟁이 있을 경우"),
        _element(2, 1, "paragraph", "본문"),
    )

    assert blocks[2].section_path == ["3. 입주자 선정", "위 순위 내에서 경쟁이 있을 경우"]


def test_new_symbol_levels() -> None:
    """511: ￭·ㅇ·◎는 ■ 단계, ➜는 항목 단계, 【…】는 가장 아래 단계다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "1. 공급대상"),
        _element(1, 1, "paragraph", "➜ 소득기준 및 신청순위"),
        _element(2, 1, "paragraph", "￭ 주택의 범위"),
        _element(3, 1, "paragraph", "【46A】 구간별 임대조건"),
        _element(4, 1, "paragraph", "본문"),
        _element(5, 1, "paragraph", "◎ 자산기준 가산 내용"),
        _element(6, 1, "paragraph", "본문"),
    )

    assert blocks[4].section_path == [
        "1. 공급대상",
        "➜ 소득기준 및 신청순위",
        "￭ 주택의 범위",
        "【46A】 구간별 임대조건",
    ]
    assert blocks[6].section_path == [
        "1. 공급대상",
        "➜ 소득기준 및 신청순위",
        "◎ 자산기준 가산 내용",
    ]


def test_plain_title_levels_follow_axis_and_tier() -> None:
    """511 992: 공급구분 큰 제목 아래 기호 없는 대상 제목은 계층 단계다. 960: 계층 제목이 열린 뒤의
    다른 큰 제목은 그 계층 아래로 간다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "5. 입주자격 구분별 신청자격"),
        _element(1, 1, "heading1", "우선공급"),
        _element(2, 1, "heading1", "청년"),
        _element(3, 1, "paragraph", "청년 요건"),
        _element(4, 1, "heading1", "일반공급"),
        _element(5, 1, "heading1", "고령자"),
        _element(6, 1, "paragraph", "고령자 요건"),
        _element(7, 2, "heading1", "6. 신청자격"),
        _element(8, 2, "heading1", "3-1. 대학생 계층"),
        _element(9, 2, "heading1", "자산기준 가산 내용"),
        _element(10, 2, "paragraph", "본문"),
    )

    assert blocks[3].section_path == ["5. 입주자격 구분별 신청자격", "우선공급", "청년"]
    assert blocks[6].section_path == ["5. 입주자격 구분별 신청자격", "일반공급", "고령자"]
    assert blocks[10].section_path == ["6. 신청자격", "3-1. 대학생 계층", "자산기준 가산 내용"]


def test_zero_padded_chapter_closes_last_tier() -> None:
    """550 SH 2차 행복: 장 번호 0이 글자 O로 읽힌 「O5 신청접수 안내」는 마지막 계층(4-6)
    아래가 아니라 장이다. paragraph로 온 「O4 …」도 바로 다음 번호면 장이다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "O3 공급현황 : 총 1,484호"),
        _element(1, 1, "paragraph", "O4 신청자격 및 입주자 선정 방법"),
        _element(2, 1, "heading1", "신청 자격"),
        _element(3, 1, "paragraph", "4-6 주거급여수급자"),
        _element(4, 1, "paragraph", "주거급여 요건"),
        _element(5, 2, "heading1", "O5 신청접수 안내"),
        _element(6, 2, "heading1", "5-1 인터넷 청약"),
        _element(7, 2, "paragraph", "청약 본문"),
        _element(8, 3, "heading1", "O6 서류심사대상자 발표 안내"),
        _element(9, 3, "paragraph", "발표 본문"),
    )

    o4 = "O4 신청자격 및 입주자 선정 방법"
    assert blocks[4].section_path == [o4, "신청 자격", "4-6 주거급여수급자"]
    assert blocks[7].section_path == ["O5 신청접수 안내", "5-1 인터넷 청약"]
    assert blocks[9].section_path == ["O6 서류심사대상자 발표 안내"]


def test_zero_padded_paragraph_is_chapter_only_when_next() -> None:
    """550: paragraph의 「O7 …」은 바로 다음 번호가 아니면 장이 아니다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "O3 공급현황"),
        _element(1, 1, "paragraph", "O7 심사서류 제출안내"),
        _element(2, 1, "paragraph", "본문"),
    )

    assert blocks[2].section_path == ["O3 공급현황"]


def test_circled_definition_line_closes_tier_and_frees_notice_schedule() -> None:
    """668 LH 과천 S12: 목록으로 온 「④ 고령자 : …」가 ③ 계층 절을 닫는다. 뒤 안내와 일정
    그림은 신혼부부 절 아래가 아니라 장 아래다."""
    chapter = "1. 건설위치 : 경기 과천시 갈현동 S12블록"
    blocks = _blocks(
        _element(0, 1, "paragraph", chapter),
        _element(1, 1, "heading1", "③ 신혼부부·한부모가족 계층"),
        _element(2, 1, "list", "- 신혼부부 : 혼인기간이 7년 이내인 사람"),
        _element(3, 1, "list", "④ 고령자 : 65세 이상의 사람(출생일 1961.10.28.이전)"),
        _element(4, 1, "list", "⑤ 주거급여수급자 : 「주거급여법」에 따른 수급자"),
        _element(5, 2, "list", "• 상기 신청자격에 따라 임대조건이 달리 적용됩니다."),
        _element(6, 2, "heading1", "• 입주자 선정절차 및 공급일정"),
        _element(7, 2, "figure", "인터넷청약 서류제출 당첨자 발표"),
    )

    assert blocks[2].section_path == [chapter, "③ 신혼부부·한부모가족 계층"]
    assert blocks[3].section_path == [chapter, "④ 고령자"]
    assert blocks[4].section_path == [chapter, "⑤ 주거급여수급자"]
    assert not blocks[3].is_heading
    assert blocks[5].section_path == [chapter]
    assert blocks[7].section_path == [chapter, "• 입주자 선정절차 및 공급일정"]


def test_circled_title_line_in_list_becomes_sibling_title() -> None:
    """668: 목록으로 온 다음 번호 제목(「③ 인터넷신청」)은 형제 제목이라 뒤 본문이 그 아래다.
    번호가 바로 다음이 아니면(② 뒤 ④) 그대로 앞 절 아래다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "7. 신청방법"),
        _element(1, 1, "heading1", "② LH 인터넷청약시스템 접속"),
        _element(2, 1, "paragraph", "접속 본문"),
        _element(3, 1, "list", "③ 인터넷신청"),
        _element(4, 1, "paragraph", "신청 본문"),
        _element(5, 1, "list", "⑤ 서류 제출"),
    )

    assert blocks[3].is_heading
    assert blocks[4].section_path == ["7. 신청방법", "③ 인터넷신청"]
    assert blocks[5].section_path == ["7. 신청방법", "③ 인터넷신청"]


def test_circled_list_restarting_at_one_is_not_sibling() -> None:
    """668 SH 305517: 「② 분양권등의 경우」 뒤 본문에서 ①부터 새 목록이 시작되면 그 목록의 ③은
    제목의 형제가 아니다. 짧은 제목이 없는 긴 문장 줄은 앞 절만 닫는다."""
    sentence = "⑩ 보유한 분양권등이 18.12.11. 전에 입주자모집 승인을 받은 주택의 분양권등인 경우"
    blocks = _blocks(
        _element(0, 1, "heading1", "□ 문의처"),
        _element(1, 1, "heading1", "② 분양권등의 경우"),
        _element(2, 1, "list", "① 상속으로 주택의 공유지분을 취득한 경우"),
        _element(3, 1, "list", "③ 개인주택사업자가 분양을 목적으로 주택을 건설한 경우"),
        _element(4, 2, "heading1", "⑨ 매매 외 상속·증여 등의 사유로 분양권등을 취득한 경우"),
        _element(5, 2, "list", sentence),
        _element(6, 2, "paragraph", "본문"),
    )

    assert blocks[3].section_path == ["□ 문의처", "② 분양권등의 경우"]
    assert blocks[5].section_path == ["□ 문의처"]
    assert blocks[6].section_path == ["□ 문의처"]


def test_tier_title_measures_without_unit_list() -> None:
    """511 788: 계층 제목은 뒤 단지 목록 괄호를 빼고 길이를 잰다. 세 단계 번호도 계층이다."""
    tier = "3-2-1. 청년 ( 수원광교 , 안양관양 , 화성동탄 , 하남미사 , 수원영통 )"
    blocks = _blocks(
        _element(0, 1, "heading1", "3. 신청자격"),
        _element(1, 1, "paragraph", tier),
        _element(2, 1, "paragraph", "본문"),
    )

    assert blocks[2].section_path == ["3. 신청자격", tier]


def test_bare_paragraph_chapter_after_bare_heading_chapters() -> None:
    """656: 점 없는 번호 장 문서(GH)에서는 paragraph로 온 바로 다음 번호 줄도 장이다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "6 배점기준표"),
        _element(1, 1, "paragraph", "본문"),
        _element(2, 2, "paragraph", "7 신 청 절 차 및 신 청 방 법"),
        _element(3, 2, "paragraph", "본문"),
        _element(4, 2, "paragraph", "9 다음 장이 아닌 번호 줄"),
        _element(5, 2, "paragraph", "본문"),
    )

    assert blocks[3].section_path == ["7 신 청 절 차 및 신 청 방 법"]
    assert blocks[5].section_path == ["7 신 청 절 차 및 신 청 방 법"]


def test_bare_paragraph_is_not_chapter_after_dotted_chapters() -> None:
    """656: 점 있는 번호 장 문서에서 paragraph 「7 …」은 장이 아니다(본문 번호 줄)."""
    blocks = _blocks(
        _element(0, 1, "heading1", "6. 배점기준표"),
        _element(1, 2, "paragraph", "7 개월 이상 거주한 사람"),
        _element(2, 2, "paragraph", "본문"),
    )

    assert blocks[2].section_path == ["6. 배점기준표"]


def test_case_line_and_form_date_are_not_chapters() -> None:
    """511: 「N. …인 경우」 줄(SH 행복)과 서식 날짜 칸 「20 년 월 일」(익산)은 장이 아니다."""
    blocks = _blocks(
        _element(0, 1, "heading1", "1. 공급일정"),
        _element(1, 1, "heading1", "2. 서울리츠1호 또는 서울리츠2호 소유의 행복주택인 경우"),
        _element(2, 1, "heading1", "20 년 월 일"),
        _element(3, 1, "paragraph", "본문"),
    )

    assert blocks[1].section_path[0] == "1. 공급일정"
    assert not blocks[2].is_heading

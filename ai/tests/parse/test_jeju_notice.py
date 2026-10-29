"""제주 청년매입 공고문(29쪽) 응답 원본으로 후처리 전체를 돌린다(225 완료 기준 3).

응답: fixtures/upstage_responses/jeju-youth-purchase-notice.json (PoC 148에서 받은 것, words 없음).
222 샘플 JSON의 공고문 조항과 쪽·섹션 경로·text_hash를 대조한다.
"""

import json
from collections import Counter
from pathlib import Path

import pytest

from oinkoink_ai.parse import build_clauses
from oinkoink_ai.schema.codes import LocatorKind, RowCoordSource

FIXTURES = Path(__file__).parents[1] / "fixtures"
CONTENT_HASH = "b40127b8ea0f0d07bff154ad8c1ea41b3496fa59c449278bafe0e471aceae740"
DOCUMENT_ID = "DOC-b40127b8ea0f0d07"


@pytest.fixture(scope="module")
def parsed():
    response = json.loads(
        (FIXTURES / "upstage_responses" / "jeju-youth-purchase-notice.json").read_text("utf-8")
    )
    return build_clauses(response, DOCUMENT_ID, CONTENT_HASH)


def test_every_element_becomes_a_block_clause(parsed) -> None:
    clauses, extras = parsed
    blocks = [
        c for c in clauses if c.locator_kind == LocatorKind.PDF_BLOCK and not c.parent_clause_id
    ]

    assert len(blocks) == 246  # 응답 요소 수
    assert {c.page_index for c in blocks} == set(range(29))
    assert all(c.document_id == DOCUMENT_ID for c in clauses)
    assert len({c.clause_id for c in clauses}) == len(clauses)
    assert all(c.bbox is not None for c in clauses)
    assert Counter(extras[c.clause_id].category for c in blocks)["table"] == 42


def test_printed_pages_are_filled_except_form_page(parsed) -> None:
    clauses, _ = parsed
    by_page = {c.page_index: c.printed_page for c in clauses if not c.parent_clause_id}

    # 151: 28쪽에 인쇄 쪽이 채워지고, 23쪽(page_index 22)은 양식이라 쪽 번호가 없다
    assert [p for p, printed in by_page.items() if not printed] == [22]
    assert by_page[0] == "1" and by_page[28] == "29"  # 23쪽에 번호가 없어도 번호는 이어진다


def test_matches_sample_clauses(parsed) -> None:
    clauses, _ = parsed
    by_id = {c.clause_id: c for c in clauses}
    sample = json.loads(
        (FIXTURES / "extraction_samples" / "jeju-youth-purchase.json").read_text("utf-8")
    )
    notice_clauses = [c for c in sample["clause"] if c["document_id"] == DOCUMENT_ID]

    assert len(notice_clauses) == 17
    for expected in notice_clauses:
        actual = by_id[expected["clause_id"]]
        assert actual.page_index == expected["page_index"], expected["clause_id"]
        assert actual.section_path == expected["section_path"], expected["clause_id"]
        assert actual.text_hash == expected["text_hash"], expected["clause_id"]


def test_items_and_table_rows(parsed) -> None:
    clauses, extras = parsed
    items = [c for c in clauses if extras[c.clause_id].item_marker]
    rows = [c for c in clauses if c.locator_kind == LocatorKind.PDF_TABLE_ROW]

    assert items and all(c.parent_clause_id for c in items)
    assert rows and all(c.table_index and c.row_index for c in rows)
    assert all(c.row_coord_source == RowCoordSource.TABLE for c in rows)
    # 자격 절의 "① 19세 이상 39세 이하" 항목
    age = [c for c in items if "19세 이상 39세 이하" in c.text]
    assert age and age[0].section_path == ["2 입주자격 및 입주자 선정기준", "■ 입주자격"]

"""extract/·validate/ 테스트가 함께 쓰는 조항·묶음 fixture(제주 청년매입 공고문 + Q&A)."""

import json
from pathlib import Path

import pytest

from oinkoink_ai.extract import SourceDocument, build_bundles
from oinkoink_ai.parse import build_clauses
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.schema.codes import ClauseKind, DocumentKind, LocatorKind
from oinkoink_ai.schema.models import Clause

FIXTURES = Path(__file__).parent / "fixtures"
NOTICE_HASH = "b40127b8ea0f0d07bff154ad8c1ea41b3496fa59c449278bafe0e471aceae740"
QNA_HASH = "52279bd57fac9b009ec67774aabccc643d4ddd7b5f7859a32fd79f5aaaf8ccf3"
NOTICE_VERSION_ID = "NV-M08-1"


def _parse_fixture(name: str, document_id: str, content_hash: str) -> tuple:
    response = json.loads((FIXTURES / "upstage_responses" / name).read_text("utf-8"))
    return build_clauses(response, document_id, content_hash)


@pytest.fixture(scope="session")
def jeju_notice() -> SourceDocument:
    clauses, extras = _parse_fixture(
        "jeju-youth-purchase-notice.json", "DOC-b40127b8ea0f0d07", NOTICE_HASH
    )
    return SourceDocument(DocumentKind.NOTICE, clauses, extras)


@pytest.fixture(scope="session")
def jeju_qna() -> SourceDocument:
    clauses, extras = _parse_fixture(
        "jeju-youth-purchase-qna.json", "DOC-52279bd57fac9b00", QNA_HASH
    )
    return SourceDocument(DocumentKind.QNA, clauses, extras)


@pytest.fixture(scope="session")
def jeju_bundles(jeju_notice, jeju_qna):
    return build_bundles(jeju_notice, [jeju_qna])


@pytest.fixture(scope="session")
def jeju_documents(jeju_notice, jeju_qna) -> list[SourceDocument]:
    return [jeju_notice, jeju_qna]


def _find_bundle(bundles, last_title: str):
    return next(b for b in bundles if b.section_path and b.section_path[-1] == last_title)


def _make_clause(
    clause_id: str,
    text: str,
    section_path: list[str],
    *,
    page_index: int = 0,
    parent_clause_id: str | None = None,
    top: float = 0.1,
) -> Clause:
    is_row = "-r" in clause_id
    return Clause(
        clause_id=clause_id,
        document_id="DOC-aaaaaaaa",
        locator_kind=LocatorKind.PDF_TABLE_ROW if is_row else LocatorKind.PDF_BLOCK,
        page_index=page_index,
        bbox=[0.1, top, 0.9, min(top + 0.05, 1.0)],
        table_index=0 if is_row else None,
        parent_clause_id=parent_clause_id,
        text=text,
        section_path=section_path,
        clause_kind=ClauseKind.GUIDE,
        topic="",
        text_hash="h",
    )


def _make_document(
    clauses: list[Clause],
    kind: DocumentKind = DocumentKind.NOTICE,
    extras: dict[str, ClauseExtra] | None = None,
):
    given = extras or {}
    return SourceDocument(
        kind, clauses, {c.clause_id: given.get(c.clause_id, ClauseExtra()) for c in clauses}
    )


@pytest.fixture
def find_bundle():
    """마지막 제목이 같은 묶음."""
    return _find_bundle


@pytest.fixture
def make_clause():
    return _make_clause


@pytest.fixture
def make_document():
    return _make_document

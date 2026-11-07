"""여러 폴더 테스트가 함께 쓰는 fixture.

- extract/·validate/·worker/: 조항·묶음(제주 청년매입 공고문 + Q&A)
- store/·api/·worker/의 `-m db` 테스트: 테스트 PostgreSQL(`database_url`·`conn`). 실행 방법은
  `store/test_notice_store_db.py` 머리말
"""

import json
import os
import re
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row

from oinkoink_ai.extract import SourceDocument, build_bundles
from oinkoink_ai.extract import bundles as bundles_module
from oinkoink_ai.parse import build_clauses
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.schema.codes import ClauseKind, DocumentKind, LocatorKind
from oinkoink_ai.schema.models import Clause

FIXTURES = Path(__file__).parent / "fixtures"
MIGRATIONS = sorted(
    (Path(__file__).parents[2] / "backend/src/main/resources/db/migration").glob("V*.sql")
)


@pytest.fixture(scope="session")
def database_url() -> str:
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL이 없다(로컬 Docker PostgreSQL에서만 돈다)")
    if not conninfo_to_dict(url).get("dbname", "").endswith("_test"):
        pytest.fail("테스트 DB 이름은 _test로 끝나야 한다(housing 스키마를 지우고 다시 만든다)")
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute("DROP SCHEMA IF EXISTS housing CASCADE")
        for migration in MIGRATIONS:
            conn.execute(migration.read_text(encoding="utf-8"))
    return url


@pytest.fixture
def conn(database_url: str) -> Iterator[psycopg.Connection]:
    with psycopg.connect(
        database_url, row_factory=dict_row, options="-c search_path=housing,public"
    ) as connection:
        # 바깥 트랜잭션을 먼저 연다. 그래야 저장 함수의 transaction()이 커밋 대신 savepoint가 된다
        connection.execute("SELECT 1")
        yield connection
        # 커밋하지 않으므로 지연 FK(현재 판본·현재 차수)를 여기서 확인한다
        connection.execute("SET CONSTRAINTS ALL IMMEDIATE")
        connection.rollback()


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
def jeju_bundles_226(jeju_notice, jeju_qna):
    """226 기록(10/28)을 받은 때의 분류로 묶는다.

    512부터 「■ 소득 · 자산 산정방법」(B06)은 안내 묶음이라 기준표 참조가 붙지 않는다. 11/06 기록
    (408·493)에서 이 묶음의 규칙은 0개이고 소득·자산 규칙은 B04가 뽑는다. 기록된 출력의 변환·검증
    경로를 보려고 그때처럼 조건 묶음으로 둔다.
    """
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(bundles_module, "_CALC_TITLE", re.compile(r"(?!)"))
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


# 10/28 기록(fixtures/llm_outputs)의 임시 칼럼 목록(S15P31A303-415 전). 기록은 이 이름으로 답했다
RECORDED_USER_COLUMNS = frozenset(
    {
        "birth_date",
        "residence_sido",
        "residence_sigungu",
        "residence_start_date",
        "income_base_sido",
        "income_base_sigungu",
        "family_type",
        "is_married",
        "marriage_date",
        "dual_income",
        "study_work_status",
        "school_sido",
        "school_sigungu",
        "graduation_or_dropout_date",
        "has_children",
        "is_householder",
        "owns_house_self",
        "monthly_income",
        "total_asset",
        "car_value",
        "is_basic_livelihood",
        "is_housing_benefit",
        "is_education_benefit",
        "is_near_poverty",
        "single_parent_certified",
        "is_disabled",
        "subscription_payment_count",
    }
)
RECORDED_MEMBER_COLUMNS = frozenset(
    {
        "relation",
        "birth_date",
        "alive",
        "same_registry",
        "parents_divorced",
        "lived_with_before_split",
        "monthly_income",
        "total_asset",
        "car_value",
        "owns_house",
        "is_householder",
        "is_basic_livelihood",
        "is_housing_benefit",
        "is_education_benefit",
        "is_near_poverty",
        "single_parent_certified",
        "is_disabled",
    }
)


@pytest.fixture(scope="module")
def recorded_columns() -> Iterator[None]:
    """기록된 LLM 응답을 재생하는 동안 변환 검사를 기록 당시 칼럼 목록으로 돌린다."""
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr("oinkoink_ai.extract.convert.USER_COLUMNS", RECORDED_USER_COLUMNS)
        patch.setattr("oinkoink_ai.extract.convert.MEMBER_COLUMNS", RECORDED_MEMBER_COLUMNS)
        patch.setattr("oinkoink_ai.extract.convert.COLUMN_OPTIONS", {})
        yield

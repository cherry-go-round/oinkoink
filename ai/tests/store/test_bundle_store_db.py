"""판정 DB 로더(`find_notice_bundle`, S15P31A303-276). `pytest -m db`, 실행 방법은
`test_notice_store_db.py` 머리말."""

import json
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.bundle_store import find_notice_bundle
from oinkoink_ai.store.notice_store import save_notice_revision

pytestmark = pytest.mark.db

JEJU = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
JEJU_VERSION_ID = "NV-M08-1"


def load_jeju() -> ExtractionResult:
    return ExtractionResult.model_validate(json.loads(JEJU.read_text(encoding="utf-8")))


def add_supply_type_mapping(
    conn: psycopg.Connection, result: ExtractionResult, *, judgment_enabled: bool
) -> None:
    """공고의 공급 유형 매핑 행. 운영 설정이라 저장 함수가 만들지 않아 테스트가 넣는다.

    -297 시드가 같은 키를 이미 넣었으면 판정 개방(`judgment_enabled`)만 바꾼다(306).
    """
    notice_version = result.notice_version[0]
    conn.execute(
        "INSERT INTO supply_type_mapping (supply_type_key, agency, legal_type, supply_type_name,"
        " display_type, supply_frame, judgment_enabled) VALUES (%s, %s, %s, %s, %s, %s, %s)"
        " ON CONFLICT (supply_type_key) DO UPDATE SET judgment_enabled = EXCLUDED.judgment_enabled",
        (notice_version.product_key, str(notice_version.agency), "PURCHASE", "청년매입임대",
         "PURCHASE", "UNIT", judgment_enabled),
    )  # fmt: skip


def with_revision(
    result: ExtractionResult, revision: int, **notice_version: object
) -> ExtractionResult:
    """같은 원문의 재추출 결과처럼 차수를 바꾼다(조항·문서는 처음 생긴 차수 그대로)."""
    data = result.model_dump(mode="json")
    for name, rows in data.items():
        if name in ("clause", "document", "change_summary"):
            continue
        for row in rows:
            if "rule_revision" in row:
                row["rule_revision"] = revision
    data["notice_version"][0].update(notice_version)
    return ExtractionResult.model_validate(data)


def test_unknown_version_is_none(conn: psycopg.Connection) -> None:
    assert find_notice_bundle(conn, "NV-NONE-1") is None


def test_published_jeju_reads_like_sample(conn: psycopg.Connection) -> None:
    result = load_jeju()
    add_supply_type_mapping(conn, result, judgment_enabled=True)
    save_notice_revision(conn, result)

    bundle = find_notice_bundle(conn, JEJU_VERSION_ID)

    assert bundle is not None
    assert (bundle.judgment_enabled, bundle.has_published_revision) == (True, True)
    assert bundle.head.rule_revision == 0
    assert bundle.head.apply_track_ids == tuple(t.apply_track_id for t in result.apply_track)
    assert bundle.extraction is not None
    assert bundle.extraction.model_dump(mode="json") == result.model_dump(mode="json")


@pytest.mark.parametrize("judgment_enabled", [None, False], ids=["no-mapping", "disabled"])
def test_not_enabled_skips_rules(conn: psycopg.Connection, judgment_enabled: bool | None) -> None:
    result = load_jeju()
    if judgment_enabled is not None:
        add_supply_type_mapping(conn, result, judgment_enabled=judgment_enabled)
    save_notice_revision(conn, result)

    bundle = find_notice_bundle(conn, JEJU_VERSION_ID)

    assert bundle is not None
    assert (bundle.judgment_enabled, bundle.has_published_revision) == (False, True)
    assert bundle.extraction is None


def test_unpublished_version_is_not_published(conn: psycopg.Connection) -> None:
    result = load_jeju()
    add_supply_type_mapping(conn, result, judgment_enabled=True)
    save_notice_revision(conn, result, publish=False)

    bundle = find_notice_bundle(conn, JEJU_VERSION_ID)

    assert bundle is not None
    assert (bundle.judgment_enabled, bundle.has_published_revision) == (True, False)
    assert bundle.extraction is None


def test_reads_current_published_revision(conn: psycopg.Connection) -> None:
    first = load_jeju()
    add_supply_type_mapping(conn, first, judgment_enabled=True)
    save_notice_revision(conn, first)
    save_notice_revision(conn, with_revision(first, 1))
    # 차수 2는 실패해서 공개하지 않는다. 현재 차수는 1 그대로다
    failed = with_revision(
        first, 2, processing_status="FAILED", processing_failure_detail="EXTRACT_FAILED"
    ).model_dump(mode="json")
    for name in ("rule", "doc_requirement", "schedule_item"):
        failed[name] = []
    save_notice_revision(conn, ExtractionResult.model_validate(failed))

    bundle = find_notice_bundle(conn, JEJU_VERSION_ID)

    assert bundle is not None and bundle.extraction is not None
    assert bundle.head.rule_revision == 1
    assert bundle.extraction.notice_version[0].rule_revision == 1


def test_unknown_schema_version_has_head_only(conn: psycopg.Connection) -> None:
    result = load_jeju()
    add_supply_type_mapping(conn, result, judgment_enabled=True)
    save_notice_revision(conn, result)
    conn.execute(
        "UPDATE notice_version SET schema_version = '9.9' WHERE source_notice_version_id = %s",
        (JEJU_VERSION_ID,),
    )

    bundle = find_notice_bundle(conn, JEJU_VERSION_ID)

    assert bundle is not None
    assert bundle.head.schema_version == "9.9"
    assert bundle.head.apply_track_ids == tuple(t.apply_track_id for t in result.apply_track)
    assert bundle.extraction is None

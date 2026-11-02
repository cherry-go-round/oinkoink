"""353: 신규 적재와 재추출에서 지역 연결을 유지하고 외부 추출 계약은 바꾸지 않는다."""

import json
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.notice_store import get_extraction_result, save_notice_revision

pytestmark = pytest.mark.db
SAMPLE = Path(__file__).parents[1] / "fixtures/extraction_samples/jeju-youth-purchase.json"


def test_new_sample_populates_regions_and_preserves_round_trip(conn: psycopg.Connection) -> None:
    result = ExtractionResult.model_validate(json.loads(SAMPLE.read_text(encoding="utf-8")))
    saved = save_notice_revision(conn, result)
    links = conn.execute(
        """
        SELECT DISTINCT l.region_code, l.region_scope
        FROM recruitment_unit_region l JOIN recruitment_unit u USING (recruit_unit_id)
        WHERE u.notice_version_id = %s AND u.rule_revision = %s
        """,
        (saved.notice_version_id, saved.rule_revision),
    ).fetchall()
    assert any(row["region_code"] == "50110" for row in links)
    assert not any(row["region_scope"] == "NATIONWIDE" for row in links)
    restored = get_extraction_result(conn, result.notice_version[0].notice_version_id)
    assert restored.model_dump(mode="json") == result.model_dump(mode="json")


def test_unresolved_address_is_not_nationwide(conn: psycopg.Connection) -> None:
    data = json.loads(SAMPLE.read_text(encoding="utf-8"))
    for unit in data["recruit_unit"]:
        unit["sido"] = None
        unit["sigungu"] = None
        unit["gu"] = None
    for house in data.get("house", []):
        house["address"] = "확인할 수 없는 주소"
    result = ExtractionResult.model_validate(data)
    saved = save_notice_revision(conn, result)
    scopes = conn.execute(
        """
        SELECT DISTINCT region_scope FROM recruitment_unit_region l
        JOIN recruitment_unit u USING (recruit_unit_id) WHERE u.notice_version_id = %s
        """,
        (saved.notice_version_id,),
    ).fetchall()
    assert scopes
    assert all(row["region_scope"] == "UNKNOWN" for row in scopes)

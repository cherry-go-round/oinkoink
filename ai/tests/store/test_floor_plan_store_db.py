"""평면도 문서 행 더하기·찾을 대상 읽기(623). `-m db`는 로컬 PostgreSQL이 필요하다
(test_notice_store_db.py 머리말)."""

import json
from datetime import datetime
from pathlib import Path

import psycopg
import pytest

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.geo.locate import ComplexLocation, LocateStatus
from oinkoink_ai.schema.codes import Agency, DocumentKind, FileFormat
from oinkoink_ai.schema.models import Document
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.complex_store import save_notice_complexes
from oinkoink_ai.store.floor_plan_store import (
    count_floor_plan_documents,
    find_floor_plan_target,
    list_floor_plan_documents,
    update_floor_plan_document,
)
from oinkoink_ai.store.notice_store import (
    add_notice_documents,
    get_extraction_result,
    get_latest_rule_revision,
    save_notice_revision,
)

SAMPLE = Path(__file__).parents[1] / "fixtures/extraction_samples/jeju-youth-purchase.json"


def _save_sample(conn: psycopg.Connection) -> str:
    result = ExtractionResult.model_validate(json.loads(SAMPLE.read_text(encoding="utf-8")))
    save_notice_revision(conn, result)
    return result.notice_version[0].notice_version_id


def _plan(version_id: str, document_id: str, house_type: str | None) -> Document:
    return Document(
        document_id=document_id,
        notice_version_id=version_id,
        document_kind=DocumentKind.OTHER,
        file_format=FileFormat.OTHER,
        source_label=f"{house_type}.jpg",
        source_category_label="평면도",
        source_url=f"https://lh.example/{document_id}.jpg",
        s3_key=f"raw/{document_id}.jpg",
        content_hash=document_id.removeprefix("DOC-").ljust(64, "0"),
        house_type=house_type,
        collected_at=datetime(2026, 11, 10, 9, 0),
    )


@pytest.mark.db
def test_add_documents_to_published_version_once(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)
    plans = [_plan(version_id, "DOC-aaaa", "31A(청년)"), _plan(version_id, "DOC-bbbb", None)]

    assert add_notice_documents(conn, version_id, plans) == 2
    assert add_notice_documents(conn, version_id, plans) == 0  # 이미 있으면 건너뛴다
    assert count_floor_plan_documents(conn, version_id) == 2

    revision = get_latest_rule_revision(conn, version_id)
    result = get_extraction_result(conn, version_id, revision)
    house_types = {d.document_id: d.house_type for d in result.document}
    assert house_types["DOC-aaaa"] == "31A(청년)" and house_types["DOC-bbbb"] is None
    with pytest.raises(LookupError):
        add_notice_documents(conn, "NV-없음-1", plans)


@pytest.mark.db
def test_find_target_reads_complexes_and_units(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)
    guri = ComplexInfo("구리갈매 S1", "경기도 구리시 갈매동", "갈매중앙로25", "481", "")
    located = ComplexLocation(LocateStatus.LOCATED, "경기도 구리시 갈매중앙로 25", "", 37.6, 127.1)
    save_notice_complexes(conn, version_id, [guri], [located])

    target = find_floor_plan_target(conn, version_id)

    assert target is not None
    assert target.notice_version_id == version_id and target.agency in set(Agency)
    assert [(c.name, c.road_address) for c in target.complexes] == [
        ("구리갈매 S1", "경기도 구리시 갈매중앙로 25")
    ]
    names = conn.execute(
        "SELECT DISTINCT name FROM recruitment_unit WHERE unit_kind = 'COMPLEX' ORDER BY name"
    ).fetchall()
    assert [u.name for u in target.recruit_complexes] == [r["name"] for r in names]
    assert find_floor_plan_target(conn, "NV-없음-1") is None


@pytest.mark.db
def test_update_fills_missing_file_and_payload_once(conn: psycopg.Connection) -> None:
    version_id = _save_sample(conn)
    missing = _plan(version_id, "DOC-URL-cccc", "평면도[16A 대학/청년]").model_copy(
        update={"s3_key": None, "content_hash": None}
    )
    add_notice_documents(conn, version_id, [_plan(version_id, "DOC-aaaa", "31A"), missing])

    stored = list_floor_plan_documents(conn, version_id)
    assert {url: plan.has_file for url, plan in stored.items()} == {
        "https://lh.example/DOC-aaaa.jpg": True,
        "https://lh.example/DOC-URL-cccc.jpg": False,
    }
    row = stored["https://lh.example/DOC-URL-cccc.jpg"]
    payload = {"house_type": "16A", "complex_name": "안양관양 경기행복주택"}
    update_floor_plan_document(conn, row.row_id, payload, s3_key="raw/c.gif", content_hash="c" * 64)
    # 이미 채운 키는 바꾸지 않는다(트리거가 막는 변경을 하지 않는다)
    update_floor_plan_document(conn, row.row_id, payload, s3_key="raw/x.gif", content_hash="x" * 64)

    saved = conn.execute(
        "SELECT s3_key, payload_json FROM notice_document WHERE document_id = %s", (row.row_id,)
    ).fetchone()
    assert saved["s3_key"] == "raw/c.gif"
    assert saved["payload_json"]["house_type"] == "16A"
    assert saved["payload_json"]["complex_name"] == "안양관양 경기행복주택"
    assert saved["payload_json"]["source_category_label"] == "평면도"

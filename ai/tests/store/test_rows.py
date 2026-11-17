"""추출 결과 ↔ 테이블 행 변환(rows.py). DB 없이 돈다.

가짜 DB(`_store_in_memory`)는 행마다 내부 id를 매기고, 참조를 내부 id로 바꿔 넣은 뒤 되읽는다.
샘플 4개가 저장 → 되읽기 뒤에 원본과 같아야 한다.
"""

import json
from datetime import UTC, date, datetime, time
from pathlib import Path

import pytest

from oinkoink_ai.schema.codes import DateStatus, TimeQualifier
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.rows import (
    CHANGE_SUMMARY_SPEC,
    CLAUSE_SPEC,
    DOCUMENT_PARSED,
    DOCUMENT_SPEC,
    OBJECT_SPECS,
    OBJECT_SPECS_BY_NAME,
    SUPPORTING_OBJECTS,
    ResultRows,
    RowBuildError,
    StoredRevision,
    build_extraction_result,
    build_object_row,
    build_result_rows,
)

SAMPLES = sorted((Path(__file__).parents[1] / "fixtures" / "extraction_samples").glob("*.json"))
JEJU = next(p for p in SAMPLES if p.stem == "jeju-youth-purchase")

# ERD의 payload_remainder CHECK와 같은 목록(테이블마다 payload에 다시 넣으면 안 되는 칸)
PAYLOAD_FORBIDDEN = {
    "housing_application_category": {
        "applicant_type", "apply_track_id", "apply_unit", "criteria_group", "natural_key",
        "notice_version_id", "rule_revision", "source_label", "supply_class",
    },
    "recruitment_unit": {
        "criteria_group", "houses", "name", "natural_key", "notice_version_id",
        "recruit_unit_id", "rule_revision", "unit_kind",
    },
    "supply_allocation": {
        "apply_track_id", "house_type", "natural_key", "notice_version_id", "recruit_unit_id",
        "rule_revision", "supply_allocation_id", "units", "waitlist_units",
    },
    "assessment_rule": {
        "apply_track_id", "certainty", "condition", "natural_key", "notice_version_id",
        "rule_id", "rule_revision", "validation_status",
    },
    "document_requirement": {
        "apply_track_id", "doc_requirement_id", "name", "natural_key", "notice_version_id",
        "required_if", "rule_revision", "stage", "supports_rule_ids",
    },
    "notice_schedule": {
        "apply_track_id", "date_status", "date_value", "end_date_value", "end_time_value",
        "ends_at", "event", "natural_key", "notice_version_id", "rule_revision",
        "schedule_item_id", "starts_at", "time_value",
    },
    "rental_terms": {
        "applies_if", "apply_track_id", "house_id", "natural_key", "notice_version_id",
        "recruit_unit_id", "rent_condition_id", "rule_revision",
    },
    "procedure_guidance": {
        "action_kind", "apply_status", "apply_track_id", "deadline_schedule_item_id",
        "method_text", "natural_key", "notice_action_id", "notice_version_id", "rule_revision",
        "source_label",
    },
    "multiple_housing_applications_restriction": {
        "compare_basis", "duplicate_restriction_id", "natural_key", "notice_version_id",
        "restriction_codes", "rule_revision", "same_type_supply_keys",
    },
    "notice_document": {
        "content_hash", "document_id", "document_kind", "file_format", "notice_version_id",
        "processing_status", "s3_key", "source_url",
    },
    "source_evidence": {
        "bbox", "clause_id", "clause_kind", "document_id", "locator_kind", "notice_version_id",
        "page_index", "printed_page", "row_coord_source", "row_index", "rule_revision",
        "sheet_name", "table_index", "text", "text_hash",
    },
}  # fmt: skip
NOTICE_VERSION_FORBIDDEN = {
    "agency", "collect_status", "is_current", "notice_date", "notice_date_certainty", "notice_id",
    "notice_version_id", "post_snapshot_hash", "post_status", "previous_version_id",
    "processing_failure_detail", "processing_status", "rule_revision", "schema_version",
    "source_post_key", "version_no",
}  # fmt: skip


def _load(path: Path) -> ExtractionResult:
    return ExtractionResult.model_validate(json.loads(path.read_text(encoding="utf-8")))


def _json_roundtrip(value):
    """jsonb에 넣었다 꺼낸 값처럼 만든다(튜플 → 리스트 등)."""
    return json.loads(json.dumps(value, default=str))


def _store_in_memory(rows: ResultRows) -> StoredRevision:
    """저장 쪽(notice_store)이 하는 일을 흉내 낸다: 내부 id 발급, 참조 치환, 근거 연결."""
    source_ids: dict[str, dict[int, str]] = {"notice": {1: rows.notice["service_notice_id"]}}
    internal_ids: dict[tuple[str, str], int] = {("notice", rows.notice["service_notice_id"]): 1}
    source_ids["notice_version"] = {10: rows.source_notice_version_id}
    internal_ids[("notice_version", rows.source_notice_version_id)] = 10
    if rows.previous_version_id:
        source_ids["notice_version"][9] = rows.previous_version_id
        internal_ids[("notice_version", rows.previous_version_id)] = 9

    def put(row) -> dict:
        internal = len(internal_ids) + 100
        internal_ids[(row.spec.object_name, row.source_id)] = internal
        source_ids.setdefault(row.spec.object_name, {})[internal] = row.source_id
        stored = {key: _json_roundtrip(v) if key.endswith("_json") else v
                  for key, v in row.values.items()}  # fmt: skip
        stored[row.spec.pk_column] = internal
        stored[row.spec.source_id_column] = row.source_id
        for column, (target, source_id) in row.refs.items():
            stored[column] = None if source_id is None else internal_ids[(target, source_id)]
        return stored

    documents = [put(row) for row in rows.documents]
    clauses = []
    for row in rows.clauses:
        stored = put(row)
        stored["rule_revision"] = rows.rule_revision
        clauses.append(stored)
    objects: dict[str, list[dict]] = {}
    evidence: dict[tuple[str, str], list[str]] = {}
    for row in rows.objects:
        objects.setdefault(row.spec.object_name, []).append(put(row))
        if row.evidence_clause_ids:
            evidence[(row.spec.object_name, row.source_id)] = list(row.evidence_clause_ids)
    revision = {"rule_revision": rows.rule_revision, **_json_roundtrip(rows.notice_revision)}
    return StoredRevision(
        notice=rows.notice,
        notice_version={
            **rows.notice_version,
            "source_notice_version_id": rows.source_notice_version_id,
            "payload_json": _json_roundtrip(rows.notice_version["payload_json"]),
        },
        previous_version_id=rows.previous_version_id,
        is_current=rows.is_current,
        notice_revision=revision,
        documents=documents,
        clauses=clauses,
        objects=objects,
        change_summaries=[put(row) for row in rows.change_summaries],
        source_ids=source_ids,
        evidence=evidence,
    )  # fmt: skip


@pytest.mark.parametrize("path", SAMPLES, ids=lambda p: p.stem)
def test_sample_roundtrip(path: Path) -> None:
    result = _load(path)
    restored = build_extraction_result(_store_in_memory(build_result_rows(result)))
    assert restored.model_dump(mode="json") == result.model_dump(mode="json")


@pytest.mark.parametrize("path", SAMPLES, ids=lambda p: p.stem)
def test_payload_has_no_column_keys(path: Path) -> None:
    rows = build_result_rows(_load(path))
    assert not set(rows.notice_version["payload_json"]) & NOTICE_VERSION_FORBIDDEN
    for row in [*rows.documents, *rows.clauses, *rows.objects]:
        overlap = set(row.values["payload_json"]) & PAYLOAD_FORBIDDEN[row.spec.table]
        assert not overlap, (row.spec.table, row.source_id, overlap)


@pytest.mark.parametrize("path", SAMPLES, ids=lambda p: p.stem)
def test_rows_cover_every_object(path: Path) -> None:
    result = _load(path)
    rows = build_result_rows(result)
    for spec in OBJECT_SPECS:
        expected = len(getattr(result, spec.object_name))
        assert sum(r.spec is spec for r in rows.objects) == expected
    assert set(rows.notice_revision["supporting_objects_json"]) <= set(SUPPORTING_OBJECTS)
    houses = [h for r in rows.objects for h in r.values.get("houses_json", [])]
    assert len(houses) == len(result.house)
    links = sum(len(r.evidence_clause_ids) for r in rows.objects)
    assert links == sum(
        len(obj.evidence_clause_ids)
        for spec in OBJECT_SPECS
        for obj in getattr(result, spec.object_name)
    )


def test_type_condition_survives_save_and_read() -> None:
    """칸이 컬럼에 없어 payload_json으로 저장되고 되읽을 때 합쳐진다(336)."""
    result = _load(SAMPLES[0])
    data = result.model_dump(mode="json", by_alias=True)
    condition = {
        "cmp": "==",
        "left": {"user": "is_married"},
        "right": {"const": False, "unit": None},
    }
    data["apply_track"][0]["type_condition"] = condition
    filled = ExtractionResult.model_validate(data)

    restored = build_extraction_result(_store_in_memory(build_result_rows(filled)))

    assert restored.model_dump(mode="json") == filled.model_dump(mode="json")
    track = restored.model_dump(mode="json", by_alias=True)["apply_track"][0]
    assert track["type_condition"] == condition


def test_points_exclusive_group_survives_save_and_read() -> None:
    """배점 중복 묶음도 칸이 컬럼에 없어 payload_json으로 저장된다(396)."""
    result = _load(SAMPLES[0])
    data = result.model_dump(mode="json", by_alias=True)
    data["rule"][0]["points_exclusive_group"] = "배점기준 ④"
    filled = ExtractionResult.model_validate(data)

    restored = build_extraction_result(_store_in_memory(build_result_rows(filled)))

    assert restored.model_dump(mode="json") == filled.model_dump(mode="json")
    assert restored.rule[0].points_exclusive_group == "배점기준 ④"


def test_notice_and_version_columns() -> None:
    result = _load(JEJU)
    version = result.notice_version[0]
    rows = build_result_rows(result)
    assert rows.notice == {
        "service_notice_id": version.notice_id,
        "agency": version.agency,
        "original_source_notice_id": version.source_notice_ids[0],
        "title": version.title,
        "source_url": version.post_url,
    }
    assert rows.notice_version["source_notice_id"] == version.source_post_key
    assert rows.notice_version["notice_date"] == version.notice_date
    assert rows.notice_revision["processing_status"] == version.processing_status


def test_document_status_from_parse_key() -> None:
    result = _load(JEJU)
    document = result.document[0].model_copy(update={"parse_result_s3_key": "parsed/a/b.json"})
    row = build_object_row(DOCUMENT_SPEC, document)
    assert row.values["payload_json"]["parse_result_s3_key"] == "parsed/a/b.json"
    assert row.values["content_hash"] == document.content_hash
    rows = build_result_rows(result.model_copy(update={"document": [document]}))
    assert rows.documents[0].values["processing_status"] == DOCUMENT_PARSED


def test_floor_plan_house_type_key_survives_read_and_save() -> None:
    """적재 단계가 문서 payload_json에 쓴 주택형 키(799)를 되읽고, 다시 저장해도 남긴다(809)."""
    stored = _store_in_memory(build_result_rows(_load(JEJU)))
    stored.documents[0]["payload_json"]["house_type_key"] = "25A"

    restored = build_extraction_result(stored)

    assert restored.document[0].house_type_key == "25A"
    row = build_object_row(DOCUMENT_SPEC, restored.document[0])
    assert row.values["payload_json"]["house_type_key"] == "25A"


def test_clause_locator_goes_to_locator_json() -> None:
    result = _load(JEJU)
    row = build_object_row(CLAUSE_SPEC, result.clause[0])
    clause = result.clause[0]
    assert row.values["source_text"] == clause.text
    assert "page_index" not in row.values["payload_json"]
    assert row.refs["document_id"] == ("document", clause.document_id)


def test_schedule_splits_date_and_time() -> None:
    result = _load(JEJU)
    item = result.schedule_item[0].model_copy(
        update={
            "date_status": DateStatus.FIXED,
            "starts_at": datetime(2026, 10, 15, 10, 0),
            "ends_at": datetime(2026, 10, 17, 8, 0, tzinfo=UTC),
        }
    )
    row = build_object_row(OBJECT_SPECS_BY_NAME["schedule_item"], item)
    assert (row.values["date_value"], row.values["time_value"]) == (date(2026, 10, 15), time(10))
    # UTC 08:00 = 한국 17:00
    assert row.values["end_date_value"] == date(2026, 10, 17)
    assert row.values["end_time_value"] == time(17)
    date_only = item.model_copy(update={"starts_at": date(2026, 10, 15), "ends_at": None})
    row = build_object_row(OBJECT_SPECS_BY_NAME["schedule_item"], date_only)
    assert (row.values["time_value"], row.values["end_date_value"]) == (None, None)
    undated = item.model_copy(update={"starts_at": None, "ends_at": None})
    row = build_object_row(OBJECT_SPECS_BY_NAME["schedule_item"], undated)
    assert row.values["date_value"] is None


def test_none_lists_stored_as_empty_arrays() -> None:
    result = _load(JEJU)
    requirement = result.doc_requirement[0].model_copy(update={"supports_rule_ids": None})
    row = build_object_row(OBJECT_SPECS_BY_NAME["doc_requirement"], requirement)
    assert row.values["supports_rule_ids_json"] == []


def test_change_summary_has_no_leftover_fields() -> None:
    result = _load(JEJU)
    version = result.notice_version[0]
    summary = {
        "change_summary_id": "CS-1",
        "notice_id": version.notice_id,
        "from_version_id": "NV-OLD-1",
        "to_version_id": version.notice_version_id,
        "from_rule_revision": 0,
        "to_rule_revision": 0,
        "status": "NOT_COMPUTED",
    }
    full = ExtractionResult.model_validate(
        {**result.model_dump(mode="json"), "change_summary": [summary]}
    )
    row = build_result_rows(full).change_summaries[0]
    assert row.spec is CHANGE_SUMMARY_SPEC
    assert "payload_json" not in row.values
    assert row.refs["from_notice_version_id"] == ("notice_version", "NV-OLD-1")
    assert row.values["items_json"] == []


def test_mixed_revision_is_rejected() -> None:
    result = _load(JEJU)
    rule = result.rule[0].model_copy(update={"rule_revision": 1})
    with pytest.raises(RowBuildError, match="차수"):
        build_result_rows(result.model_copy(update={"rule": [rule, *result.rule[1:]]}))


def test_clause_from_earlier_revision_is_allowed() -> None:
    result = _load(JEJU)
    version = result.notice_version[0].model_copy(update={"rule_revision": 1})
    bumped = {
        name: [obj.model_copy(update={"rule_revision": 1}) for obj in getattr(result, name)]
        for name in (*SUPPORTING_OBJECTS, *OBJECT_SPECS_BY_NAME, "house")
        if getattr(result, name) and hasattr(getattr(result, name)[0], "rule_revision")
    }
    rows = build_result_rows(result.model_copy(update={"notice_version": [version], **bumped}))
    assert rows.rule_revision == 1


def test_schedule_extra_fields_stay_in_payload() -> None:
    item = (
        _load(JEJU)
        .schedule_item[0]
        .model_copy(
            update={
                "time_qualifier": TimeQualifier.AFTER,
                "source_text": "추후 공지",
                "condition": "대상자만",
            }
        )
    )
    row = build_object_row(OBJECT_SPECS_BY_NAME["schedule_item"], item)

    payload = row.values["payload_json"]
    assert payload["time_qualifier"] == "AFTER"
    assert (payload["source_text"], payload["condition"]) == ("추후 공지", "대상자만")

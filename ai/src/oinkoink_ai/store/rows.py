"""추출 결과(`ExtractionResult`) ↔ housing 테이블 행 변환. DB 없이 도는 순수 함수다.

- 저장: `build_result_rows`가 테이블별 행을 만들고, `notice_store`가 순서대로 넣는다.
- 되읽기: `notice_store`가 읽은 DB 행을 `build_extraction_result`가 계약 모양으로 되돌린다.

행 나누기 규칙(ERD v0.1 + 228 추가분):
- 일반 컬럼으로 뺀 칸은 `payload_json`에 다시 넣지 않는다(테이블마다 `payload_remainder` CHECK).
- 표 객체(경로·모집단위·규칙 …)의 `evidence_clause_ids`는 `evidence_link` 행으로 푼다. 순서는
  넣은 순서(evidence_link_id)로 보존한다.
- JSON 안에 들어가는 객체(주택 `houses_json`, 보조 객체 `supporting_objects_json`)는 근거까지
  객체 그대로 둔다.
- 객체 사이 참조(경로·모집단위·일정·문서)는 DB에서 내부 BIGINT로 잇는다. 여기서는 계약 id로
  들고 있고, 저장할 때 내부 id로 바꾼다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, time
from typing import Any
from zoneinfo import ZoneInfo

from pydantic import BaseModel

from oinkoink_ai.schema.codes import EvidenceRole, ProcessingStatus
from oinkoink_ai.schema.result import ExtractionResult

KST = ZoneInfo("Asia/Seoul")

# evidence_link.role. 추출 객체는 역할 없이 evidence_clause_ids만 내서 일반 참조로 넣는다(D3)
EVIDENCE_ROLE = EvidenceRole.REFERENCE
# notice_document.processing_status. 계약 document에는 처리 상태 칸이 없다(D4)
DOCUMENT_COLLECTED = "COLLECTED"
DOCUMENT_PARSED = "PARSED"
# 공개할 수 있는 차수 처리 결과(activate_notice_revision과 같은 규칙)
PUBLISHABLE_STATUSES = frozenset({ProcessingStatus.COMPLETE, ProcessingStatus.PARTIALLY_UNRESOLVED})

# 별도 테이블이 없는 보조 객체. notice_revision.supporting_objects_json의 루트가 된다
SUPPORTING_OBJECTS = (
    "recruit_group",
    "selection_method",
    "household_scope",
    "lookup_table",
    "conversion_rule",
)

# clause의 위치 칸 → source_evidence.locator_json
_LOCATOR_KEYS = (
    "locator_kind",
    "page_index",
    "printed_page",
    "bbox",
    "table_index",
    "sheet_name",
    "row_index",
    "row_coord_source",
)
_EXTRACTED_IMPLICIT = ("notice_version_id", "rule_revision", "evidence_clause_ids")


class RowBuildError(ValueError):
    """추출 결과를 행으로 바꿀 수 없다(버전·차수가 섞임, 참조 대상 없음 등)."""


@dataclass(frozen=True)
class TableSpec:
    """계약 객체 1종 ↔ 테이블 1개의 칸 대응."""

    object_name: str  # 계약 객체 이름. evidence_link.owner_kind로도 쓴다
    table: str
    pk_column: str  # 내부 BIGINT 기본키
    id_key: str  # 계약 id 칸
    source_id_column: str  # 계약 id를 보존하는 컬럼
    columns: tuple[str, ...] = ()  # 계약 칸과 이름이 같은 일반 컬럼
    renamed: Mapping[str, str] = field(default_factory=dict)  # 계약 칸 → 다른 이름의 컬럼
    json_columns: frozenset[str] = frozenset()  # jsonb 컬럼(payload_json 제외)
    refs: Mapping[str, tuple[str, str]] = field(default_factory=dict)  # 계약 칸 → (컬럼, 객체)
    empty_as_none: frozenset[str] = frozenset()  # 계약 None ↔ DB 빈 배열
    datetime_columns: Mapping[str, tuple[str, str]] = field(default_factory=dict)  # → (날짜, 시각)
    implicit_keys: tuple[str, ...] = _EXTRACTED_IMPLICIT  # 행 밖(차수·근거 연결)에서 채우는 칸
    has_payload: bool = True
    has_evidence: bool = True


def _ref(column: str, object_name: str) -> tuple[str, str]:
    return column, object_name


# 표 객체. 저장 순서(참조 대상이 먼저)다
OBJECT_SPECS: tuple[TableSpec, ...] = (
    TableSpec(
        object_name="apply_track",
        table="housing_application_category",
        pk_column="apply_track_id",
        id_key="apply_track_id",
        source_id_column="source_apply_track_id",
        columns=(
            "natural_key",
            "source_label",
            "applicant_type",
            "supply_class",
            "criteria_group",
            "apply_unit",
        ),
    ),
    TableSpec(
        object_name="recruit_unit",
        table="recruitment_unit",
        pk_column="recruit_unit_id",
        id_key="recruit_unit_id",
        source_id_column="source_recruit_unit_id",
        columns=("natural_key", "name", "unit_kind", "criteria_group"),
        json_columns=frozenset({"houses_json"}),
    ),
    TableSpec(
        object_name="supply_allocation",
        table="supply_allocation",
        pk_column="supply_allocation_id",
        id_key="supply_allocation_id",
        source_id_column="source_supply_allocation_id",
        columns=("natural_key", "house_type", "units", "waitlist_units"),
        refs={
            "apply_track_id": _ref("apply_track_id", "apply_track"),
            "recruit_unit_id": _ref("recruit_unit_id", "recruit_unit"),
        },
    ),
    TableSpec(
        object_name="rule",
        table="assessment_rule",
        pk_column="rule_id",
        id_key="rule_id",
        source_id_column="source_rule_id",
        columns=("natural_key", "validation_status", "certainty"),
        renamed={"condition": "condition_json"},
        json_columns=frozenset({"condition_json"}),
        refs={"apply_track_id": _ref("apply_track_id", "apply_track")},
    ),
    TableSpec(
        object_name="doc_requirement",
        table="document_requirement",
        pk_column="doc_requirement_id",
        id_key="doc_requirement_id",
        source_id_column="source_doc_requirement_id",
        columns=("natural_key", "name"),
        renamed={
            "doc_stage": "stage",
            "condition": "required_if_json",
            "supports_rule_ids": "supports_rule_ids_json",
        },
        json_columns=frozenset({"required_if_json", "supports_rule_ids_json"}),
        refs={"apply_track_id": _ref("apply_track_id", "apply_track")},
        empty_as_none=frozenset({"supports_rule_ids_json"}),
    ),
    TableSpec(
        object_name="schedule_item",
        table="notice_schedule",
        pk_column="schedule_item_id",
        id_key="schedule_item_id",
        source_id_column="source_schedule_item_id",
        columns=("natural_key", "event", "date_status"),
        refs={"apply_track_id": _ref("apply_track_id", "apply_track")},
        datetime_columns={
            "starts_at": ("date_value", "time_value"),
            "ends_at": ("end_date_value", "end_time_value"),
        },
    ),
    TableSpec(
        object_name="rent_condition",
        table="rental_terms",
        pk_column="rent_condition_id",
        id_key="rent_condition_id",
        source_id_column="source_rent_condition_id",
        columns=("natural_key",),
        renamed={"house_id": "source_house_id", "applies_if": "applies_if_json"},
        json_columns=frozenset({"applies_if_json"}),
        refs={
            "recruit_unit_id": _ref("recruit_unit_id", "recruit_unit"),
            "apply_track_id": _ref("apply_track_id", "apply_track"),
        },
    ),
    TableSpec(
        object_name="notice_action",
        table="procedure_guidance",
        pk_column="notice_action_id",
        id_key="notice_action_id",
        source_id_column="source_notice_action_id",
        columns=("natural_key", "apply_status", "method_text", "action_kind", "source_label"),
        refs={
            "apply_track_id": _ref("apply_track_id", "apply_track"),
            "deadline_schedule_item_id": _ref("deadline_schedule_item_id", "schedule_item"),
        },
    ),
    TableSpec(
        object_name="duplicate_restriction",
        table="multiple_housing_applications_restriction",
        pk_column="duplicate_restriction_id",
        id_key="duplicate_restriction_id",
        source_id_column="source_duplicate_restriction_id",
        columns=("natural_key", "compare_basis"),
        renamed={
            "restriction_codes": "restriction_codes_json",
            "same_type_product_keys": "same_type_supply_keys_json",
        },
        json_columns=frozenset({"restriction_codes_json", "same_type_supply_keys_json"}),
        empty_as_none=frozenset({"same_type_supply_keys_json"}),
    ),
)
OBJECT_SPECS_BY_NAME = {spec.object_name: spec for spec in OBJECT_SPECS}

DOCUMENT_SPEC = TableSpec(
    object_name="document",
    table="notice_document",
    pk_column="document_id",
    id_key="document_id",
    source_id_column="source_document_id",
    columns=("document_kind", "file_format", "source_url", "s3_key", "content_hash"),
    implicit_keys=("notice_version_id",),
    has_evidence=False,
)
CLAUSE_SPEC = TableSpec(
    object_name="clause",
    table="source_evidence",
    pk_column="clause_id",
    id_key="clause_id",
    source_id_column="source_clause_id",
    columns=("text_hash", "clause_kind"),
    renamed={"text": "source_text"},
    refs={"document_id": _ref("document_id", "document")},
    # 위치 칸은 locator_json, rule_revision은 "처음 생긴 차수"라 저장 쪽이 채운다
    implicit_keys=("rule_revision", *_LOCATOR_KEYS),
    has_evidence=False,
)
CHANGE_SUMMARY_SPEC = TableSpec(
    object_name="change_summary",
    table="change_summary",
    pk_column="change_summary_id",
    id_key="change_summary_id",
    source_id_column="source_change_summary_id",
    columns=("from_rule_revision", "to_rule_revision", "status", "changed_clause_count"),
    renamed={
        "counts": "counts_json",
        "items": "items_json",
        "excluded_noise": "excluded_noise_json",
    },
    json_columns=frozenset({"counts_json", "items_json", "excluded_noise_json"}),
    refs={
        "notice_id": _ref("notice_id", "notice"),
        "from_version_id": _ref("from_notice_version_id", "notice_version"),
        "to_version_id": _ref("to_notice_version_id", "notice_version"),
    },
    implicit_keys=(),
    has_payload=False,
    has_evidence=False,
)

# notice_version 계약 칸 중 행 밖에서 채우는 것: 공고(notice), 현재 판본 포인터,
# 차수(notice_revision)
_VERSION_OUTSIDE_KEYS = (
    "notice_version_id",
    "notice_id",
    "agency",
    "is_current",
    "previous_version_id",
    "source_post_key",
    "processing_status",
    "processing_failure_detail",
    "rule_revision",
)
_VERSION_COLUMNS = (
    "version_no",
    "notice_date",
    "notice_date_certainty",
    "schema_version",
    "collect_status",
    "post_status",
    "post_snapshot_hash",
)


@dataclass
class ObjectRow:
    """테이블 1행. 참조는 계약 id로 들고 있고 저장할 때 내부 id로 바꾼다."""

    spec: TableSpec
    source_id: str
    values: dict[str, Any]  # 컬럼 → 값(참조 컬럼 제외). jsonb 컬럼은 파이썬 dict·list
    refs: dict[str, tuple[str, str | None]]  # 컬럼 → (참조 객체, 계약 id)
    evidence_clause_ids: list[str]


@dataclass
class ResultRows:
    """공고 버전 1개 × 차수 1개를 저장할 행 전부. 저장 순서대로 들고 있다."""

    notice: dict[str, Any]
    notice_version: dict[str, Any]
    source_notice_version_id: str
    previous_version_id: str | None  # 계약 id
    is_current: bool
    rule_revision: int
    notice_revision: dict[str, Any]
    documents: list[ObjectRow]
    clauses: list[ObjectRow]
    objects: list[ObjectRow]  # OBJECT_SPECS 순서
    change_summaries: list[ObjectRow]


def build_result_rows(result: ExtractionResult) -> ResultRows:
    """추출 결과 1개를 테이블별 행으로 바꾼다. 버전·차수가 섞여 있으면 `RowBuildError`."""
    version = result.notice_version[0]
    version_id = version.notice_version_id
    revision = version.rule_revision
    _check_same_version(result, version_id, revision)

    py = version.model_dump(mode="python", by_alias=True)
    js = version.model_dump(mode="json", by_alias=True)
    notice = {
        "service_notice_id": version.notice_id,
        "agency": str(version.agency),
        "original_source_notice_id": version.source_notice_ids[0],
        "title": version.title,
        "source_url": version.post_url,
    }
    notice_version = {key: py[key] for key in _VERSION_COLUMNS}
    notice_version["source_notice_id"] = version.source_post_key
    notice_version["payload_json"] = _payload(js, (*_VERSION_OUTSIDE_KEYS, *_VERSION_COLUMNS))
    notice_revision = {
        "processing_status": str(version.processing_status),
        "processing_failure_detail": py["processing_failure_detail"],
        "supporting_objects_json": {
            name: [_dump_json(obj) for obj in getattr(result, name)]
            for name in SUPPORTING_OBJECTS
            if getattr(result, name)
        },
    }

    documents = []
    for document in result.document:
        row = build_object_row(DOCUMENT_SPEC, document)
        row.values["processing_status"] = (
            DOCUMENT_PARSED if document.parse_result_s3_key else DOCUMENT_COLLECTED
        )
        documents.append(row)

    clauses = []
    for clause in result.clause:
        row = build_object_row(CLAUSE_SPEC, clause)
        clause_js = _dump_json(clause)
        row.values["locator_json"] = {
            key: clause_js[key] for key in _LOCATOR_KEYS if clause_js.get(key) is not None
        }
        clauses.append(row)

    houses_by_unit: dict[str, list[dict[str, Any]]] = {}
    unit_ids = {unit.recruit_unit_id for unit in result.recruit_unit}
    for house in result.house:
        if house.recruit_unit_id not in unit_ids:
            raise RowBuildError(f"주택 {house.house_id}의 모집단위가 없습니다")
        houses_by_unit.setdefault(house.recruit_unit_id, []).append(_dump_json(house))

    objects = []
    for spec in OBJECT_SPECS:
        for obj in getattr(result, spec.object_name):
            row = build_object_row(spec, obj)
            if spec.object_name == "recruit_unit":
                row.values["houses_json"] = houses_by_unit.get(row.source_id, [])
            objects.append(row)

    return ResultRows(
        notice=notice,
        notice_version=notice_version,
        source_notice_version_id=version_id,
        previous_version_id=version.previous_version_id,
        is_current=version.is_current,
        rule_revision=revision,
        notice_revision=notice_revision,
        documents=documents,
        clauses=clauses,
        objects=objects,
        change_summaries=[build_object_row(CHANGE_SUMMARY_SPEC, s) for s in result.change_summary],
    )


def build_object_row(spec: TableSpec, obj: BaseModel) -> ObjectRow:
    """계약 객체 1개 → 행 1개. 컬럼·참조로 뺀 칸을 뺀 나머지가 payload_json이다."""
    py = obj.model_dump(mode="python", by_alias=True)
    js = obj.model_dump(mode="json", by_alias=True)
    values: dict[str, Any] = {}
    for key in spec.columns:
        values[key] = js[key] if key in spec.json_columns else _scalar(py[key])
    for key, column in spec.renamed.items():
        value = js[key] if column in spec.json_columns else _scalar(py[key])
        if column in spec.empty_as_none and value is None:
            value = []
        values[column] = value
    for key, (date_column, time_column) in spec.datetime_columns.items():
        values[date_column], values[time_column] = _split_datetime(py[key])
    refs = {column: (target, py[key]) for key, (column, target) in spec.refs.items()}

    used = (
        spec.id_key,
        *spec.implicit_keys,
        *spec.columns,
        *spec.renamed,
        *spec.refs,
        *spec.datetime_columns,
    )
    rest = _payload(js, used)
    if spec.has_payload:
        values["payload_json"] = rest
    elif rest:
        raise RowBuildError(f"{spec.table}에 둘 곳이 없는 칸: {sorted(rest)}")
    evidence = list(py.get("evidence_clause_ids") or []) if spec.has_evidence else []
    return ObjectRow(spec, py[spec.id_key], values, refs, evidence)


# ---- 되읽기 ----


@dataclass
class StoredRevision:
    """DB에서 읽은 공고 버전 1개 × 차수 1개. 행은 dict(컬럼 → 값), 넣은 순서대로다.

    `source_ids`는 참조를 계약 id로 되돌리는 표다: 객체 이름 → {내부 id: 계약 id}.
    `evidence`는 (owner_kind, 계약 id) → 조항 계약 id 목록이다.
    """

    notice: dict[str, Any]
    notice_version: dict[str, Any]
    previous_version_id: str | None
    is_current: bool
    notice_revision: dict[str, Any]
    documents: list[dict[str, Any]]
    clauses: list[dict[str, Any]]
    objects: dict[str, list[dict[str, Any]]]
    change_summaries: list[dict[str, Any]]
    source_ids: dict[str, dict[int, str]]
    evidence: dict[tuple[str, str], list[str]]


def build_extraction_result(stored: StoredRevision) -> ExtractionResult:
    """DB 행을 계약 모양으로 되돌려 `ExtractionResult`로 검증한다."""
    version_row = stored.notice_version
    version_id = version_row["source_notice_version_id"]
    revision = stored.notice_revision["rule_revision"]

    version = dict(version_row["payload_json"])
    for key in _VERSION_COLUMNS:
        version[key] = version_row[key]
    version.update(
        notice_version_id=version_id,
        notice_id=stored.notice["service_notice_id"],
        agency=stored.notice["agency"],
        is_current=stored.is_current,
        previous_version_id=stored.previous_version_id,
        source_post_key=version_row["source_notice_id"],
        processing_status=stored.notice_revision["processing_status"],
        processing_failure_detail=stored.notice_revision["processing_failure_detail"],
        rule_revision=revision,
    )

    data: dict[str, Any] = {"notice_version": [version]}
    data.update(stored.notice_revision["supporting_objects_json"])
    data["document"] = [
        build_object_dict(DOCUMENT_SPEC, row, stored, version_id, None) for row in stored.documents
    ]
    clauses = []
    for row in stored.clauses:
        clause = build_object_dict(CLAUSE_SPEC, row, stored, version_id, None)
        clause.update(row["locator_json"])
        clause["rule_revision"] = row["rule_revision"]
        clauses.append(clause)
    data["clause"] = clauses
    houses: list[dict[str, Any]] = []
    for spec in OBJECT_SPECS:
        rows = stored.objects.get(spec.object_name, [])
        data[spec.object_name] = [
            build_object_dict(spec, row, stored, version_id, revision) for row in rows
        ]
        if spec.object_name == "recruit_unit":
            houses.extend(house for row in rows for house in row["houses_json"])
    data["house"] = houses
    data["change_summary"] = [
        build_object_dict(CHANGE_SUMMARY_SPEC, row, stored, version_id, None)
        for row in stored.change_summaries
    ]
    return ExtractionResult.model_validate(data)


def build_object_dict(
    spec: TableSpec,
    row: Mapping[str, Any],
    stored: StoredRevision,
    notice_version_id: str,
    rule_revision: int | None,
) -> dict[str, Any]:
    """DB 행 1개 → 계약 dict 1개(`build_object_row`의 반대)."""
    obj = dict(row["payload_json"]) if spec.has_payload else {}
    source_id = row[spec.source_id_column]
    obj[spec.id_key] = source_id
    if "notice_version_id" in spec.implicit_keys:
        obj["notice_version_id"] = notice_version_id
    if rule_revision is not None and "rule_revision" in spec.implicit_keys:
        obj["rule_revision"] = rule_revision
    for key in spec.columns:
        obj[key] = row[key]
    for key, column in spec.renamed.items():
        value = row[column]
        if column in spec.empty_as_none and value == []:
            value = None
        obj[key] = value
    for key, (date_column, time_column) in spec.datetime_columns.items():
        obj[key] = _join_datetime(row[date_column], row[time_column])
    for key, (column, target) in spec.refs.items():
        internal_id = row[column]
        obj[key] = None if internal_id is None else stored.source_ids[target][internal_id]
    if spec.has_evidence:
        obj["evidence_clause_ids"] = stored.evidence.get((spec.object_name, source_id), [])
    return obj


# ---- 내부 ----


def _check_same_version(result: ExtractionResult, version_id: str, revision: int) -> None:
    """한 결과의 객체는 모두 같은 공고 버전·차수여야 한다(차수 단위 적재)."""
    for name in (*SUPPORTING_OBJECTS, *OBJECT_SPECS_BY_NAME, "house", "document", "clause"):
        for obj in getattr(result, name):
            obj_version = getattr(obj, "notice_version_id", version_id)
            if obj_version != version_id:
                raise RowBuildError(f"{name}의 공고 버전이 다릅니다: {obj_version}")
            if name == "clause":
                continue  # 조항 차수는 "처음 생긴 차수"라 현재 차수보다 작을 수 있다
            obj_revision = getattr(obj, "rule_revision", revision)
            if obj_revision != revision:
                raise RowBuildError(f"{name}의 차수가 다릅니다: {obj_revision} ≠ {revision}")


def _dump_json(obj: BaseModel) -> dict[str, Any]:
    return obj.model_dump(mode="json", by_alias=True)


def _payload(js: Mapping[str, Any], used: Sequence[str]) -> dict[str, Any]:
    """컬럼으로 뺀 칸과 빈 칸(None)을 뺀 나머지. 빈 칸은 되읽을 때 모델 기본값이 채운다."""
    skip = set(used)
    return {key: value for key, value in js.items() if key not in skip and value is not None}


def _scalar(value: Any) -> Any:
    """StrEnum은 문자열로. 날짜·숫자는 그대로 둔다(psycopg가 타입을 맞춘다)."""
    return str(value) if isinstance(value, str) else value


def _split_datetime(value: date | datetime | None) -> tuple[date | None, time | None]:
    """날짜만 있으면 (날짜, None). 시각이 있으면 한국 시간 벽시계로 나눈다.

    기관 일정은 한국 시간이다. 시간대 없는 시각도 한국 시간으로 본다.
    컬럼이 time(0)이라 초는 버린다.
    """
    if value is None:
        return None, None
    if not isinstance(value, datetime):
        return value, None
    if value.tzinfo is not None:
        value = value.astimezone(KST)
    return value.date(), value.time().replace(second=0, microsecond=0, tzinfo=None)


def _join_datetime(day: date | None, at: time | None) -> date | datetime | None:
    """`_split_datetime`의 반대. 시각이 있으면 한국 시간(+09:00)을 붙인다."""
    if day is None:
        return None
    return day if at is None else datetime.combine(day, at, tzinfo=KST)

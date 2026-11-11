"""공고 버전 1개 × 차수 1개를 housing 테이블에 저장하고 되읽는다.

저장 순서(트랜잭션 1개, 중간에 실패하면 아무 행도 남지 않는다):
공고 → 공고 버전 → 차수(notice_revision) → 문서 → 조항 → 표 객체(rows.OBJECT_SPECS 순서)
→ 근거 연결 → 공개(activate_notice_revision) → 정정 요약 → 현재 판본 포인터.

공개한 차수의 행은 DB 트리거가 추가·수정·삭제를 막는다. 같은 원문을 다시 추출하면 새 차수로
저장하고, 이전 차수·이전 버전은 그대로 둔다. 조항은 "처음 생긴 차수"에만 넣고 다음 차수는
같은 조항을 근거로 다시 가리킨다.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from oinkoink_ai.schema.models import Document
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.rows import (
    CHANGE_SUMMARY_SPEC,
    CLAUSE_SPEC,
    DOCUMENT_COLLECTED,
    DOCUMENT_SPEC,
    EVIDENCE_ROLE,
    OBJECT_SPECS,
    PUBLISHABLE_STATUSES,
    ObjectRow,
    ResultRows,
    StoredRevision,
    TableSpec,
    build_extraction_result,
    build_object_row,
    build_result_rows,
)


class NoticeStoreError(ValueError):
    """DB에 이미 있는 행과 맞지 않아 저장할 수 없다(같은 id에 다른 원문, 없는 이전 버전 등)."""


class NoticeRevisionNotFoundError(LookupError):
    """그 공고 버전·차수가 없다."""


@dataclass(frozen=True)
class SavedRevision:
    notice_id: int  # 내부 BIGINT
    notice_version_id: int  # 내부 BIGINT
    rule_revision: int
    published: bool


def save_notice_revision(
    conn: psycopg.Connection, result: ExtractionResult, *, publish: bool = True
) -> SavedRevision:
    """추출 결과 1개를 차수 1개로 저장한다. 처리 결과가 COMPLETE·PARTIALLY_UNRESOLVED이고
    `publish`면 공개해 이 버전의 현재 차수로 만든다. FAILED 차수는 저장만 한다.
    """
    rows = build_result_rows(result)
    with conn.transaction(), conn.cursor(row_factory=dict_row) as cur:
        notice_id = _save_notice(cur, rows)
        version_id = _save_notice_version(cur, rows, notice_id)
        _insert_revision(cur, rows, version_id)

        ids: dict[tuple[str, str], int] = {}
        for row in rows.documents:
            ids[("document", row.source_id)] = _save_document(cur, row, version_id)
        clause_ids = _save_clauses(cur, rows, version_id, ids)
        for row in rows.objects:
            ids[(row.spec.object_name, row.source_id)] = _insert_object(
                cur, row, version_id, rows.rule_revision, ids
            )
        _insert_evidence_links(cur, rows.objects, version_id, rows.rule_revision, clause_ids)
        cur.execute(
            "SELECT housing.link_recruitment_unit_regions(%s, %s)",
            (version_id, rows.rule_revision),
        )

        status = rows.notice_revision["processing_status"]
        published = publish and status in PUBLISHABLE_STATUSES
        if published:
            cur.execute("SELECT activate_notice_revision(%s, %s)", (version_id, rows.rule_revision))
        for row in rows.change_summaries:
            _insert_change_summary(cur, row, notice_id)
        if rows.is_current:
            cur.execute(
                "UPDATE notice SET current_notice_version_id = %s WHERE notice_id = %s",
                (version_id, notice_id),
            )
    return SavedRevision(notice_id, version_id, rows.rule_revision, published)


def get_extraction_result(
    conn: psycopg.Connection,
    notice_version_id: str,
    rule_revision: int | None = None,
    *,
    with_sources: bool = True,
) -> ExtractionResult:
    """저장한 차수를 추출 결과로 되읽는다. 차수를 안 주면 공개된 현재 차수다.

    없으면 `NoticeRevisionNotFoundError`. 문서는 버전 단위라 이후 차수에서 더한 문서도 함께 나온다.
    `with_sources=False`면 문서·조항을 읽지 않는다(판정용, -364). 객체의 근거 조항 id는 그대로다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT v.*, n.service_notice_id, n.agency, n.current_notice_version_id,
                   pv.source_notice_version_id AS previous_source_version_id
            FROM notice_version v
            JOIN notice n ON n.notice_id = v.notice_id
            LEFT JOIN notice_version pv ON pv.notice_version_id = v.previous_version_id
            WHERE v.source_notice_version_id = %s
            """,
            (notice_version_id,),
        )
        version = cur.fetchone()
        if version is None:
            raise NoticeRevisionNotFoundError(f"공고 버전 {notice_version_id}")
        revision = version["rule_revision"] if rule_revision is None else rule_revision
        if revision is None:
            raise NoticeRevisionNotFoundError(f"{notice_version_id}에 공개한 차수가 없습니다")
        internal_id = version["notice_version_id"]
        cur.execute(
            "SELECT * FROM notice_revision WHERE notice_version_id = %s AND rule_revision = %s",
            (internal_id, revision),
        )
        revision_row = cur.fetchone()
        if revision_row is None:
            raise NoticeRevisionNotFoundError(f"{notice_version_id} 차수 {revision}")

        source_ids: dict[str, dict[int, str]] = {
            "notice": {version["notice_id"]: version["service_notice_id"]},
            "notice_version": {internal_id: notice_version_id},
        }
        documents, clauses = [], []
        if with_sources:
            documents = _select_rows(cur, DOCUMENT_SPEC, internal_id, None, source_ids)
            clauses = _select_rows(
                cur, CLAUSE_SPEC, internal_id, None, source_ids, max_revision=revision
            )
        objects = {
            spec.object_name: _select_rows(cur, spec, internal_id, revision, source_ids)
            for spec in OBJECT_SPECS
        }
        cur.execute(
            """
            SELECT l.owner_kind, l.source_owner_id, c.source_clause_id
            FROM evidence_link l JOIN source_evidence c ON c.clause_id = l.clause_id
            WHERE l.notice_version_id = %s AND l.rule_revision = %s
            ORDER BY l.evidence_link_id
            """,
            (internal_id, revision),
        )
        evidence: dict[tuple[str, str], list[str]] = {}
        for link in cur.fetchall():
            key = (link["owner_kind"], link["source_owner_id"])
            evidence.setdefault(key, []).append(link["source_clause_id"])
        cur.execute(
            """
            SELECT s.*, f.source_notice_version_id AS from_source_version_id
            FROM change_summary s
            JOIN notice_version f ON f.notice_version_id = s.from_notice_version_id
            WHERE s.to_notice_version_id = %s AND s.to_rule_revision = %s
            ORDER BY s.change_summary_id
            """,
            (internal_id, revision),
        )
        summaries = cur.fetchall()
        for summary in summaries:
            source_ids["notice_version"][summary["from_notice_version_id"]] = summary[
                "from_source_version_id"
            ]

    stored = StoredRevision(
        notice={"service_notice_id": version["service_notice_id"], "agency": version["agency"]},
        notice_version=version,
        previous_version_id=version["previous_source_version_id"],
        is_current=version["current_notice_version_id"] == internal_id,
        notice_revision=revision_row,
        documents=documents,
        clauses=clauses,
        objects=objects,
        change_summaries=summaries,
        source_ids=source_ids,
        evidence=evidence,
    )
    return build_extraction_result(stored)


def get_latest_rule_revision(conn: psycopg.Connection, notice_version_id: str) -> int:
    """그 공고 버전에 저장한 가장 큰 차수(공개 여부·실패 차수 포함). 없으면 예외."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT max(r.rule_revision) AS revision
            FROM notice_revision r
            JOIN notice_version v ON v.notice_version_id = r.notice_version_id
            WHERE v.source_notice_version_id = %s
            """,
            (notice_version_id,),
        )
        row = cur.fetchone()
    if row is None or row["revision"] is None:
        raise NoticeRevisionNotFoundError(f"{notice_version_id}에 저장한 차수가 없습니다")
    return int(row["revision"])


def list_clause_hashes(conn: psycopg.Connection, notice_version_id: str) -> dict[str, str]:
    """그 공고 버전에 저장한 조항 {조항 id: text_hash}(모든 차수가 같이 쓴다). 없으면 빈 dict.

    재추출 결과를 저장하기 전에 조항 id를 다시 매길 때 쓴다(`clause_remap`, 683).
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT e.source_clause_id, e.text_hash
            FROM source_evidence e
            JOIN notice_version v ON v.notice_version_id = e.notice_version_id
            WHERE v.source_notice_version_id = %s
            """,
            (notice_version_id,),
        )
        return {r["source_clause_id"]: r["text_hash"] for r in cur.fetchall()}


def add_notice_documents(
    conn: psycopg.Connection, notice_version_id: str, documents: Sequence[Document]
) -> int:
    """이미 저장한 공고 버전에 파싱하지 않는 문서 행(평면도 이미지, 623)을 더하고 그 수를 낸다.

    같은 문서 id가 이미 있으면 건너뛴다. 문서 행은 차수와 무관해 공개한 버전에도 더할 수 있다
    (트리거는 원문 칸 UPDATE만 막는다). 없는 공고 버전이면 `LookupError`.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            "SELECT notice_version_id FROM notice_version WHERE source_notice_version_id = %s",
            (notice_version_id,),
        )
        found = cur.fetchone()
        if found is None:
            raise LookupError(f"공고 버전 {notice_version_id}이 없습니다")
        version_id = found["notice_version_id"]
        added = 0
        for document in documents:
            row = build_object_row(DOCUMENT_SPEC, document)
            row.values["processing_status"] = DOCUMENT_COLLECTED
            cur.execute(
                "SELECT 1 FROM notice_document"
                " WHERE notice_version_id = %s AND source_document_id = %s",
                (version_id, row.source_id),
            )
            if cur.fetchone() is not None:
                continue
            _insert_object(cur, row, version_id, None, {})
            added += 1
    return added


# ---- 저장 ----


def _save_notice(cur: psycopg.Cursor, rows: ResultRows) -> int:
    notice = rows.notice
    cur.execute(
        "SELECT notice_id, agency FROM notice WHERE service_notice_id = %s FOR UPDATE",
        (notice["service_notice_id"],),
    )
    found = cur.fetchone()
    if found is None:
        found = _insert_returning(cur, "notice", notice, "notice_id")
    elif found["agency"] != notice["agency"]:
        raise NoticeStoreError(f"공고 {notice['service_notice_id']}의 기관이 다릅니다")
    notice_id = found["notice_id"]
    # 공급 유형 매핑이 생겼으면 연결한다. 매핑 행은 운영 설정이라 여기서 만들지 않는다
    cur.execute(
        """
        UPDATE notice n SET supply_type_mapping_id = m.supply_type_mapping_id
        FROM supply_type_mapping m
        WHERE n.notice_id = %s AND n.supply_type_mapping_id IS NULL AND m.supply_type_key = %s
        """,
        (notice_id, rows.notice_version["payload_json"].get("product_key")),
    )
    return notice_id


def _save_notice_version(cur: psycopg.Cursor, rows: ResultRows, notice_id: int) -> int:
    previous_id = None
    if rows.previous_version_id is not None:
        cur.execute(
            "SELECT notice_version_id FROM notice_version"
            " WHERE source_notice_version_id = %s AND notice_id = %s",
            (rows.previous_version_id, notice_id),
        )
        previous = cur.fetchone()
        if previous is None:
            raise NoticeStoreError(f"이전 공고 버전 {rows.previous_version_id}이 없습니다")
        previous_id = previous["notice_version_id"]

    cur.execute(
        "SELECT notice_version_id, notice_id, version_no, previous_version_id"
        " FROM notice_version WHERE source_notice_version_id = %s FOR UPDATE",
        (rows.source_notice_version_id,),
    )
    found = cur.fetchone()
    values = _adapt_all(rows.notice_version, {"payload_json"})
    if found is None:
        values.update(
            notice_id=notice_id,
            previous_version_id=previous_id,
            source_notice_version_id=rows.source_notice_version_id,
        )
        return _insert_returning(cur, "notice_version", values, "notice_version_id")[
            "notice_version_id"
        ]

    if (found["notice_id"], found["version_no"], found["previous_version_id"]) != (
        notice_id,
        values["version_no"],
        previous_id,
    ):
        raise NoticeStoreError(f"공고 버전 {rows.source_notice_version_id}의 소속·순서가 다릅니다")
    # 같은 판본의 재처리: 수집·게시 상태와 나머지 칸만 최신 값으로 바꾼다.
    # 소속·순서는 트리거가 막는다
    values.pop("version_no")
    assignments = sql.SQL(", ").join(
        sql.SQL("{} = %s").format(sql.Identifier(column)) for column in values
    )
    cur.execute(
        sql.SQL("UPDATE notice_version SET {} WHERE notice_version_id = %s").format(assignments),
        [*values.values(), found["notice_version_id"]],
    )
    return found["notice_version_id"]


def _insert_revision(cur: psycopg.Cursor, rows: ResultRows, version_id: int) -> None:
    values = {
        "notice_version_id": version_id,
        "rule_revision": rows.rule_revision,
        **rows.notice_revision,
    }
    try:
        with cur.connection.transaction():
            cur.execute(
                sql.SQL(
                    "INSERT INTO notice_revision ({}, extracted_at) VALUES ({}, clock_timestamp())"
                ).format(_columns(values), _placeholders(values)),
                list(_adapt_all(values, _JSON_REVISION_COLUMNS).values()),
            )
    except psycopg.errors.UniqueViolation:
        raise NoticeStoreError(
            f"{rows.source_notice_version_id} 차수 {rows.rule_revision}은 이미 저장했습니다"
        ) from None


_JSON_REVISION_COLUMNS = frozenset({"supporting_objects_json"})


def _save_document(cur: psycopg.Cursor, row: ObjectRow, version_id: int) -> int:
    """같은 버전에 이미 있으면 그 행을 쓴다. 파일 해시가 다르면 다른 파일이라 거절한다."""
    cur.execute(
        "SELECT document_id, content_hash FROM notice_document"
        " WHERE notice_version_id = %s AND source_document_id = %s",
        (version_id, row.source_id),
    )
    found = cur.fetchone()
    if found is None:
        return _insert_object(cur, row, version_id, None, {})
    if found["content_hash"] is not None and found["content_hash"] != row.values["content_hash"]:
        raise NoticeStoreError(f"문서 {row.source_id}의 파일 해시가 다릅니다(새 판본이어야 합니다)")
    # 파싱 결과 키처럼 나중에 채워지는 칸을 반영한다(원문 식별·해시·저장 키는 트리거가 막는다)
    values = {
        "processing_status": row.values["processing_status"],
        "payload_json": Jsonb(row.values["payload_json"]),
    }
    if found["content_hash"] is None:
        values.update(content_hash=row.values["content_hash"], s3_key=row.values["s3_key"])
    assignments = sql.SQL(", ").join(
        sql.SQL("{} = %s").format(sql.Identifier(column)) for column in values
    )
    cur.execute(
        sql.SQL("UPDATE notice_document SET {} WHERE document_id = %s").format(assignments),
        [*values.values(), found["document_id"]],
    )
    return found["document_id"]


def _save_clauses(
    cur: psycopg.Cursor, rows: ResultRows, version_id: int, ids: Mapping[tuple[str, str], int]
) -> dict[str, int]:
    """이 버전의 조항 id 표(계약 id → 내부 id). 이전 차수에 있던 조항은 다시 넣지 않는다."""
    cur.execute(
        "SELECT clause_id, source_clause_id, text_hash FROM source_evidence"
        " WHERE notice_version_id = %s",
        (version_id,),
    )
    existing = {r["source_clause_id"]: r for r in cur.fetchall()}
    clause_ids = {source_id: r["clause_id"] for source_id, r in existing.items()}
    for row in rows.clauses:
        found = existing.get(row.source_id)
        if found is None:
            clause_ids[row.source_id] = _insert_object(
                cur, row, version_id, rows.rule_revision, ids
            )
        elif found["text_hash"] != row.values["text_hash"]:
            raise NoticeStoreError(f"조항 {row.source_id}의 원문이 이전 차수와 다릅니다")
    return clause_ids


def _insert_object(
    cur: psycopg.Cursor,
    row: ObjectRow,
    version_id: int,
    rule_revision: int | None,
    ids: Mapping[tuple[str, str], int],
) -> int:
    values: dict[str, Any] = {"notice_version_id": version_id}
    if rule_revision is not None:
        values["rule_revision"] = rule_revision
    values[row.spec.source_id_column] = row.source_id
    values.update(_adapt_all(row.values, _json_columns(row.spec)))
    for column, (target, source_id) in row.refs.items():
        values[column] = _resolve(ids, target, source_id, row)
    return _insert_returning(cur, row.spec.table, values, row.spec.pk_column)[row.spec.pk_column]


def _insert_evidence_links(
    cur: psycopg.Cursor,
    objects: Iterable[ObjectRow],
    version_id: int,
    rule_revision: int,
    clause_ids: Mapping[str, int],
) -> None:
    params = []
    for row in objects:
        # 같은 조항이 두 번 적혀 있으면 한 번만 잇는다(UNIQUE). 순서는 처음 나온 자리
        for source_clause_id in dict.fromkeys(row.evidence_clause_ids):
            clause_id = clause_ids.get(source_clause_id)
            if clause_id is None:
                raise NoticeStoreError(f"{row.source_id}의 근거 조항 {source_clause_id}이 없습니다")
            params.append(
                (version_id, rule_revision, row.spec.object_name, row.source_id, clause_id,
                 str(EVIDENCE_ROLE))
            )  # fmt: skip
    if params:
        cur.executemany(
            "INSERT INTO evidence_link (notice_version_id, rule_revision, owner_kind,"
            " source_owner_id, clause_id, role) VALUES (%s, %s, %s, %s, %s, %s)",
            params,
        )


def _insert_change_summary(cur: psycopg.Cursor, row: ObjectRow, notice_id: int) -> None:
    values: dict[str, Any] = {row.spec.source_id_column: row.source_id, "notice_id": notice_id}
    values.update(_adapt_all(row.values, _json_columns(row.spec)))
    for column, (target, source_id) in row.refs.items():
        if target != "notice_version":
            continue
        cur.execute(
            "SELECT notice_version_id FROM notice_version"
            " WHERE source_notice_version_id = %s AND notice_id = %s",
            (source_id, notice_id),
        )
        found = cur.fetchone()
        if found is None:
            raise NoticeStoreError(f"정정 요약 {row.source_id}의 공고 버전 {source_id}이 없습니다")
        values[column] = found["notice_version_id"]
    _insert_returning(cur, CHANGE_SUMMARY_SPEC.table, values, CHANGE_SUMMARY_SPEC.pk_column)


# ---- 되읽기 ----


def _select_rows(
    cur: psycopg.Cursor,
    spec: TableSpec,
    version_id: int,
    rule_revision: int | None,
    source_ids: dict[str, dict[int, str]],
    *,
    max_revision: int | None = None,
) -> list[dict[str, Any]]:
    """넣은 순서(내부 id)대로 읽고, 내부 id → 계약 id 표에 더한다."""
    query = sql.SQL("SELECT * FROM {} WHERE notice_version_id = %s").format(
        sql.Identifier(spec.table)
    )
    params: list[Any] = [version_id]
    if rule_revision is not None:
        query += sql.SQL(" AND rule_revision = %s")
        params.append(rule_revision)
    if max_revision is not None:
        query += sql.SQL(" AND rule_revision <= %s")
        params.append(max_revision)
    query += sql.SQL(" ORDER BY {}").format(sql.Identifier(spec.pk_column))
    cur.execute(query, params)
    rows = cur.fetchall()
    table = source_ids.setdefault(spec.object_name, {})
    for row in rows:
        table[row[spec.pk_column]] = row[spec.source_id_column]
    return rows


# ---- 공통 ----


def _insert_returning(
    cur: psycopg.Cursor, table: str, values: Mapping[str, Any], returning: str
) -> dict[str, Any]:
    cur.execute(
        sql.SQL("INSERT INTO {} ({}) VALUES ({}) RETURNING {}").format(
            sql.Identifier(table),
            _columns(values),
            _placeholders(values),
            sql.Identifier(returning),
        ),
        list(values.values()),
    )
    found = cur.fetchone()
    assert found is not None  # RETURNING은 항상 한 행
    return found


def _columns(values: Mapping[str, Any]) -> sql.Composable:
    return sql.SQL(", ").join(sql.Identifier(column) for column in values)


def _placeholders(values: Mapping[str, Any]) -> sql.Composable:
    return sql.SQL(", ").join(sql.Placeholder() for _ in values)


def _json_columns(spec: TableSpec) -> frozenset[str]:
    return spec.json_columns | {"payload_json", "locator_json"}


def _adapt_all(values: Mapping[str, Any], json_columns: Iterable[str]) -> dict[str, Any]:
    """jsonb 컬럼 값은 `Jsonb`로 감싼다(dict·list를 배열·복합 타입으로 잘못 보내지 않게)."""
    json_set = set(json_columns)
    return {
        column: Jsonb(value) if column in json_set and value is not None else value
        for column, value in values.items()
    }


def _resolve(
    ids: Mapping[tuple[str, str], int], target: str, source_id: str | None, row: ObjectRow
) -> int | None:
    if source_id is None:
        return None
    try:
        return ids[(target, source_id)]
    except KeyError:
        raise NoticeStoreError(
            f"{row.source_id}이 가리키는 {target} {source_id}이 없습니다"
        ) from None

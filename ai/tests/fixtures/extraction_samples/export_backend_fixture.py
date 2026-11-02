"""샘플 추출 JSON을 backend 테스트 픽스처 SQL로 내보낸다(S15P31A303-299).

실제 적재 코드(`save_notice_revision`)로 테스트 PostgreSQL에 넣은 뒤, 생긴 행을 적재 순서대로
`INSERT ... OVERRIDING SYSTEM VALUE`로 적는다. 공개(차수 활성화)·지역 연결·현재 버전 지정은 SQL
끝에서 DB 함수로 다시 한다. 공개한 차수에는 추출 행을 넣을 수 없기 때문이다(guard_extracted_row).

    docker run -d --name pg-test -p 15432:5432 -e POSTGRES_PASSWORD=test-only-password \\
        -e POSTGRES_DB=oinkoink_test postgres:18.6
    TEST_DATABASE_URL=postgresql://postgres:test-only-password@localhost:15432/oinkoink_test \\
        uv run python tests/fixtures/extraction_samples/export_backend_fixture.py

DB 이름은 `_test`로 끝나야 한다(housing 스키마를 지우고 마이그레이션을 다시 적용한다).
샘플이나 추출 계약이 바뀌면 다시 만든다.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row

from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.notice_store import save_notice_revision
from oinkoink_ai.store.rows import OBJECT_SPECS

ROOT = Path(__file__).parents[4]
SAMPLES = Path(__file__).parent
MIGRATIONS = sorted((ROOT / "backend/src/main/resources/db/migration").glob("V*.sql"))
OUTPUT = ROOT / "backend/src/test/resources/notice/sample-notices.sql"
# -299 완료 기준의 샘플 3건(공고 틀 3종). 구리·남양주는 판정 테스트용 작은 샘플이라 뺀다
SAMPLE_NAMES = ("jeju-youth-purchase", "happy-housing", "youth-jeonse")

# 적재 순서(참조 대상이 먼저). 지역 연결(recruitment_unit_region)은 DB 함수로 다시 만든다
TABLES = (
    "notice",
    "notice_version",
    "notice_revision",
    "notice_document",
    "source_evidence",
    *(spec.table for spec in OBJECT_SPECS),
    "evidence_link",
)
POST_TABLES = ("change_summary",)
DERIVED_TABLES = frozenset({"recruitment_unit_region"})
# 내부 id를 이 값 다음부터 쓴다. 다른 테스트 픽스처가 만드는 작은 id와 겹치지 않게 한다
ID_START = 900_000
# 끝에서 다시 채우는 칸(공개·현재 버전)
CLEARED = {
    "notice": ("current_notice_version_id",),
    "notice_version": ("rule_revision",),
    "notice_revision": ("published_at",),
}


def main() -> None:
    url = os.environ.get("TEST_DATABASE_URL")
    if not url or not conninfo_to_dict(url).get("dbname", "").endswith("_test"):
        sys.exit("TEST_DATABASE_URL(이름이 _test로 끝나는 DB)이 필요하다")
    with psycopg.connect(url, autocommit=True, options="-c search_path=housing,public") as conn:
        conn.execute("DROP SCHEMA IF EXISTS housing CASCADE")
        for migration in MIGRATIONS:
            conn.execute(migration.read_text(encoding="utf-8"))
        for table in TABLES + POST_TABLES:
            for column in _identity_columns(conn, table):
                conn.execute(
                    "SELECT setval(pg_get_serial_sequence(%s, %s), %s)",
                    (f"housing.{table}", column, ID_START),
                )
        before = _row_counts(conn)
        saved = []
        for name in SAMPLE_NAMES:
            path = SAMPLES / f"{name}.json"
            result = ExtractionResult.model_validate(json.loads(path.read_text(encoding="utf-8")))
            with conn.transaction():
                saved.append(save_notice_revision(conn, result))
        lines = _export(conn, before, saved)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUTPUT.relative_to(ROOT)}: {len(lines)}줄")


def _row_counts(conn: psycopg.Connection) -> dict[str, int]:
    tables = conn.execute(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'housing' ORDER BY tablename"
    ).fetchall()
    return {
        name: conn.execute(
            sql.SQL("SELECT count(*) FROM housing.{}").format(sql.Identifier(name))
        ).fetchone()[0]
        for (name,) in tables
    }


def _export(conn: psycopg.Connection, before: dict[str, int], saved: list) -> list[str]:
    after = _row_counts(conn)
    changed = {name for name, count in after.items() if count != before.get(name, 0)}
    unknown = changed - set(TABLES) - set(POST_TABLES) - DERIVED_TABLES
    if unknown:
        sys.exit(f"내보내는 순서에 없는 테이블에 행이 생겼다: {sorted(unknown)}")

    lines = [
        "-- 샘플 추출 JSON 3건(제주 청년매입·SH 행복주택·청년 전세임대)의 적재 결과(-299).",
        "-- ai/tests/fixtures/extraction_samples/export_backend_fixture.py가 만든다.",
        "-- 손으로 고치지 않는다. 행을 넣은 뒤 지역 연결·차수 공개·현재 버전 지정을",
        "-- DB 함수로 다시 하고 id 시퀀스를 앞으로 옮긴다.",
    ]
    for table in TABLES:
        lines += _inserts(conn, table, changed)
    for item in saved:
        args = f"{item.notice_version_id}, {item.rule_revision}"
        lines.append(f"select housing.link_recruitment_unit_regions({args});")
        if item.published:
            lines.append(f"select housing.activate_notice_revision({args});")
    for table in POST_TABLES:
        lines += _inserts(conn, table, changed)
    current = conn.execute(
        "SELECT notice_id, current_notice_version_id FROM housing.notice "
        "WHERE current_notice_version_id IS NOT NULL ORDER BY notice_id"
    ).fetchall()
    for notice_id, version_id in current:
        lines.append(
            f"update housing.notice set current_notice_version_id = {version_id} "
            f"where notice_id = {notice_id};"
        )
    for table in (*TABLES, *POST_TABLES):
        if table in changed:
            lines += _setval(conn, table)
    return lines


def _inserts(conn: psycopg.Connection, table: str, changed: set[str]) -> list[str]:
    if table not in changed:
        return []
    key = conn.execute(
        """
        SELECT a.attname FROM pg_index i
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE i.indrelid = %s::regclass AND i.indisprimary
        """,
        (f"housing.{table}",),
    ).fetchone()[0]
    query = sql.SQL("SELECT to_jsonb(t) AS row FROM housing.{} t WHERE {} > %s ORDER BY {}").format(
        sql.Identifier(table), sql.Identifier(key), sql.Identifier(key)
    )
    rows = conn.cursor(row_factory=dict_row).execute(query, (ID_START,)).fetchall()
    lines = ["", f"-- {table}"]
    for record in rows:
        row = record["row"]
        for column in CLEARED.get(table, ()):
            row[column] = None
        literal = json.dumps(row, ensure_ascii=False, separators=(",", ":")).replace("'", "''")
        lines.append(
            f"insert into housing.{table} overriding system value "
            f"select * from jsonb_populate_record(null::housing.{table}, '{literal}'::jsonb);"
        )
    return lines


def _identity_columns(conn: psycopg.Connection, table: str) -> list[str]:
    return [
        name
        for (name,) in conn.execute(
            """
            SELECT attname FROM pg_attribute
            WHERE attrelid = %s::regclass AND attidentity <> '' AND NOT attisdropped
            """,
            (f"housing.{table}",),
        ).fetchall()
    ]


def _setval(conn: psycopg.Connection, table: str) -> list[str]:
    """시퀀스를 넣은 id 뒤로 옮긴다. 이미 더 앞서 있으면 그대로 둔다."""
    lines = []
    for column in _identity_columns(conn, table):
        sequence = f"pg_get_serial_sequence('housing.{table}', '{column}')"
        lines.append(
            f"select setval({sequence}, greatest((select max({column}) from housing.{table}), "
            f"coalesce(pg_sequence_last_value({sequence}::regclass), 1)));"
        )
    return lines


if __name__ == "__main__":
    main()

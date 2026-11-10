"""평면도 찾기에 쓰는 공고 버전 정보 읽기(623).

평면도 문서 행은 `notice_document`에 `payload_json.source_category_label = "평면도"`로 둔다.
행 더하기는 `notice_store.add_notice_documents`가 한다.
"""

from __future__ import annotations

import psycopg
from psycopg.rows import dict_row, tuple_row

from oinkoink_ai.floor_plan.models import FloorPlanTarget, NoticeComplex, RecruitComplex
from oinkoink_ai.schema.codes import Agency

FLOOR_PLAN_LABEL = "평면도"


def find_floor_plan_target(
    conn: psycopg.Connection, notice_version_id: str
) -> FloorPlanTarget | None:
    """공고 버전(계약 id NV-…)의 기관·공고 화면 주소·단지·모집단위(단지). 없으면 None.

    모집단위는 그 버전에 저장한 가장 큰 차수의 것을 읽는다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT v.notice_version_id, n.agency, n.source_url
            FROM notice_version v JOIN notice n ON n.notice_id = v.notice_id
            WHERE v.source_notice_version_id = %s
            """,
            (notice_version_id,),
        )
        version = cur.fetchone()
        if version is None:
            return None
        cur.execute(
            """
            SELECT name, source_address, road_address FROM notice_complex
            WHERE notice_version_id = %s ORDER BY complex_order
            """,
            (version["notice_version_id"],),
        )
        complexes = [
            NoticeComplex(r["name"] or "", r["source_address"] or "", r["road_address"])
            for r in cur.fetchall()
        ]
        cur.execute(
            """
            SELECT DISTINCT name,
                coalesce(payload_json->>'sigungu', payload_json->>'gu') AS sigungu
            FROM recruitment_unit
            WHERE notice_version_id = %s AND unit_kind = 'COMPLEX'
              AND rule_revision = (
                  SELECT max(rule_revision) FROM recruitment_unit WHERE notice_version_id = %s
              )
            ORDER BY name
            """,
            (version["notice_version_id"], version["notice_version_id"]),
        )
        units = [RecruitComplex(r["name"], r["sigungu"]) for r in cur.fetchall() if r["name"]]
    return FloorPlanTarget(
        notice_version_id=notice_version_id,
        agency=Agency(version["agency"]),
        source_url=version["source_url"],
        complexes=complexes,
        recruit_complexes=units,
    )


def count_floor_plan_documents(conn: psycopg.Connection, notice_version_id: str) -> int:
    """공고 버전에 이미 더한 평면도 문서 행 수."""
    with conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            """
            SELECT count(*) FROM notice_document d
            JOIN notice_version v ON v.notice_version_id = d.notice_version_id
            WHERE v.source_notice_version_id = %s
              AND d.payload_json->>'source_category_label' = %s
            """,
            (notice_version_id, FLOOR_PLAN_LABEL),
        )
        row = cur.fetchone()
    return int(row[0]) if row else 0

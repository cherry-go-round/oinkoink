"""수집시도(collect_attempt) 기록. 목록·상세·첨부를 받을 때마다 한 행을 더한다(LH 수집기 279).

실패도 남겨 다음 배치가 다시 시도하고 운영 지표로 본다. 수집 흐름 자체는 `collect/`(279)다.
배치 흐름(294)이 읽는 공급 유형 매핑·저장한 게시글 id와 정정 묶기(367)가 쓰는 저장 공고도 여기
둔다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any

import psycopg
from psycopg.rows import dict_row, tuple_row

from oinkoink_ai.schema.codes import (
    Agency,
    CollectAttemptResult,
    CollectTarget,
    LegalType,
    PostStatus,
    SupplyFrame,
)
from oinkoink_ai.store.floor_plan_store import FLOOR_PLAN_LABEL


@dataclass(frozen=True)
class CollectAttempt:
    agency: Agency
    target: CollectTarget
    result: CollectAttemptResult
    source_notice_id: str | None = None  # 기관 게시글 식별값. 목록이면 없을 수 있다
    notice_version_id: str | None = None  # 계약 id(NV-…). 판본이 생기기 전 실패면 없다
    source_url: str | None = None  # 인증키 같은 쿼리 비밀값은 지우고 넘긴다
    reason: str | None = None  # FAILED면 필수. 비밀값·개인정보를 넣지 않는다
    attempt_count: int = 1
    batch_job_id: int | None = None


def append_collect_attempt(conn: psycopg.Connection, attempt: CollectAttempt) -> int:
    """수집시도 한 건을 더하고 내부 id를 돌려준다. 없는 공고 버전을 가리키면 `LookupError`."""
    with conn.cursor(row_factory=tuple_row) as cur:
        version_id = None
        if attempt.notice_version_id is not None:
            cur.execute(
                "SELECT notice_version_id FROM notice_version WHERE source_notice_version_id = %s",
                (attempt.notice_version_id,),
            )
            found = cur.fetchone()
            if found is None:
                raise LookupError(f"공고 버전 {attempt.notice_version_id}이 없습니다")
            version_id = found[0]
        cur.execute(
            """
            INSERT INTO collect_attempt (batch_job_id, agency, target, source_notice_id,
                notice_version_id, source_url, result, reason, attempt_count)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING collect_attempt_id
            """,
            (
                attempt.batch_job_id,
                str(attempt.agency),
                str(attempt.target),
                attempt.source_notice_id,
                version_id,
                attempt.source_url,
                str(attempt.result),
                attempt.reason,
                attempt.attempt_count,
            ),
        )
        row = cur.fetchone()
    assert row is not None
    return row[0]


@dataclass(frozen=True)
class SupplyTypeMapping:
    """공급 유형 매핑 행(-297). 배치 흐름(294)이 수집한 공고의 상품을 정할 때 읽는다."""

    supply_type_key: str  # = product_key
    legal_type: LegalType
    supply_type_name: str
    supply_frame: SupplyFrame
    source_codes: list[dict[str, Any]]  # 기관 목록의 유형 코드(LH UPP_AIS_TP_CD·AIS_TP_CD)


def list_supply_type_mappings(conn: psycopg.Connection, agency: Agency) -> list[SupplyTypeMapping]:
    """기관의 매핑 행 전부. 운영 설정이라 읽기만 한다."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            "SELECT supply_type_key, legal_type, supply_type_name, supply_frame, source_codes_json"
            " FROM supply_type_mapping WHERE agency = %s ORDER BY supply_type_key",
            (str(agency),),
        )
        rows = cur.fetchall()
    return [
        SupplyTypeMapping(
            supply_type_key=row["supply_type_key"],
            legal_type=LegalType(row["legal_type"]),
            supply_type_name=row["supply_type_name"],
            supply_frame=SupplyFrame(row["supply_frame"]),
            source_codes=list(row["source_codes_json"] or []),
        )
        for row in rows
    ]


def list_saved_source_notice_ids(conn: psycopg.Connection, agency: Agency) -> set[str]:
    """이미 저장한 기관 게시글 id. 배치는 이 게시글의 상세·첨부를 다시 받지 않는다(294).

    원공고의 게시글과, 원공고의 새 버전으로 저장한 정정 게시글(버전의 `기관:게시글 id`, 367)이다.
    """
    with conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            "SELECT original_source_notice_id FROM notice WHERE agency = %s"
            " UNION SELECT split_part(v.source_notice_id, ':', 2) FROM notice_version v"
            " JOIN notice n ON n.notice_id = v.notice_id"
            " WHERE n.agency = %s AND v.source_notice_id LIKE %s",
            (str(agency), str(agency), f"{agency}:%"),
        )
        return {row[0] for row in cur.fetchall() if row[0]}


@dataclass(frozen=True)
class SavedNotice:
    """정정 게시글의 원공고 후보(367). 버전 id는 계약 id(NV-…)다."""

    service_notice_id: str
    original_source_notice_id: str
    title: str  # 처음 저장한 판본의 제목
    product_key: str | None
    current_version_id: str
    current_post_status: PostStatus
    max_version_no: int


def list_saved_notices(conn: psycopg.Connection, agency: Agency) -> list[SavedNotice]:
    """기관의 저장 공고와 현재 버전. 상품 키는 매핑이 없으면 현재 버전의 `product_key`다."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT n.service_notice_id, n.original_source_notice_id, n.title,
                   COALESCE(m.supply_type_key, v.payload_json->>'product_key') AS product_key,
                   v.source_notice_version_id AS current_version_id, v.post_status,
                   (SELECT max(version_no) FROM notice_version a WHERE a.notice_id = n.notice_id)
                       AS max_version_no
            FROM notice n
            JOIN notice_version v ON v.notice_version_id = n.current_notice_version_id
            LEFT JOIN supply_type_mapping m ON m.supply_type_mapping_id = n.supply_type_mapping_id
            WHERE n.agency = %s
            ORDER BY n.notice_id
            """,
            (str(agency),),
        )
        rows = cur.fetchall()
    return [
        SavedNotice(
            service_notice_id=row["service_notice_id"],
            original_source_notice_id=row["original_source_notice_id"],
            title=row["title"],
            product_key=row["product_key"],
            current_version_id=row["current_version_id"],
            current_post_status=PostStatus(row["post_status"]),
            max_version_no=row["max_version_no"],
        )
        for row in rows
    ]


def update_post_status(
    conn: psycopg.Connection, notice_version_id: str, status: PostStatus
) -> None:
    """공고 버전의 게시 상태(정정되면 SUPERSEDED, 취소되면 CANCELLED, 367). 계약 id로 찾는다."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE notice_version SET post_status = %s WHERE source_notice_version_id = %s",
            (str(status), notice_version_id),
        )
        if cur.rowcount != 1:
            raise LookupError(f"공고 버전 {notice_version_id}")


@dataclass(frozen=True)
class RecheckNotice:
    """다시 볼 저장 공고(366): 원공고 정보, 게시글 주소·현재 제목, 현재 버전 첨부 주소.

    `document_urls`는 현재 버전의 문서 행 주소와 성공한 첨부 수집시도 주소를 합친 것이다(548).
    내용이 같은 첨부는 문서 행이 하나만 남고, 받지 않는 링크 첨부는 수집시도가 없기 때문이다.
    평면도 행(623)은 게시글 첨부가 아니라 다른 화면에서 찾아 붙인 것이라 뺀다. 넣으면 게시글
    첨부에 없는 주소라서 「빠진 첨부」로 보이고 가짜 정정 버전이 생긴다(792).
    """

    saved: SavedNotice
    post_url: str
    title: str
    document_urls: frozenset[str]


def list_recheck_notices(
    conn: psycopg.Connection, agency: Agency, today: date, limit: int, *, recent_days: int = 60
) -> list[RecheckNotice]:
    """다시 볼 저장 공고: 현재 버전이 ACTIVE이고 접수 마감 전(일정이 없으면 공고일
    `recent_days`일 안). 마지막 상세 수집시도가 오래된 것부터 `limit`건."""
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT n.service_notice_id, n.original_source_notice_id, n.title AS first_title,
                   COALESCE(m.supply_type_key, v.payload_json->>'product_key') AS product_key,
                   v.source_notice_version_id AS current_version_id, v.post_status,
                   (SELECT max(version_no) FROM notice_version a WHERE a.notice_id = n.notice_id)
                       AS max_version_no,
                   COALESCE(v.payload_json->>'post_url', n.source_url) AS post_url,
                   COALESCE(v.payload_json->>'title', n.title) AS title,
                   ARRAY(SELECT d.source_url FROM notice_document d
                          WHERE d.notice_version_id = v.notice_version_id
                            AND d.source_url IS NOT NULL
                            AND d.payload_json->>'source_category_label'
                                IS DISTINCT FROM %(floor_plan)s
                         UNION
                         SELECT c.source_url FROM collect_attempt c
                          WHERE c.notice_version_id = v.notice_version_id
                            AND c.target = 'ATTACHMENT' AND c.result = 'SUCCESS'
                            AND c.source_url IS NOT NULL) AS document_urls
            FROM notice n
            JOIN notice_version v ON v.notice_version_id = n.current_notice_version_id
            LEFT JOIN supply_type_mapping m ON m.supply_type_mapping_id = n.supply_type_mapping_id
            LEFT JOIN LATERAL (
                SELECT max(s.end_date_value) AS apply_end FROM notice_schedule s
                WHERE s.notice_version_id = v.notice_version_id
                  AND s.rule_revision = v.rule_revision AND s.event = 'APPLY'
            ) schedule ON true
            LEFT JOIN LATERAL (
                SELECT max(c.attempted_at) AS last_detail FROM collect_attempt c
                WHERE c.agency = n.agency AND c.target = 'DETAIL'
                  AND c.source_notice_id = n.original_source_notice_id
            ) attempt ON true
            WHERE n.agency = %(agency)s AND v.post_status = 'ACTIVE'
              AND (schedule.apply_end >= %(today)s
                   OR (schedule.apply_end IS NULL
                       AND v.notice_date >= %(today)s::date - %(recent_days)s))
            ORDER BY attempt.last_detail NULLS FIRST, n.notice_id
            LIMIT %(limit)s
            """,
            {
                "agency": str(agency),
                "today": today,
                "recent_days": recent_days,
                "limit": limit,
                "floor_plan": FLOOR_PLAN_LABEL,
            },
        )
        rows = cur.fetchall()
    return [
        RecheckNotice(
            saved=SavedNotice(
                service_notice_id=row["service_notice_id"],
                original_source_notice_id=row["original_source_notice_id"],
                title=row["first_title"],
                product_key=row["product_key"],
                current_version_id=row["current_version_id"],
                current_post_status=PostStatus(row["post_status"]),
                max_version_no=row["max_version_no"],
            ),
            post_url=row["post_url"],
            title=row["title"],
            document_urls=frozenset(row["document_urls"] or ()),
        )
        for row in rows
    ]

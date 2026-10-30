"""판정 API가 쓰는 공고 한 버전 `NoticeBundle`을 housing 테이블에서 읽는다(-270 4절). 읽기만 한다.

- 요청받은 공고 버전만 본다. 새 버전을 처리 중이어도 이전 버전으로 바꿔 판정하지 않는다. 어느 버전을
  보낼지는 Java가 고른다(-276 Q1). 응답의 버전·차수가 Java가 DB에서 읽은 값과 같아야 재사용 키와
  판정 기록이 맞는다
- 차수는 지금 공개된 차수(`notice_version.rule_revision`)만 읽는다. 지난 차수 재현은 하지 않는다
  (D32·M18)
- 판정 미지원·미공개면 규칙을 읽지 않는다. 0단계 걸러내기가 머리 정보와 두 플래그만으로 답한다
- 모르는 스키마 버전은 모델로 읽을 수 없어 `extraction`을 비운다. 걸러내기가 답한다(D17)
"""

from __future__ import annotations

import psycopg
from psycopg.rows import dict_row

from oinkoink_ai.judgment import NoticeBundle, NoticeHead
from oinkoink_ai.schema import SCHEMA_VERSION
from oinkoink_ai.store.notice_store import get_extraction_result


def find_notice_bundle(conn: psycopg.Connection, notice_version_id: str) -> NoticeBundle | None:
    """공고 버전 id(`NV-…`)로 번들을 만든다. DB에 없는 버전이면 `None`(판정 API는 NOT_READY).

    `judgment_enabled`는 매핑표 값이고, 공고에 매핑이 아직 없으면 ERD 기본값과 같은 `false`다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT v.notice_version_id, v.rule_revision, v.schema_version,
                   r.published_at IS NOT NULL AS has_published_revision,
                   COALESCE(m.judgment_enabled, false) AS judgment_enabled
            FROM notice_version v
            JOIN notice n ON n.notice_id = v.notice_id
            LEFT JOIN supply_type_mapping m
                ON m.supply_type_mapping_id = n.supply_type_mapping_id
            LEFT JOIN notice_revision r
                ON r.notice_version_id = v.notice_version_id AND r.rule_revision = v.rule_revision
            WHERE v.source_notice_version_id = %s
            """,
            (notice_version_id,),
        )
        version = cur.fetchone()
        if version is None:
            return None
        published = version["has_published_revision"]
        apply_track_ids: tuple[str, ...] = ()
        if published:
            cur.execute(
                "SELECT source_apply_track_id FROM housing_application_category"
                " WHERE notice_version_id = %s AND rule_revision = %s ORDER BY apply_track_id",
                (version["notice_version_id"], version["rule_revision"]),
            )
            apply_track_ids = tuple(r["source_apply_track_id"] for r in cur.fetchall())

    head = NoticeHead(
        notice_version_id=notice_version_id,
        # 공개 차수가 없으면 걸러내기가 NOT_READY로 답해 차수를 쓰지 않는다
        rule_revision=version["rule_revision"] if published else 0,
        schema_version=version["schema_version"],
        apply_track_ids=apply_track_ids,
    )
    extraction = None
    if version["judgment_enabled"] and published and head.schema_version == SCHEMA_VERSION:
        extraction = get_extraction_result(conn, notice_version_id, head.rule_revision)
    return NoticeBundle(
        head=head,
        extraction=extraction,
        judgment_enabled=version["judgment_enabled"],
        has_published_revision=published,
    )

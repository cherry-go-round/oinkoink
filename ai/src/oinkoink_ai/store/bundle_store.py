"""판정 API가 쓰는 공고 한 버전 `NoticeBundle`을 housing 테이블에서 읽는다(-270 4절). 읽기만 한다.

- 요청받은 공고 버전만 본다. 새 버전을 처리 중이어도 이전 버전으로 바꿔 판정하지 않는다. 어느 버전을
  보낼지는 Java가 고른다(-276 Q1). 응답의 버전·차수가 Java가 DB에서 읽은 값과 같아야 재사용 키와
  판정 기록이 맞는다
- 차수는 지금 공개된 차수(`notice_version.rule_revision`)만 읽는다. 지난 차수 재현은 하지 않는다
  (D32·M18)
- 판정 미지원·미공개면 규칙을 읽지 않는다. 0단계 걸러내기가 머리 정보와 두 플래그만으로 답한다
- 모르는 스키마 버전은 모델로 읽을 수 없어 `extraction`을 비운다. 걸러내기가 답한다(D17)
- 판정 엔진은 조항·문서를 읽지 않아 판정용 읽기에서 뺀다. 추출 결과는 캐시(`ExtractionCache`)에
  담아 같은 공개 차수를 다시 읽지 않는다. 머리 정보와 두 플래그는 캐시하지 않고 요청마다
  읽는다(-364)
"""

from __future__ import annotations

import threading
from collections import OrderedDict

import psycopg
from psycopg.rows import dict_row

from oinkoink_ai.judgment import NoticeBundle, NoticeHead
from oinkoink_ai.judgment.legacy_fields import replace_legacy_rule_fields
from oinkoink_ai.schema import SCHEMA_VERSION, ExtractionResult
from oinkoink_ai.store.notice_store import get_extraction_result

# (공고 버전 id, 차수, 공고 버전 행 md5, 공고의 현재 버전, 차수 공개 시각). 공개한 차수의 추출 행은
# 덮어쓰지 않으므로(DDL) 머리 행이 같으면 추출 결과도 같다. 같은 판본 재저장은 공고 버전 행을 고친다
CacheKey = tuple[str, int, str, int | None, str]


class ExtractionCache:
    """공개 차수 추출 결과 LRU. 판정 계산 스레드가 같이 쓰므로 잠근다.

    담은 추출 결과는 여러 요청이 같이 읽는다. 판정 엔진은 받은 추출 결과를 바꾸지 않는다.
    """

    def __init__(self, max_items: int):
        self.max_items = max_items
        self._items: OrderedDict[CacheKey, ExtractionResult] = OrderedDict()
        self._lock = threading.Lock()

    def find(self, key: CacheKey) -> ExtractionResult | None:
        with self._lock:
            extraction = self._items.get(key)
            if extraction is not None:
                self._items.move_to_end(key)
            return extraction

    def save(self, key: CacheKey, extraction: ExtractionResult) -> None:
        with self._lock:
            self._items[key] = extraction
            self._items.move_to_end(key)
            while len(self._items) > self.max_items:
                self._items.popitem(last=False)

    def __len__(self) -> int:
        return len(self._items)


def find_notice_bundle(
    conn: psycopg.Connection, notice_version_id: str, cache: ExtractionCache | None = None
) -> NoticeBundle | None:
    """공고 버전 id(`NV-…`)로 번들을 만든다. DB에 없는 버전이면 `None`(판정 API는 NOT_READY).

    `judgment_enabled`는 매핑표 값이고, 공고에 매핑이 아직 없으면 ERD 기본값과 같은 `false`다.
    `cache`가 있으면 추출 결과를 거기서 먼저 찾는다.
    """
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT v.notice_version_id, v.rule_revision, v.schema_version,
                   r.published_at IS NOT NULL AS has_published_revision,
                   COALESCE(m.judgment_enabled, false) AS judgment_enabled,
                   md5(v::text) AS version_digest, n.current_notice_version_id,
                   r.published_at::text AS published_at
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
        key: CacheKey = (
            notice_version_id,
            head.rule_revision,
            version["version_digest"],
            version["current_notice_version_id"],
            version["published_at"],
        )
        extraction = cache.find(key) if cache is not None else None
        if extraction is None:
            # 옛 칸 이름 변환(-414 D1)도 판정마다 하지 않게 캐시에 담기 전에 한 번 한다
            extraction = replace_legacy_rule_fields(
                get_extraction_result(
                    conn, notice_version_id, head.rule_revision, with_sources=False
                )
            )
            if cache is not None:
                cache.save(key, extraction)
    return NoticeBundle(
        head=head,
        extraction=extraction,
        judgment_enabled=version["judgment_enabled"],
        has_published_revision=published,
    )

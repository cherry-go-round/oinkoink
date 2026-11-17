"""기관 공고 API 응답 원본(`notice_source_response`, 783) 저장.

공고 버전·종류(`LH_DETAIL`·`LH_SUPPLY`)마다 응답 하나를 둔다. 다시 받으면 덮어쓴다.
단지·주택형·일정으로 옮기지 않은 블록(계약 장소·정정 사유·매입 주택 행 등)도 원본에 남아
나중에 꺼내 쓸 수 있다.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import psycopg
from psycopg.rows import tuple_row
from psycopg.types.json import Jsonb

from oinkoink_ai.collect.models import SourceResponseKind


def save_source_responses(
    conn: psycopg.Connection,
    notice_version_id: str,
    responses: Mapping[SourceResponseKind, list[dict[str, Any]]],
) -> int:
    """공고 버전(계약 id NV-…)의 응답 원본을 종류마다 저장하고 저장한 수를 돌려준다.

    없는 공고 버전이면 `LookupError`.
    """
    if not responses:
        return 0
    with conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            "SELECT notice_version_id FROM notice_version WHERE source_notice_version_id = %s",
            (notice_version_id,),
        )
        found = cur.fetchone()
        if found is None:
            raise LookupError(f"공고 버전 {notice_version_id}이 없습니다")
        for kind, body in responses.items():
            cur.execute(
                """
                INSERT INTO notice_source_response (notice_version_id, source_kind, response_json)
                VALUES (%s, %s, %s)
                ON CONFLICT (notice_version_id, source_kind) DO UPDATE SET
                    response_json = EXCLUDED.response_json,
                    fetched_at = clock_timestamp()
                """,
                (found[0], str(kind), Jsonb(body)),
            )
    return len(responses)

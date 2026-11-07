"""공고 단지 위치 채우기(505). 배치가 공고를 저장한 뒤, `fill-complexes`가 이미 저장한 공고에
부른다.

단지마다 같은 원문 주소의 위치가 DB에 있으면 그 값을 쓰고, 없을 때만 외부 API를 부른다. 외부 API
오류는 단지 행의 상태(FAILED)로 남고 올리지 않는다. 규칙 저장과는 따로 커밋한다.
"""

from __future__ import annotations

import logging
from collections import Counter
from collections.abc import Callable, Sequence
from contextlib import AbstractContextManager

import psycopg

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.geo.client import GeoClient
from oinkoink_ai.geo.locate import locate_complex
from oinkoink_ai.store.complex_store import find_complex_location, save_notice_complexes

logger = logging.getLogger(__name__)

type OpenConnection = Callable[[], AbstractContextManager[psycopg.Connection]]


def update_notice_complexes(
    connect: OpenConnection,
    geo: GeoClient | None,
    notice_version_id: str,
    complexes: Sequence[ComplexInfo],
) -> Counter[str]:
    """공고 버전의 단지들을 찾아 저장한다. 위치 상태별 개수와 재사용 수를 돌려준다."""
    counts: Counter[str] = Counter()
    if not complexes:
        return counts
    with connect() as conn:
        cached = [find_complex_location(conn, c.address, c.detail_address) for c in complexes]
    locations = []
    for info, known in zip(complexes, cached, strict=True):
        if known is not None:
            counts["reused"] += 1
            locations.append(known)
        else:
            locations.append(locate_complex(geo, info))
    with connect() as conn:
        save_notice_complexes(conn, notice_version_id, complexes, locations)
    counts.update(str(location.status).lower() for location in locations)
    logger.info("%s 단지 %d곳: %s", notice_version_id, len(complexes), dict(counts))
    return counts

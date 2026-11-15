"""공고 단지 위치 채우기(505). 배치가 공고를 저장한 뒤, `fill-complexes`가 이미 저장한 공고에
부른다.

단지마다 같은 원문 주소의 위치가 DB에 있으면 그 값을 쓰고, 없을 때만 외부 API를 부른다. 다시 쓰는
위치의 주변 시설이 옛 종류면 시설만 다시 구한다(520). 외부 API 오류는 단지 행의 상태(FAILED)로
남고 올리지 않는다. 규칙 저장과는 따로 커밋한다.

`refresh_nearby`(`refresh-nearby`)는 이미 저장한 단지 행의 주변 시설을 저장된 좌표로 다시
구한다(520).

`update_house_complexes`(`fill-house-complexes`)는 기관 단지가 없는 매입임대에 주택목록 주택의
건물을 단지로 넣는다(506).

`update_sh_complexes`(`fill-complexes --agency SH`)는 SH 공고의 모집단위마다 SH주택정보 단지를
찾아 그 주소를 단지로 넣는다(507). SH는 기관 단지 목록이 없다. 못 찾은 모집단위는 이름 속
도로명주소로 넣는다(814, 수요자맞춤형 「구로구 도전숙 (경인로 70)」).
"""

from __future__ import annotations

import logging
from collections import Counter
from collections.abc import Callable, Sequence
from contextlib import AbstractContextManager
from dataclasses import replace

import psycopg

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.floor_plan.models import RecruitComplex
from oinkoink_ai.floor_plan.sh_houseinfo import SHHouseInfoFinder
from oinkoink_ai.geo.client import GeoClient
from oinkoink_ai.geo.houses import build_house_complexes, find_road_address_in_name
from oinkoink_ai.geo.locate import ComplexLocation, is_nearby_current, list_nearby, locate_complex
from oinkoink_ai.store.complex_store import (
    find_complex_location,
    has_notice_complexes,
    list_house_addresses,
    list_located_complexes,
    list_recruit_unit_places,
    save_notice_complexes,
    update_complex_nearby,
)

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
            locations.append(_with_current_nearby(geo, known, counts))
        else:
            locations.append(locate_complex(geo, info))
    with connect() as conn:
        save_notice_complexes(conn, notice_version_id, complexes, locations)
    counts.update(str(location.status).lower() for location in locations)
    logger.info("%s 단지 %d곳: %s", notice_version_id, len(complexes), dict(counts))
    return counts


def update_house_complexes(
    connect: OpenConnection, geo: GeoClient, notice_version_id: str
) -> Counter[str]:
    """기관 단지가 없는 공고 버전에 주택목록 주택의 건물을 단지로 찾아 저장한다(506).

    단지 행이 이미 있으면(기관 단지 또는 이미 채움) `existing`만 세고 건너뛴다. 주택이 없으면
    빈 Counter다. 그 밖은 `update_notice_complexes`와 같은 건수에 `buildings`(건물 수)를 더한다.
    """
    counts: Counter[str] = Counter()
    with connect() as conn:
        if has_notice_complexes(conn, notice_version_id):
            counts["existing"] += 1
            return counts
        houses = list_house_addresses(conn, notice_version_id)
    buildings = build_house_complexes(houses)
    if not buildings:
        return counts
    counts.update(update_notice_complexes(connect, geo, notice_version_id, buildings))
    counts["buildings"] += len(buildings)
    return counts


def update_sh_complexes(
    connect: OpenConnection, geo: GeoClient, finder: SHHouseInfoFinder, notice_version_id: str
) -> Counter[str]:
    """SH 공고 버전의 모집단위마다 SH주택정보 단지를 찾아 그 주소를 단지로 저장한다(507).

    모집단위는 종류와 상관없이 본다(주택 묶음 포함, 814). SH주택정보에서 못 찾으면 이름 속
    도로명주소에 시도·시군구를 붙여 단지로 쓴다(`from_name`). 그것도 없으면 `unmatched`다.

    단지 행이 이미 있으면 `existing`만 센다. 단지를 하나도 못 찾으면 저장하지 않는다. 그 밖은
    `update_notice_complexes`의 건수에 `buildings`(단지 수)·`units`(찾아 본 모집단위)·
    `from_name`·`unmatched`·`errors`(SH주택정보 요청 실패)를 더한다.
    """
    counts: Counter[str] = Counter()
    with connect() as conn:
        if has_notice_complexes(conn, notice_version_id):
            counts["existing"] += 1
            return counts
        units = list_recruit_unit_places(conn, notice_version_id)
    found: dict[str, ComplexInfo] = {}
    for unit in units:
        counts["units"] += 1
        try:
            row = finder.find_complex(RecruitComplex(unit.name, unit.sigungu))
        except ExternalServiceError as error:
            counts["errors"] += 1
            logger.warning("%s SH주택정보 단지 찾기 실패: %s", notice_version_id, error)
            continue
        address = " ".join(str(row.get("addr") or "").split()) if row else ""
        if row and address:
            name = " ".join(str(row.get("nm") or "").split())
            found.setdefault(address, ComplexInfo(name, address, "", "", ""))
            continue
        road = find_road_address_in_name(unit.name)
        if road is None:
            counts["unmatched"] += 1
            continue
        counts["from_name"] += 1
        address = " ".join(part for part in (unit.sido, unit.sigungu, road) if part)
        found.setdefault(address, ComplexInfo(unit.name, address, "", "", ""))
    if found:
        complexes = list(found.values())
        counts.update(update_notice_complexes(connect, geo, notice_version_id, complexes))
        counts["buildings"] += len(found)
    return counts


def refresh_nearby(connect: OpenConnection, geo: GeoClient) -> Counter[str]:
    """주변 시설이 옛 종류인 단지 행만 저장된 좌표로 시설을 다시 구한다. 좌표는 부르지 않는다.

    행마다 따로 저장해서 중간에 실패해도 고친 행은 남는다. 결과는 `refreshed`·`current`(이미 지금
    종류)·`failed` 개수다.
    """
    if not geo.has_nearby:
        raise ValueError("카카오 키(KAKAO_REST_API_KEY)가 없어 주변 시설을 구할 수 없습니다")
    counts: Counter[str] = Counter()
    with connect() as conn:
        rows = list_located_complexes(conn)
    for row in rows:
        if is_nearby_current(row.nearby, with_bus=geo.has_bus):
            counts["current"] += 1
            continue
        try:
            nearby = list_nearby(geo, row.latitude, row.longitude, row.road_address)
        except ExternalServiceError as error:
            logger.warning("주변 시설 다시 구하기 실패 단지 %d: %s", row.notice_complex_id, error)
            counts["failed"] += 1
            continue
        with connect() as conn:
            update_complex_nearby(conn, row.notice_complex_id, nearby)
        counts["refreshed"] += 1
    logger.info("refresh-nearby 단지 %d곳: %s", len(rows), dict(counts))
    return counts


def _with_current_nearby(
    geo: GeoClient | None, known: ComplexLocation, counts: Counter[str]
) -> ComplexLocation:
    """다시 쓰는 위치의 시설이 옛 종류면 좌표로 시설만 다시 구한다. 못 구하면 옛 시설 그대로."""
    if geo is None or not geo.has_nearby or is_nearby_current(known.nearby, with_bus=geo.has_bus):
        return known
    assert known.latitude is not None and known.longitude is not None
    try:
        nearby = list_nearby(geo, known.latitude, known.longitude, known.road_address)
    except ExternalServiceError as error:
        logger.warning("주변 시설 다시 구하기 실패: %s", error)
        return known
    counts["nearby_refreshed"] += 1
    return replace(known, nearby=nearby)

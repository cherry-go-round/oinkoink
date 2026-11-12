"""단지 하나의 위치와 주변 시설 찾기(505). 외부 API 오류는 결과 상태로 바꾸고 올리지 않는다.

1. 검색어: 주소 + 상세주소(괄호 안 단지명은 뺀다). 못 찾으면 주소만으로 한 번 더.
2. 도로명주소 검색으로 표준 도로명·지번을 받는다.
3. VWorld로 도로명 → 지번 순서로 좌표를 찾는다. 표준 주소가 없으면 검색어로 찾아 본다.
4. 좌표가 있고 카카오 키가 있으면 반경 1km 생활시설 10종을 구한다. 시설 실패는 위치를 버리지 않는다.
5. 공공데이터포털 키가 있으면 반경 500m 버스 정류장을 더한다(522). 서울은 서울시 API, 그 밖은
   TAGO. 0곳이거나 실패하면 버스 종류를 넣지 않는다(연계 안 된 지역과 진짜 없는 곳을 구별할 수
   없다).
"""

from __future__ import annotations

import logging
import math
import re
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.geo.client import GeoClient

logger = logging.getLogger(__name__)

# (카카오 카테고리 그룹 코드, 화면 이름). 이 순서가 화면 칩 순서다. 505는 5종, 520에서 10종
NEARBY_CATEGORIES = (
    ("SW8", "지하철역"),
    ("MT1", "대형마트"),
    ("CS2", "편의점"),
    ("CE7", "카페"),
    ("HP8", "병원"),
    ("PM9", "약국"),
    ("BK9", "은행"),
    ("PO3", "공공기관"),
    ("SC4", "학교"),
    ("PS3", "어린이집·유치원"),
)
NEARBY_RADIUS_M = 1000
NEARBY_PLACE_LIMIT = 5
# 버스 정류장(522). 지하철역 바로 다음에 둔다. TAGO가 500m 고정이라 서울도 500m로 맞춘다
BUS_CODE = "BUS"
BUS_LABEL = "버스 정류장"
BUS_RADIUS_M = 500
_BUS_AFTER_CODE = "SW8"
_EARTH_RADIUS_M = 6_371_000

_PARENTHESES = re.compile(r"\([^)]*\)")
_SPACES = re.compile(r"\s+")


class LocateStatus(StrEnum):
    """DB `notice_complex.locate_status` 값."""

    LOCATED = "LOCATED"
    NOT_FOUND = "NOT_FOUND"  # 주소로 찾지 못함
    FAILED = "FAILED"  # 외부 API 오류
    SKIPPED = "SKIPPED"  # 키가 없어 찾지 않음


@dataclass(frozen=True)
class ComplexLocation:
    status: LocateStatus
    road_address: str | None = None
    jibun_address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    # {radius_m, categories:[{code, label, count, places:[…]}]}. 구하지 않았으면 빈 dict
    nearby: dict[str, Any] = field(default_factory=dict)


def locate_complex(client: GeoClient | None, complex_info: ComplexInfo) -> ComplexLocation:
    """단지 하나의 위치와 주변 시설. 클라이언트가 없으면 SKIPPED."""
    if client is None:
        return ComplexLocation(LocateStatus.SKIPPED)
    try:
        location = _find_location(client, complex_info)
    except ExternalServiceError as error:
        logger.warning("단지 위치 실패 %s: %s", complex_info.name or complex_info.address, error)
        return ComplexLocation(LocateStatus.FAILED)
    if location.status is not LocateStatus.LOCATED or not client.has_nearby:
        return location
    assert location.latitude is not None and location.longitude is not None
    try:
        nearby = list_nearby(client, location.latitude, location.longitude, location.road_address)
    except ExternalServiceError as error:
        logger.warning("주변 시설 실패 %s: %s", complex_info.name or complex_info.address, error)
        return location
    return ComplexLocation(
        location.status,
        location.road_address,
        location.jibun_address,
        location.latitude,
        location.longitude,
        nearby,
    )


def list_nearby(
    client: GeoClient, latitude: float, longitude: float, road_address: str | None
) -> dict[str, Any]:
    """좌표 반경의 생활시설 요약(DB `nearby_json` 모양). 종류는 `NEARBY_CATEGORIES` 순서이고,
    버스 정류장이 있으면 지하철역 다음에 들어간다. 버스를 찾아 봤으면 `bus_checked`가 참이다.
    카카오 오류는 올리고, 버스 오류는 버스만 빼고 넘어간다(다음에 다시 구한다).
    """
    categories = []
    for code, label in NEARBY_CATEGORIES:
        found = client.fetch_nearby_places(
            latitude, longitude, code, NEARBY_RADIUS_M, NEARBY_PLACE_LIMIT
        )
        categories.append(
            {
                "code": code,
                "label": label,
                "count": found.count,
                "places": [
                    {
                        "name": p.name,
                        "distance_m": p.distance_m,
                        "latitude": p.latitude,
                        "longitude": p.longitude,
                    }
                    for p in found.places
                ],
            }
        )
    nearby: dict[str, Any] = {"radius_m": NEARBY_RADIUS_M, "categories": categories}
    if not client.has_bus:
        return nearby
    try:
        bus = _list_bus_stops(client, latitude, longitude, is_seoul(road_address))
    except ExternalServiceError as error:
        logger.warning("버스 정류장 실패 (%.5f, %.5f): %s", latitude, longitude, error)
        return nearby
    if bus is not None:
        after = next((i + 1 for i, c in enumerate(categories) if c["code"] == _BUS_AFTER_CODE), 0)
        categories.insert(after, bus)
    nearby["bus_checked"] = True
    return nearby


def is_seoul(road_address: str | None) -> bool:
    """표준 도로명 주소가 서울이면 참(버스 정류장을 서울시 API로 찾는다)."""
    return (road_address or "").strip().startswith("서울")


def is_nearby_current(nearby: dict[str, Any], *, with_bus: bool) -> bool:
    """저장한 주변 시설이 지금의 종류(`NEARBY_CATEGORIES`)를 모두 같은 순서로 가졌는지.

    `with_bus`면 버스 정류장도 찾아 봤어야(`bus_checked`) 지금 것이다. 버스 종류 자체는
    0곳이면 없으므로 비교에서 뺀다.
    """
    categories = nearby.get("categories")
    if not isinstance(categories, list):
        return False
    codes = [c.get("code") for c in categories if isinstance(c, dict)]
    if [c for c in codes if c != BUS_CODE] != [code for code, _ in NEARBY_CATEGORIES]:
        return False
    return not with_bus or nearby.get("bus_checked") is True


def _list_bus_stops(
    client: GeoClient, latitude: float, longitude: float, seoul: bool
) -> dict[str, Any] | None:
    """반경 500m 버스 정류장 종류 하나. 0곳이면 None.

    길 건너 같은 이름 정류장(방향별)은 가까운 하나만 센다.
    """
    stops = client.fetch_bus_stops(latitude, longitude, seoul=seoul, radius_m=BUS_RADIUS_M)
    nearest: dict[str, dict[str, Any]] = {}
    for stop in stops:
        distance = round(_distance_m(latitude, longitude, stop.latitude, stop.longitude))
        if not stop.name or distance > BUS_RADIUS_M:
            continue
        known = nearest.get(stop.name)
        if known is None or distance < known["distance_m"]:
            nearest[stop.name] = {
                "name": stop.name,
                "distance_m": distance,
                "latitude": stop.latitude,
                "longitude": stop.longitude,
            }
    if not nearest:
        return None
    places = sorted(nearest.values(), key=lambda p: (p["distance_m"], p["name"]))
    return {
        "code": BUS_CODE,
        "label": BUS_LABEL,
        "radius_m": BUS_RADIUS_M,
        "count": len(places),
        "places": places[:NEARBY_PLACE_LIMIT],
    }


def _distance_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """두 좌표 사이 거리(m, 하버사인)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * _EARTH_RADIUS_M * math.asin(math.sqrt(a))


def build_search_keywords(complex_info: ComplexInfo) -> list[str]:
    """주소 + 상세주소, 주소만 순서의 검색어(빈 것·중복 뺌)."""
    full = _clean(f"{complex_info.address} {complex_info.detail_address}")
    return [k for k in dict.fromkeys([full, _clean(complex_info.address)]) if k]


def _find_location(client: GeoClient, complex_info: ComplexInfo) -> ComplexLocation:
    keywords = build_search_keywords(complex_info)
    if not keywords:
        return ComplexLocation(LocateStatus.NOT_FOUND)
    standard = None
    for keyword in keywords:
        standard = client.fetch_standard_address(keyword)
        if standard is not None:
            break
    if standard is not None:
        candidates = [(standard.road_address, "road"), (standard.jibun_address, "parcel")]
    else:
        candidates = [(k, kind) for k in keywords for kind in ("road", "parcel")]
    for address, kind in candidates:
        if not address:
            continue
        point = client.fetch_point(address, kind)
        if point is not None:
            return ComplexLocation(
                LocateStatus.LOCATED,
                standard.road_address if standard else None,
                standard.jibun_address if standard else None,
                point[0],
                point[1],
            )
    return ComplexLocation(
        LocateStatus.NOT_FOUND,
        standard.road_address if standard else None,
        standard.jibun_address if standard else None,
    )


def _clean(text: str) -> str:
    return _SPACES.sub(" ", _PARENTHESES.sub(" ", text or "")).strip()

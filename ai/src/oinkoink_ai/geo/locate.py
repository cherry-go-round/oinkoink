"""단지 하나의 위치와 주변 시설 찾기(505). 외부 API 오류는 결과 상태로 바꾸고 올리지 않는다.

1. 검색어: 주소 + 상세주소(괄호 안 단지명은 뺀다). 못 찾으면 주소만으로 한 번 더.
2. 도로명주소 검색으로 표준 도로명·지번을 받는다.
3. VWorld로 도로명 → 지번 순서로 좌표를 찾는다. 표준 주소가 없으면 검색어로 찾아 본다.
4. 좌표가 있고 카카오 키가 있으면 반경 1km 생활시설 10종을 구한다. 시설 실패는 위치를 버리지 않는다.
"""

from __future__ import annotations

import logging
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
        nearby = list_nearby(client, location.latitude, location.longitude)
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


def list_nearby(client: GeoClient, latitude: float, longitude: float) -> dict[str, Any]:
    """좌표 반경의 생활시설 요약(DB `nearby_json` 모양). 종류는 `NEARBY_CATEGORIES` 순서."""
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
    return {"radius_m": NEARBY_RADIUS_M, "categories": categories}


def is_nearby_current(nearby: dict[str, Any]) -> bool:
    """저장한 주변 시설이 지금의 종류(`NEARBY_CATEGORIES`)를 모두 같은 순서로 가졌는지."""
    categories = nearby.get("categories")
    if not isinstance(categories, list):
        return False
    codes = [c.get("code") for c in categories if isinstance(c, dict)]
    return codes == [code for code, _ in NEARBY_CATEGORIES]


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

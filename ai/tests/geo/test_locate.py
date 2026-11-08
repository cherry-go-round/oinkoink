"""단지 하나의 위치 찾기 순서와 실패 처리(505). 가짜 클라이언트로 본다."""

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.geo.client import NearbyCategory, NearbyPlace, StandardAddress
from oinkoink_ai.geo.locate import (
    NEARBY_CATEGORIES,
    LocateStatus,
    build_search_keywords,
    is_nearby_current,
    locate_complex,
)

GURI = ComplexInfo("구리갈매 S1", "경기도 구리시 갈매동", "갈매중앙로25 (갈매6단지)", "481", "")


class FakeGeo:
    def __init__(self, *, standard=None, points=None, nearby=True, error=None, nearby_error=None):
        self.standard = standard or {}
        self.points = points or {}
        self.has_nearby = nearby
        self.error = error
        self.nearby_error = nearby_error
        self.keywords: list[str] = []
        self.point_calls: list[tuple[str, str]] = []

    def fetch_standard_address(self, keyword: str):
        if self.error:
            raise self.error
        self.keywords.append(keyword)
        return self.standard.get(keyword)

    def fetch_point(self, address: str, kind: str):
        self.point_calls.append((address, kind))
        return self.points.get((address, kind))

    def fetch_nearby_places(self, latitude, longitude, category, radius_m, size):
        if self.nearby_error:
            raise self.nearby_error
        return NearbyCategory(2, [NearbyPlace(f"{category} 시설", 100, latitude, longitude)])


def test_keywords_join_detail_and_drop_parentheses() -> None:
    assert build_search_keywords(GURI) == [
        "경기도 구리시 갈매동 갈매중앙로25",
        "경기도 구리시 갈매동",
    ]


def test_without_client_is_skipped() -> None:
    assert locate_complex(None, GURI).status is LocateStatus.SKIPPED


def test_located_by_standard_road_address_with_nearby() -> None:
    standard = StandardAddress("경기도 구리시 갈매중앙로 25", "경기도 구리시 갈매동 1")
    geo = FakeGeo(
        standard={"경기도 구리시 갈매동 갈매중앙로25": standard},
        points={("경기도 구리시 갈매중앙로 25", "road"): (37.63, 127.11)},
    )

    location = locate_complex(geo, GURI)

    assert location.status is LocateStatus.LOCATED
    assert (location.latitude, location.longitude) == (37.63, 127.11)
    assert location.road_address == "경기도 구리시 갈매중앙로 25"
    assert [c["code"] for c in location.nearby["categories"]] == [c for c, _ in NEARBY_CATEGORIES]
    assert location.nearby["radius_m"] == 1000


def test_falls_back_to_parcel_and_keywords_when_not_standardized() -> None:
    geo = FakeGeo(points={("경기도 구리시 갈매동", "parcel"): (37.6, 127.1)}, nearby=False)

    location = locate_complex(geo, GURI)

    assert geo.keywords == ["경기도 구리시 갈매동 갈매중앙로25", "경기도 구리시 갈매동"]
    assert location.status is LocateStatus.LOCATED and location.road_address is None
    assert location.nearby == {}  # 카카오 키 없음
    assert geo.point_calls[-1] == ("경기도 구리시 갈매동", "parcel")


def test_not_found_keeps_standard_address() -> None:
    standard = StandardAddress("경기도 구리시 갈매중앙로 25", "")
    geo = FakeGeo(standard={"경기도 구리시 갈매동 갈매중앙로25": standard})

    location = locate_complex(geo, GURI)

    assert location.status is LocateStatus.NOT_FOUND
    assert location.road_address == "경기도 구리시 갈매중앙로 25" and location.latitude is None


def test_external_error_is_failed_not_raised() -> None:
    error = ExternalServiceError("juso", "오류", status_code=500, retryable=True)

    assert locate_complex(FakeGeo(error=error), GURI).status is LocateStatus.FAILED


def test_nearby_error_keeps_location() -> None:
    error = ExternalServiceError("kakao", "HTTP 403", status_code=403, retryable=False)
    geo = FakeGeo(
        points={("경기도 구리시 갈매동 갈매중앙로25", "road"): (37.6, 127.1)}, nearby_error=error
    )

    location = locate_complex(geo, GURI)

    assert location.status is LocateStatus.LOCATED and location.nearby == {}


def test_nearby_categories_order_520() -> None:
    assert [code for code, _ in NEARBY_CATEGORIES] == [
        "SW8", "MT1", "CS2", "CE7", "HP8", "PM9", "BK9", "PO3", "SC4", "PS3",
    ]  # fmt: skip


def test_is_nearby_current_needs_every_category_in_order() -> None:
    current = {"categories": [{"code": code} for code, _ in NEARBY_CATEGORIES]}
    old = {"categories": [{"code": code} for code in ("SW8", "MT1", "HP8", "SC4", "PS3")]}

    assert is_nearby_current(current)
    assert not is_nearby_current(old)
    assert not is_nearby_current({"categories": current["categories"][::-1]})
    assert not is_nearby_current({})

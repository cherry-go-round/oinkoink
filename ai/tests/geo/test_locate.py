"""단지 하나의 위치 찾기 순서와 실패 처리(505). 가짜 클라이언트로 본다."""

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.geo.client import BusStop, NearbyCategory, NearbyPlace, StandardAddress
from oinkoink_ai.geo.locate import (
    BUS_CODE,
    NEARBY_CATEGORIES,
    LocateStatus,
    build_search_keywords,
    is_nearby_current,
    is_seoul,
    list_nearby,
    locate_complex,
)

GURI = ComplexInfo("구리갈매 S1", "경기도 구리시 갈매동", "갈매중앙로25 (갈매6단지)", "481", "")


class FakeGeo:
    def __init__(
        self,
        *,
        standard=None,
        points=None,
        nearby=True,
        error=None,
        nearby_error=None,
        bus_stops=None,
        bus_error=None,
    ):
        self.standard = standard or {}
        self.points = points or {}
        self.has_nearby = nearby
        self.has_bus = bus_stops is not None or bus_error is not None
        self.bus_stops = bus_stops or []
        self.bus_error = bus_error
        self.bus_calls: list[bool] = []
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

    def fetch_bus_stops(self, latitude, longitude, *, seoul, radius_m):
        self.bus_calls.append(seoul)
        if self.bus_error:
            raise self.bus_error
        return self.bus_stops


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

    assert is_nearby_current(current, with_bus=False)
    assert not is_nearby_current(old, with_bus=False)
    assert not is_nearby_current({"categories": current["categories"][::-1]}, with_bus=False)
    assert not is_nearby_current({}, with_bus=False)


def test_is_nearby_current_with_bus_needs_bus_checked() -> None:
    kakao = [{"code": code} for code, _ in NEARBY_CATEGORIES]
    with_bus = [kakao[0], {"code": BUS_CODE}, *kakao[1:]]

    assert not is_nearby_current({"categories": kakao}, with_bus=True)
    assert is_nearby_current({"categories": kakao, "bus_checked": True}, with_bus=True)
    assert is_nearby_current({"categories": with_bus, "bus_checked": True}, with_bus=True)


# 단지 (37.0, 127.0)에서 북쪽으로 약 111m·222m·약 667m(반경 밖)
NEAR = BusStop("단지앞", 37.001, 127.0)
NEAR_OTHER_SIDE = BusStop("단지앞", 37.0012, 127.0)
MIDDLE = BusStop("시장입구", 37.002, 127.0)
FAR = BusStop("먼정류장", 37.006, 127.0)


def test_bus_stops_go_after_subway_and_merge_same_names() -> None:
    geo = FakeGeo(bus_stops=[MIDDLE, NEAR_OTHER_SIDE, NEAR, FAR])

    nearby = list_nearby(geo, 37.0, 127.0, "경기도 구리시 갈매중앙로 25")

    codes = [c["code"] for c in nearby["categories"]]
    assert codes[:2] == ["SW8", BUS_CODE] and len(codes) == len(NEARBY_CATEGORIES) + 1
    bus = nearby["categories"][1]
    assert (bus["label"], bus["radius_m"], bus["count"]) == ("버스 정류장", 500, 2)
    assert [(p["name"], p["distance_m"]) for p in bus["places"]] == [
        ("단지앞", 111),
        ("시장입구", 222),
    ]
    assert nearby["bus_checked"] is True and geo.bus_calls == [False]


def test_seoul_address_uses_seoul_api_and_empty_bus_is_left_out() -> None:
    geo = FakeGeo(bus_stops=[FAR])

    nearby = list_nearby(geo, 37.0, 127.0, "서울특별시 강동구 고덕로98길 101")

    assert geo.bus_calls == [True]
    assert BUS_CODE not in [c["code"] for c in nearby["categories"]]
    assert nearby["bus_checked"] is True


def test_bus_error_or_no_key_keeps_kakao_without_bus_checked() -> None:
    error = ExternalServiceError("tago", "HTTP 500", status_code=500, retryable=True)
    failed = list_nearby(FakeGeo(bus_error=error), 37.0, 127.0, None)
    no_key = list_nearby(FakeGeo(), 37.0, 127.0, None)

    for nearby in (failed, no_key):
        assert [c["code"] for c in nearby["categories"]] == [c for c, _ in NEARBY_CATEGORIES]
        assert "bus_checked" not in nearby


def test_is_seoul() -> None:
    assert is_seoul("서울특별시 강남구 삼성로 11")
    assert not is_seoul("경기도 구리시 갈매중앙로 25")
    assert not is_seoul(None)

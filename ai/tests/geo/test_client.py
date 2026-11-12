"""도로명주소·VWorld·카카오·버스 정류장 응답 해석과 오류·재시도(505·522). 실제 API는 안 부른다."""

import httpx2
import pytest

from oinkoink_ai.core.config import Settings
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.geo.client import BusStop, GeoClient, NearbyCategory, NearbyPlace, can_locate

JUSO_URL = "https://juso.example/addrLinkApi.do"
VWORLD_URL = "https://vworld.example/req/address"
KAKAO_URL = "https://kakao.example/category.json"
JUSO_KEY = "fake-juso-key-0000"
VWORLD_KEY = "fake-vworld-key-0000"
KAKAO_KEY = "fake-kakao-key-0000"
TAGO_URL = "https://tago.example/getCrdntPrxmtSttnList"
SEOUL_URL = "http://seoul.example/getStationByPos"
DATA_KEY = "fake-data-key/0000+"


def _settings(**values: object) -> Settings:
    defaults: dict[str, object] = {
        "juso_api_key": JUSO_KEY,
        "vworld_api_key": VWORLD_KEY,
        "kakao_rest_api_key": KAKAO_KEY,
        "juso_search_url": JUSO_URL,
        "vworld_address_url": VWORLD_URL,
        "kakao_category_url": KAKAO_URL,
        "tago_bus_stop_url": TAGO_URL,
        "seoul_bus_stop_url": SEOUL_URL,
        "data_go_kr_key": DATA_KEY,
        "geo_request_interval_seconds": 0,
    }
    return Settings(**{**defaults, **values})


def _client(handler, **values: object) -> GeoClient:
    return GeoClient(
        _settings(**values),
        http_client=httpx2.Client(transport=httpx2.MockTransport(handler)),
        sleep=lambda _: None,
    )


def _juso(items: list[dict], code: str = "0") -> dict:
    return {"results": {"common": {"errorCode": code, "errorMessage": "정상"}, "juso": items}}


def test_can_locate_needs_juso_and_vworld_keys() -> None:
    assert can_locate(_settings(kakao_rest_api_key=None))
    assert not can_locate(_settings(vworld_api_key=None))
    assert not can_locate(_settings(juso_api_key="  "))


def test_standard_address_includes_changed_addresses() -> None:
    requests: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        requests.append(request)
        item = {"roadAddrPart1": "충청북도 진천군 덕산읍 연미로 87", "jibunAddr": "두촌리 2494"}
        return httpx2.Response(200, json=_juso([item]))

    with _client(handler) as client:
        found = client.fetch_standard_address("충청북도 진천군 덕산면 연미로 87")

    assert found is not None and found.road_address == "충청북도 진천군 덕산읍 연미로 87"
    params = requests[0].url.params
    assert params["hstryYn"] == "Y" and params["confmKey"] == JUSO_KEY


def test_standard_address_none_and_error() -> None:
    with _client(lambda r: httpx2.Response(200, json=_juso([]))) as client:
        assert client.fetch_standard_address("없는 주소") is None
    with _client(lambda r: httpx2.Response(200, json=_juso([], code="E0001"))) as client:
        with pytest.raises(ExternalServiceError) as raised:
            client.fetch_standard_address("주소")
    assert not raised.value.retryable and JUSO_KEY not in str(raised.value)


def test_point_ok_not_found_and_error() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        status = {"road": "OK", "parcel": "NOT_FOUND"}.get(request.url.params["type"], "ERROR")
        body = {"response": {"status": status, "error": {"code": "INVALID_KEY"}}}
        if status == "OK":
            body["response"]["result"] = {"point": {"x": "127.369", "y": "36.363"}}
        return httpx2.Response(200, json=body)

    with _client(handler) as client:
        assert client.fetch_point("대전광역시 서구 월평북로 11", "road") == (36.363, 127.369)
        assert client.fetch_point("대전광역시 서구 월평동", "parcel") is None
        with pytest.raises(ExternalServiceError) as raised:
            client.fetch_point("주소", "other")
    assert VWORLD_KEY not in str(raised.value)


def test_nearby_places_send_key_in_header() -> None:
    requests: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        requests.append(request)
        doc = {"place_name": "논현역", "distance": "246", "x": "126.72", "y": "37.40"}
        return httpx2.Response(200, json={"documents": [doc], "meta": {"total_count": 3}})

    with _client(handler) as client:
        assert client.has_nearby
        found = client.fetch_nearby_places(37.4, 126.7, "SW8", 1000, 5)

    assert found == NearbyCategory(3, [NearbyPlace("논현역", 246, 37.40, 126.72)])
    request = requests[0]
    assert request.headers["Authorization"] == f"KakaoAK {KAKAO_KEY}"
    assert request.url.params["radius"] == "1000" and request.url.params["sort"] == "distance"


def test_without_kakao_key_has_no_nearby() -> None:
    with _client(lambda r: httpx2.Response(200, json={}), kakao_rest_api_key=None) as client:
        assert not client.has_nearby


def test_server_error_is_retried_then_raised() -> None:
    calls = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        calls.append(request)
        return httpx2.Response(503)

    with _client(handler, geo_max_attempts=2) as client:
        with pytest.raises(ExternalServiceError) as raised:
            client.fetch_standard_address("주소")

    assert len(calls) == 2 and raised.value.retryable
    assert JUSO_KEY not in str(raised.value) and "addrLinkApi.do" in str(raised.value)


def _tago(items: object, code: str = "00") -> dict:
    return {
        "response": {
            "header": {"resultCode": code, "resultMsg": "NORMAL SERVICE."},
            "body": {"items": items, "totalCount": 0},
        }
    }


def test_tago_bus_stops_read_list_single_and_empty() -> None:
    requests: list[httpx2.Request] = []
    replies = [
        _tago({"item": [{"nodenm": "김제시청", "gpslati": 35.8045, "gpslong": "126.8798"}]}),
        _tago({"item": {"nodenm": "성산공원", "gpslati": "35.8022", "gpslong": 126.8805}}),
        _tago(""),
    ]

    def handler(request: httpx2.Request) -> httpx2.Response:
        requests.append(request)
        return httpx2.Response(200, json=replies[len(requests) - 1])

    with _client(handler) as client:
        found = [client.fetch_bus_stops(35.8, 126.88, seoul=False, radius_m=500) for _ in replies]

    assert found == [
        [BusStop("김제시청", 35.8045, 126.8798)],
        [BusStop("성산공원", 35.8022, 126.8805)],
        [],
    ]
    params = requests[0].url.params
    assert params["serviceKey"] == DATA_KEY and params["gpsLati"] == "35.8"
    assert str(requests[0].url).startswith(TAGO_URL)


def test_seoul_bus_stops_use_radius_and_header_code() -> None:
    requests: list[httpx2.Request] = []
    replies = [
        {
            "msgHeader": {"headerCd": "0", "headerMsg": "정상"},
            "msgBody": {
                "itemList": [
                    {"stationNm": "강동리엔파크11단지", "gpsY": "37.5536", "gpsX": "127.1798"}
                ]
            },
        },
        {
            "msgHeader": {"headerCd": "4", "headerMsg": "결과가 없습니다."},
            "msgBody": {"itemList": None},
        },
        {"msgHeader": {"headerCd": "7", "headerMsg": "인증 실패"}},
    ]

    def handler(request: httpx2.Request) -> httpx2.Response:
        requests.append(request)
        return httpx2.Response(200, json=replies[len(requests) - 1])

    with _client(handler) as client:
        assert client.fetch_bus_stops(37.55, 127.18, seoul=True, radius_m=500) == [
            BusStop("강동리엔파크11단지", 37.5536, 127.1798)
        ]
        assert client.fetch_bus_stops(37.0, 126.0, seoul=True, radius_m=500) == []
        with pytest.raises(ExternalServiceError) as raised:
            client.fetch_bus_stops(37.0, 126.0, seoul=True, radius_m=500)

    assert "7" in str(raised.value) and DATA_KEY not in str(raised.value)
    params = requests[0].url.params
    assert (params["tmX"], params["tmY"], params["radius"]) == ("127.18", "37.55", "500")


def test_bus_needs_data_key_and_encoded_key_is_decoded() -> None:
    with _client(lambda _: httpx2.Response(500), data_go_kr_key=None) as client:
        assert not client.has_bus
    seen: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request.url.params["serviceKey"])
        return httpx2.Response(200, json=_tago(""))

    with _client(handler, data_go_kr_key="abc%2Bdef%3D%3D") as client:
        assert client.has_bus
        client.fetch_bus_stops(35.8, 126.88, seoul=False, radius_m=500)
    assert seen == ["abc+def=="]

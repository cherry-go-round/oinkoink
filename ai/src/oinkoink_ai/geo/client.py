"""단지 위치(505)에 쓰는 외부 API. 응답에서 필요한 값만 꺼내 돌려준다.

- 도로명주소 검색(행정안전부, juso.go.kr): 섞인 주소를 표준 도로명·지번으로 맞춘다. 좌표는
  주지 않는다. 행정구역이 바뀐 옛 주소도 찾도록 변동 주소를 포함한다(`hstryYn=Y`,
  덕산면 → 덕산읍).
- VWorld 지오코더(국토교통부): 도로명 또는 지번 주소 → WGS84 좌표.
- 카카오 로컬 카테고리 검색: 좌표 반경 안의 생활시설(가까운 순).
- 버스 정류장(522): 서울은 서울시 정류소정보조회(`getStationByPos`), 그 밖은 국토교통부 TAGO
  좌표기반근접정류소(`getCrdntPrxmtSttnList`, 반경 500m 고정). 둘 다 공공데이터포털 키를 쓴다.
  서울시 API는 http 주소만 열려 있다.

재시도는 429·5xx·타임아웃·연결 오류만(`geo_max_attempts`). 요청 사이에
`geo_request_interval_seconds`를 쉰다. 인증키는 쿼리·헤더로만 보내고 예외 메시지에는 서비스
이름과 경로만 남긴다.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any, Self
from urllib.parse import unquote, urlsplit

import httpx2
from tenacity import (
    RetryCallState,
    Retrying,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from oinkoink_ai.core.config import Settings, require_secret
from oinkoink_ai.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class StandardAddress:
    road_address: str  # 참고항목을 뺀 도로명주소(roadAddrPart1)
    jibun_address: str


@dataclass(frozen=True)
class NearbyPlace:
    name: str
    distance_m: int
    latitude: float
    longitude: float


@dataclass(frozen=True)
class BusStop:
    name: str
    latitude: float
    longitude: float


@dataclass(frozen=True)
class NearbyCategory:
    count: int  # 반경 안 전체 개수(카카오 total_count). places보다 많을 수 있다
    places: list[NearbyPlace]  # 가까운 순


def can_locate(settings: Settings) -> bool:
    """도로명주소·VWorld 키가 모두 있어야 위치를 찾는다."""
    return all(
        key is not None and key.get_secret_value().strip()
        for key in (settings.juso_api_key, settings.vworld_api_key)
    )


def _is_retryable(error: BaseException) -> bool:
    return isinstance(error, ExternalServiceError) and error.retryable


def _log_retry(state: RetryCallState) -> None:
    error = state.outcome.exception() if state.outcome else None
    logger.warning("geo 재시도 %d회째 (%s)", state.attempt_number, error)


class GeoClient:
    """동기 클라이언트. `with`로 열고 닫는다. 카카오 키가 없으면 주변 시설만 못 구한다."""

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx2.Client | None = None,
        wait_multiplier: float = 2.0,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._juso_key = require_secret(settings.juso_api_key, "JUSO_API_KEY")
        self._vworld_key = require_secret(settings.vworld_api_key, "VWORLD_API_KEY")
        kakao = settings.kakao_rest_api_key
        self._kakao_key = kakao.get_secret_value().strip() if kakao else ""
        self._juso_url = settings.juso_search_url
        self._vworld_url = settings.vworld_address_url
        self._kakao_url = settings.kakao_category_url
        data_key = (
            settings.data_go_kr_key.get_secret_value().strip() if settings.data_go_kr_key else ""
        )
        # LH 수집기와 같이, 인코딩된 키를 넣었으면 풀어서 보낸다(httpx가 다시 인코딩한다)
        self._data_key = unquote(data_key) if "%" in data_key else data_key
        self._tago_bus_url = settings.tago_bus_stop_url
        self._seoul_bus_url = settings.seoul_bus_stop_url
        self._interval = settings.geo_request_interval_seconds
        self._max_attempts = settings.geo_max_attempts
        self._wait_multiplier = wait_multiplier
        self._sleep = sleep
        self._clock = clock
        self._last_request_at: float | None = None
        self._http = http_client or httpx2.Client(timeout=settings.geo_timeout_seconds)

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    def close(self) -> None:
        self._http.close()

    @property
    def has_nearby(self) -> bool:
        return bool(self._kakao_key)

    @property
    def has_bus(self) -> bool:
        return bool(self._data_key)

    def fetch_bus_stops(
        self, latitude: float, longitude: float, *, seoul: bool, radius_m: int
    ) -> list[BusStop]:
        """좌표 반경 안 버스 정류장(정류장 하나가 방향별로 따로 올 수 있다). 순서는 기관이 준 대로.

        서울이면 서울시 API에 `radius_m`을 주고, 아니면 TAGO(반경 500m 고정)를 부른다.
        """
        if seoul:
            return self._fetch_seoul_bus_stops(latitude, longitude, radius_m)
        return self._fetch_tago_bus_stops(latitude, longitude)

    def _fetch_tago_bus_stops(self, latitude: float, longitude: float) -> list[BusStop]:
        data = self._get_json(
            "tago",
            self._tago_bus_url,
            params={
                "serviceKey": self._data_key,
                "_type": "json",
                "numOfRows": "100",
                "gpsLati": str(latitude),
                "gpsLong": str(longitude),
            },
        )
        response = data.get("response") or {}
        header = response.get("header") or {}
        if header.get("resultCode") != "00":
            raise ExternalServiceError(
                "tago",
                f"오류 {header.get('resultCode')} {header.get('resultMsg')}",
                status_code=200,
                retryable=False,
            )
        items = (response.get("body") or {}).get("items")
        # 결과가 없으면 items가 빈 문자열, 하나면 item이 목록이 아닌 객체로 온다
        rows = items.get("item") if isinstance(items, dict) else []
        rows = rows if isinstance(rows, list) else [rows]
        return [
            BusStop(str(r.get("nodenm") or ""), float(r["gpslati"]), float(r["gpslong"]))
            for r in rows
            if isinstance(r, dict) and r.get("gpslati") and r.get("gpslong")
        ]

    def _fetch_seoul_bus_stops(
        self, latitude: float, longitude: float, radius_m: int
    ) -> list[BusStop]:
        data = self._get_json(
            "seoul-bus",
            self._seoul_bus_url,
            params={
                "serviceKey": self._data_key,
                "tmX": str(longitude),
                "tmY": str(latitude),
                "radius": str(radius_m),
                "resultType": "json",
            },
        )
        header = data.get("msgHeader") or {}
        code = str(header.get("headerCd"))
        # 0 정상, 4 결과 없음. 그 밖(키·인자 오류 등)은 HTTP 200이어도 실패다
        if code == "4":
            return []
        if code != "0":
            raise ExternalServiceError(
                "seoul-bus",
                f"오류 {code} {header.get('headerMsg')}",
                status_code=200,
                retryable=False,
            )
        rows = (data.get("msgBody") or {}).get("itemList") or []
        return [
            BusStop(str(r.get("stationNm") or ""), float(r["gpsY"]), float(r["gpsX"]))
            for r in rows
            if isinstance(r, dict) and r.get("gpsY") and r.get("gpsX")
        ]

    def fetch_standard_address(self, keyword: str) -> StandardAddress | None:
        """검색어에 가장 맞는 주소 하나. 결과가 없으면 None."""
        data = self._get_json(
            "juso",
            self._juso_url,
            params={
                "confmKey": self._juso_key,
                "currentPage": "1",
                "countPerPage": "1",
                "keyword": keyword,
                "resultType": "json",
                "hstryYn": "Y",
            },
        )
        results = data.get("results") or {}
        common = results.get("common") or {}
        if common.get("errorCode") != "0":
            # 승인키 오류·검색어 오류 등. 메시지는 기관이 준 문구라 비밀값이 없다
            raise ExternalServiceError(
                "juso",
                f"오류 {common.get('errorCode')} {common.get('errorMessage')}",
                status_code=200,
                retryable=False,
            )
        items = results.get("juso") or []
        if not items:
            return None
        return StandardAddress(
            road_address=str(items[0].get("roadAddrPart1") or ""),
            jibun_address=str(items[0].get("jibunAddr") or ""),
        )

    def fetch_point(self, address: str, kind: str) -> tuple[float, float] | None:
        """주소 → (위도, 경도). `kind`는 `road`(도로명) 또는 `parcel`(지번). 못 찾으면 None."""
        data = self._get_json(
            "vworld",
            self._vworld_url,
            params={
                "service": "address",
                "request": "getcoord",
                "version": "2.0",
                "crs": "epsg:4326",
                "address": address,
                "refine": "true",
                "simple": "false",
                "format": "json",
                "type": kind,
                "key": self._vworld_key,
            },
        )
        response = data.get("response") or {}
        status = response.get("status")
        if status == "NOT_FOUND":
            return None
        if status != "OK":
            error = response.get("error") or {}
            raise ExternalServiceError(
                "vworld",
                f"상태 {status} {error.get('code')}",
                status_code=200,
                retryable=False,
            )
        point = response["result"]["point"]
        return float(point["y"]), float(point["x"])

    def fetch_nearby_places(
        self, latitude: float, longitude: float, category: str, radius_m: int, size: int
    ) -> NearbyCategory:
        """좌표 반경 안의 카테고리 시설(가까운 순 `size`건까지)."""
        data = self._get_json(
            "kakao",
            self._kakao_url,
            params={
                "category_group_code": category,
                "x": str(longitude),
                "y": str(latitude),
                "radius": str(radius_m),
                "sort": "distance",
                "size": str(size),
            },
            headers={"Authorization": f"KakaoAK {self._kakao_key}"},
        )
        places = [
            NearbyPlace(
                name=str(doc.get("place_name") or ""),
                distance_m=int(doc.get("distance") or 0),
                latitude=float(doc["y"]),
                longitude=float(doc["x"]),
            )
            for doc in data.get("documents") or []
        ]
        meta = data.get("meta") or {}
        return NearbyCategory(count=int(meta.get("total_count") or len(places)), places=places)

    def _get_json(
        self,
        service: str,
        url: str,
        *,
        params: Mapping[str, str],
        headers: Mapping[str, str] | None = None,
    ) -> dict[str, Any]:
        retrying = Retrying(
            stop=stop_after_attempt(self._max_attempts),
            wait=wait_exponential(multiplier=self._wait_multiplier, max=30),
            retry=retry_if_exception(_is_retryable),
            before_sleep=_log_retry,
            sleep=self._sleep,
            reraise=True,
        )
        response = retrying(self._get_once, service, url, params, headers)
        try:
            data = response.json()
        except ValueError:
            raise ExternalServiceError(
                service, "JSON 아닌 응답", status_code=200, retryable=False
            ) from None
        if not isinstance(data, dict):
            raise ExternalServiceError(
                service, "예상과 다른 응답 모양", status_code=200, retryable=False
            )
        return data

    def _get_once(
        self,
        service: str,
        url: str,
        params: Mapping[str, str],
        headers: Mapping[str, str] | None,
    ) -> httpx2.Response:
        self._wait_interval()
        # 요청 URL·헤더에 키가 있어 httpx 예외를 잇지 않고(from None) 경로만 남긴다
        shown = urlsplit(url).path
        try:
            response = self._http.get(url, params=dict(params), headers=dict(headers or {}))
        except httpx2.TimeoutException:
            raise ExternalServiceError(
                service, f"타임아웃 {shown}", status_code=None, retryable=True
            ) from None
        except httpx2.TransportError as e:
            raise ExternalServiceError(
                service, f"연결 오류 {type(e).__name__} {shown}", status_code=None, retryable=True
            ) from None
        status = response.status_code
        if status == 200:
            return response
        raise ExternalServiceError(
            service,
            f"HTTP {status} {shown}",
            status_code=status,
            retryable=status == 429 or status >= 500,
        )

    def _wait_interval(self) -> None:
        now = self._clock()
        if self._last_request_at is not None:
            remaining = self._interval - (now - self._last_request_at)
            if remaining > 0:
                self._sleep(remaining)
        self._last_request_at = self._clock()

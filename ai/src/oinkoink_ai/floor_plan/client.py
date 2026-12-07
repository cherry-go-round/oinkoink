"""평면도 출처 네 곳(LH·GH 공고 화면, 마이홈포털, SH주택정보) 공통 HTTP(623).

- 호스트마다 처음 요청 전에 `robots.txt`를 한 번 읽고, 막힌 주소는 요청하지 않고 실패로 돌려준다.
  `robots.txt`가 4xx면 전부 허용으로 본다(파이썬 `robotparser`와 같은 규칙).
- User-Agent는 수집기와 같은 값을 쓴다. 다른 브라우저로 꾸미지 않는다.
- 재시도: 429·5xx·타임아웃·연결 오류만, 최대 `floor_plan_max_attempts`번(지수 대기).
  4xx는 바로 실패.
- 요청 사이에 `floor_plan_request_interval_seconds`만큼 쉰다(기관 서버 부담).
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable, Mapping
from typing import Any, Self
from urllib import robotparser
from urllib.parse import urlsplit

import httpx2
from tenacity import (
    RetryCallState,
    Retrying,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from oinkoink_ai.core.config import Settings
from oinkoink_ai.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

SERVICE = "floor_plan"
USER_AGENT = "Mozilla/5.0 (compatible; OinkoinkBot/0.1; housing information project)"


def _is_retryable(error: BaseException) -> bool:
    return isinstance(error, ExternalServiceError) and error.retryable


def _log_retry(state: RetryCallState) -> None:
    error = state.outcome.exception() if state.outcome else None
    status = getattr(error, "status_code", None)
    logger.warning("평면도 요청 재시도 %d회째 (status=%s)", state.attempt_number, status)


class FloorPlanClient:
    """동기 클라이언트. 배치(worker)에서만 쓴다. `with`로 열고 닫는다."""

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx2.Client | None = None,
        wait_multiplier: float = 2.0,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._interval = settings.floor_plan_request_interval_seconds
        self._max_attempts = settings.floor_plan_max_attempts
        self._wait_multiplier = wait_multiplier
        self._sleep = sleep
        self._clock = clock
        self._last_request_at: float | None = None
        self._robots: dict[str, robotparser.RobotFileParser] = {}
        self._http = http_client or httpx2.Client(
            timeout=settings.floor_plan_timeout_seconds,
            follow_redirects=True,
            headers={"User-Agent": USER_AGENT, "Accept-Language": "ko-KR,ko;q=0.9"},
        )

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    def close(self) -> None:
        self._http.close()

    def fetch_text(self, url: str, params: Mapping[str, str] | None = None) -> str:
        """GET 응답 글자(공고 상세 HTML)."""
        return self._request("GET", url, params=params).text

    def fetch_json(self, url: str, data: Mapping[str, str]) -> Any:
        """폼 POST 응답 JSON(화면이 부르는 조회 요청). JSON이 아니면 실패."""
        response = self._request(
            "POST", url, data=data, headers={"X-Requested-With": "XMLHttpRequest"}
        )
        try:
            return response.json()
        except ValueError:
            raise ExternalServiceError(
                SERVICE, f"JSON 아닌 응답 {url}", status_code=200, retryable=False
            ) from None

    def fetch_bytes(self, url: str) -> bytes:
        """이미지 바이트."""
        return self._request("GET", url).content

    def _request(
        self,
        method: str,
        url: str,
        *,
        params: Mapping[str, str] | None = None,
        data: Mapping[str, str] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> httpx2.Response:
        self._check_robots(url)
        retrying = Retrying(
            stop=stop_after_attempt(self._max_attempts),
            wait=wait_exponential(multiplier=self._wait_multiplier, max=30),
            retry=retry_if_exception(_is_retryable),
            before_sleep=_log_retry,
            sleep=self._sleep,
            reraise=True,
        )
        return retrying(self._request_once, method, url, params, data, headers or {})

    def _check_robots(self, url: str) -> None:
        parts = urlsplit(url)
        host = f"{parts.scheme}://{parts.netloc}"
        parser = self._robots.get(host)
        if parser is None:
            parser = self._read_robots(host)
            self._robots[host] = parser
        if not parser.can_fetch(USER_AGENT, url):
            raise ExternalServiceError(
                SERVICE, f"robots.txt가 막은 주소 {url}", status_code=None, retryable=False
            )

    def _read_robots(self, host: str) -> robotparser.RobotFileParser:
        parser = robotparser.RobotFileParser()
        try:
            response = self._request_once("GET", host + "/robots.txt", None, None, {})
        except ExternalServiceError as error:
            if error.status_code is None or error.status_code >= 500:
                raise
            parser.parse([])  # 4xx: robots.txt가 없다(전부 허용)
            return parser
        parser.parse(response.text.splitlines())
        return parser

    def _request_once(
        self,
        method: str,
        url: str,
        params: Mapping[str, str] | None,
        data: Mapping[str, str] | None,
        headers: Mapping[str, str],
    ) -> httpx2.Response:
        self._wait_interval()
        try:
            if method == "POST":
                response = self._http.post(url, data=dict(data or {}), headers=dict(headers))
            elif params is None:
                # 주소에 쿼리가 이미 있다. 빈 params라도 넘기면 httpx가 쿼리를 지운다
                response = self._http.get(url, headers=dict(headers))
            else:
                response = self._http.get(url, params=dict(params), headers=dict(headers))
        except httpx2.TimeoutException:
            raise ExternalServiceError(
                SERVICE, f"타임아웃 {url}", status_code=None, retryable=True
            ) from None
        except httpx2.TransportError as e:
            raise ExternalServiceError(
                SERVICE, f"연결 오류 {type(e).__name__} {url}", status_code=None, retryable=True
            ) from None
        status = response.status_code
        if status == 200:
            return response
        raise ExternalServiceError(
            SERVICE,
            f"HTTP {status} {url}",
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

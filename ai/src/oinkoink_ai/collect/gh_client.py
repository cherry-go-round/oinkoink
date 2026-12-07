"""GH 청약센터(apply.gh.or.kr) 호출. 공개 API가 없어 임대주택 공고 HTML과 첨부 다운로드를 받는다.

- 목록 `selectPbancRentHouseList.do`(쪽·분류 필터, 날짜 필터 없음), 상세
  `selectPbancDetailView.do`, 첨부 `apply-cdn.gh.or.kr/…/selectFileDown.do`. 응답은 해석하지 않고
  돌려준다. `www.gh.or.kr`은 robots.txt가 전체 차단이라 쓰지 않는다.
- 처음 요청 전에 청약센터·CDN의 `robots.txt`를 한 번씩 읽고, 쓰는 경로가 막혀 있으면 재시도 없이
  멈춘다(296).
- 재시도: 429·5xx·타임아웃·연결 오류만, 최대 `gh_max_attempts`번(지수 대기). 4xx는 바로 실패.
- 요청 사이에 `gh_request_interval_seconds`만큼 쉰다(기관 서버 부담).
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable, Mapping
from typing import Self
from urllib import robotparser
from urllib.parse import urlencode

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

SERVICE = "gh"
LIST_PATH = "/sb/sr/sr7150/selectPbancRentHouseList.do"
DETAIL_PATH = "/sb/sr/sr7150/selectPbancDetailView.do"
DOWNLOAD_PATH = "/sr/sr7150/selectFileDown.do"
USER_AGENT = "Mozilla/5.0 (compatible; OinkoinkBot/0.1; housing information project)"


def _is_retryable(error: BaseException) -> bool:
    return isinstance(error, ExternalServiceError) and error.retryable


def _log_retry(state: RetryCallState) -> None:
    error = state.outcome.exception() if state.outcome else None
    status = getattr(error, "status_code", None)
    logger.warning("gh 재시도 %d회째 (status=%s)", state.attempt_number, status)


class GHNoticeClient:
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
        self.base_url = settings.gh_base_url.rstrip("/")
        self.download_base_url = settings.gh_download_base_url.rstrip("/")
        self.list_url = self.base_url + LIST_PATH
        self.detail_url = self.base_url + DETAIL_PATH
        self.download_url = self.download_base_url + DOWNLOAD_PATH
        self._interval = settings.gh_request_interval_seconds
        self._max_attempts = settings.gh_max_attempts
        self._wait_multiplier = wait_multiplier
        self._sleep = sleep
        self._clock = clock
        self._last_request_at: float | None = None
        self._robots_checked = False
        self._http = http_client or httpx2.Client(
            timeout=settings.gh_timeout_seconds,
            follow_redirects=True,  # CDN robots.txt는 청약센터 robots.txt로 넘어간다
            headers={"User-Agent": USER_AGENT, "Accept-Language": "ko-KR,ko;q=0.9"},
        )

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    def close(self) -> None:
        self._http.close()

    def fetch_notice_list(self, page: int, category: str = "") -> str:
        """임대주택 공고 목록 한 쪽(10건)의 HTML. `category`는 분류 코드, 비우면 전체."""
        params = {"pageIndex": str(page)}
        if category:
            params["searchCate"] = category
        return self._request(self.list_url, params).text

    def fetch_notice_detail(self, params: Mapping[str, str]) -> str:
        """게시글 상세 HTML. `params`는 목록 행의 previewYn·pbancNo·pbancKndCd·bizTyNm."""
        return self._request(self.detail_url, params).text

    def fetch_attachment(self, url: str) -> bytes:
        """첨부 다운로드(`selectFileDown.do?…`). 상세 경로를 Referer로 보낸다."""
        return self._request(url, None, headers={"Referer": self.detail_url}).content

    def detail_url_of(self, params: Mapping[str, str]) -> str:
        return f"{self.detail_url}?{urlencode(params)}"

    def _check_robots(self) -> None:
        """`robots.txt`가 목록·상세·다운로드 경로를 막으면 멈춘다. 처음 한 번만 읽는다."""
        if self._robots_checked:
            return
        self._robots_checked = True
        hosts = {
            self.base_url: (self.list_url, self.detail_url),
            self.download_base_url: (self.download_url,),
        }
        for base_url, urls in hosts.items():
            text = self._request_once(base_url + "/robots.txt", None, {}).text
            parser = robotparser.RobotFileParser()
            parser.parse(text.splitlines())
            blocked = [url for url in urls if not parser.can_fetch(USER_AGENT, url)]
            if blocked:
                raise ExternalServiceError(
                    SERVICE, f"robots.txt가 막은 경로 {blocked}", status_code=None, retryable=False
                )

    def _request(
        self,
        url: str,
        params: Mapping[str, str] | None,
        headers: Mapping[str, str] | None = None,
    ) -> httpx2.Response:
        self._check_robots()
        retrying = Retrying(
            stop=stop_after_attempt(self._max_attempts),
            wait=wait_exponential(multiplier=self._wait_multiplier, max=30),
            retry=retry_if_exception(_is_retryable),
            before_sleep=_log_retry,
            sleep=self._sleep,
            reraise=True,
        )
        return retrying(self._request_once, url, params, headers or {})

    def _request_once(
        self, url: str, params: Mapping[str, str] | None, headers: Mapping[str, str]
    ) -> httpx2.Response:
        self._wait_interval()
        # 첨부 주소는 쿼리를 이미 갖고 있다. 빈 params라도 넘기면 httpx가 쿼리를 지운다
        try:
            if params is None:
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

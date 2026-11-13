"""LH 임대 공고 API(공공데이터포털)와 LH 첨부 서버 호출. 응답을 해석하지 않고 돌려준다.

- 목록: 기간은 `PAN_ST_DT`·`PAN_ED_DT`(YYYYMMDD). `PAN_NT_ST_DT`·`CLSG_DT`는 API가
  무시한다. 세부 유형(`AIS_TP_CD`) 거르기도 무시되어 받은 뒤 거른다.
- 재시도: 429·5xx·타임아웃·연결 오류만, 최대 `lh_max_attempts`번(지수 대기). 4xx는 바로 실패.
- 요청 사이에 `lh_request_interval_seconds`만큼 쉰다(기관 서버 부담, 172).
- 인증키는 쿼리 `serviceKey`로만 보내고, 예외·기록에 남는 URL에서는 지운다.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import date
from typing import Any, Self
from urllib.parse import unquote

import httpx2
from tenacity import (
    RetryCallState,
    Retrying,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

from oinkoink_ai.collect.base import redact_url
from oinkoink_ai.core.config import Settings, require_secret
from oinkoink_ai.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

SERVICE = "lh"


@dataclass(frozen=True)
class LHListPage:
    rows: list[dict[str, Any]]
    all_count: int  # 조건에 맞는 전체 건수(ALL_CNT)


def _is_retryable(error: BaseException) -> bool:
    return isinstance(error, ExternalServiceError) and error.retryable


def _log_retry(state: RetryCallState) -> None:
    error = state.outcome.exception() if state.outcome else None
    status = getattr(error, "status_code", None)
    logger.warning("lh 재시도 %d회째 (status=%s)", state.attempt_number, status)


class LHNoticeClient:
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
        key = require_secret(settings.data_go_kr_key, "DATA_GO_KR_KEY")
        # 포털은 인코딩 키와 디코딩 키를 함께 준다. 인코딩 키는 풀어서 httpx가 한 번만 인코딩한다
        self._key = unquote(key) if "%" in key else key
        self.list_url = settings.lh_list_url
        self.detail_url = settings.lh_detail_url
        self.supply_url = settings.lh_supply_url
        self._interval = settings.lh_request_interval_seconds
        self._max_attempts = settings.lh_max_attempts
        self._wait_multiplier = wait_multiplier
        self._sleep = sleep
        self._clock = clock
        self._last_request_at: float | None = None
        self._http = http_client or httpx2.Client(
            timeout=settings.lh_timeout_seconds, follow_redirects=True
        )

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    def close(self) -> None:
        self._http.close()

    def fetch_notice_list(
        self, start: date, end: date, upp_type: str, page: int, page_size: int = 100
    ) -> LHListPage:
        """공고 목록 한 쪽. `upp_type`은 상위 유형 코드(06 임대, 13 주거복지)."""
        data = self._get_json(
            self.list_url,
            {
                "PG_SZ": str(page_size),
                "PAGE": str(page),
                "UPP_AIS_TP_CD": upp_type,
                "PAN_ST_DT": start.strftime("%Y%m%d"),
                "PAN_ED_DT": end.strftime("%Y%m%d"),
            },
        )
        rows = [row for block in data for row in block.get("dsList", []) or []]
        all_count = int(rows[0].get("ALL_CNT", 0)) if rows else 0
        return LHListPage(rows=rows, all_count=all_count)

    def fetch_notice_detail(self, params: Mapping[str, str]) -> list[dict[str, Any]]:
        """공고 상세 응답 원값(블록 목록). `params`는 목록 행의 식별 코드들이다."""
        return self._get_json(self.detail_url, dict(params))

    def fetch_notice_supply(self, params: Mapping[str, str]) -> list[dict[str, Any]]:
        """공고 공급정보 응답 원값(블록 목록, 783). 요청 값은 상세와 같다."""
        return self._get_json(self.supply_url, dict(params))

    def fetch_attachment(self, url: str) -> bytes:
        """첨부 주소(API가 준 `lhFile.do`, 이미지 뷰어·이미지 경로)의 바이트."""
        response = self._request(url, None)
        return response.content

    def _get_json(self, url: str, params: dict[str, str]) -> list[dict[str, Any]]:
        response = self._request(url, {**params, "serviceKey": self._key})
        try:
            data = response.json()
        except ValueError:
            # 키 오류 등은 200 + XML로 온다. 본문은 담지 않는다
            raise ExternalServiceError(
                SERVICE, f"JSON 아닌 응답 {redact_url(url)}", status_code=200, retryable=False
            ) from None
        if not isinstance(data, list):
            raise ExternalServiceError(
                SERVICE,
                f"예상과 다른 응답 모양 {redact_url(url)}",
                status_code=200,
                retryable=False,
            )
        header = next((b["resHeader"][0] for b in data if b.get("resHeader")), {})
        if header and header.get("SS_CODE") != "Y":
            raise ExternalServiceError(
                SERVICE,
                f"응답 코드 {header.get('SS_CODE')} {redact_url(url)}",
                status_code=200,
                retryable=False,
            )
        return data

    def _request(self, url: str, params: dict[str, str] | None) -> httpx2.Response:
        retrying = Retrying(
            stop=stop_after_attempt(self._max_attempts),
            wait=wait_exponential(multiplier=self._wait_multiplier, max=30),
            retry=retry_if_exception(_is_retryable),
            before_sleep=_log_retry,
            sleep=self._sleep,
            reraise=True,
        )
        return retrying(self._get_once, url, params)

    def _get_once(self, url: str, params: dict[str, str] | None) -> httpx2.Response:
        self._wait_interval()
        shown = redact_url(url)
        # httpx 예외는 인증키가 든 요청 URL을 들고 있어 잇지 않는다(from None).
        # 첨부 주소는 쿼리(fileid)를 이미 갖고 있다. 빈 params라도 넘기면 httpx가 쿼리를 지운다
        try:
            if params is None:
                response = self._http.get(url)
            else:
                response = self._http.get(url, params=params)
        except httpx2.TimeoutException:
            raise ExternalServiceError(
                SERVICE, f"타임아웃 {shown}", status_code=None, retryable=True
            ) from None
        except httpx2.TransportError as e:
            raise ExternalServiceError(
                SERVICE, f"연결 오류 {type(e).__name__} {shown}", status_code=None, retryable=True
            ) from None
        status = response.status_code
        if status == 200:
            return response
        raise ExternalServiceError(
            SERVICE,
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

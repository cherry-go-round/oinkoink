"""Upstage Document Parse 호출. 응답 JSON을 그대로 돌려준다. 조항 변환은 `parse/`(225).

재시도: 429·5xx·타임아웃·연결 오류만, 최대 `upstage_max_attempts`번(지수 대기). 400·401·403 등은
다시 보내도 같고 크레딧만 쓰므로 바로 `ExternalServiceError`를 낸다. 요청 옵션(model·ocr·
output_formats 등)은 부르는 쪽이 정한다.
"""

import logging
from collections.abc import Mapping
from typing import Any, Self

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

SERVICE = "upstage"


def _is_retryable(error: BaseException) -> bool:
    return isinstance(error, ExternalServiceError) and error.retryable


def _log_retry(state: RetryCallState) -> None:
    error = state.outcome.exception() if state.outcome else None
    status = getattr(error, "status_code", None)
    logger.warning("upstage 재시도 %d회째 (status=%s)", state.attempt_number, status)


class UpstageClient:
    """동기 클라이언트. 배치(worker)에서만 쓴다. `with`로 열고 닫는다."""

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx2.Client | None = None,
        wait_multiplier: float = 5.0,
    ):
        self._api_key = require_secret(settings.upstage_api_key, "UPSTAGE_API_KEY")
        self._url = settings.upstage_base_url
        self._max_attempts = settings.upstage_max_attempts
        self._wait_multiplier = wait_multiplier
        self._http = http_client or httpx2.Client(timeout=settings.upstage_timeout_seconds)

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    def close(self) -> None:
        self._http.close()

    def fetch_parse_result(
        self, file_name: str, content: bytes, form: Mapping[str, str]
    ) -> dict[str, Any]:
        """파일 하나를 보내 파싱 결과 JSON을 받는다. 재시도 후에도 실패하면 예외를 올린다."""
        retrying = Retrying(
            stop=stop_after_attempt(self._max_attempts),
            wait=wait_exponential(multiplier=self._wait_multiplier, max=60),
            retry=retry_if_exception(_is_retryable),
            before_sleep=_log_retry,
            reraise=True,
        )
        return retrying(self._post_document, file_name, content, form)

    def _post_document(
        self, file_name: str, content: bytes, form: Mapping[str, str]
    ) -> dict[str, Any]:
        try:
            response = self._http.post(
                self._url,
                headers={"Authorization": f"Bearer {self._api_key}"},
                files={"document": (file_name, content)},
                data=dict(form),
            )
        except httpx2.TimeoutException as e:
            raise ExternalServiceError(SERVICE, "타임아웃", status_code=None, retryable=True) from e
        except httpx2.TransportError as e:
            raise ExternalServiceError(
                SERVICE, f"연결 오류 {type(e).__name__}", status_code=None, retryable=True
            ) from e

        status = response.status_code
        if status == 200:
            return response.json()
        # 응답 본문은 담지 않는다(요청 내용이 되돌아올 수 있다)
        raise ExternalServiceError(
            SERVICE, f"HTTP {status}", status_code=status, retryable=status == 429 or status >= 500
        )

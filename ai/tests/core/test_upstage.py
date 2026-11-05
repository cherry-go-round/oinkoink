from collections.abc import Callable

import httpx2
import pytest

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.core.upstage import UpstageClient

FAKE_KEY = "test-upstage-key-0000"
FORM = {"model": "document-parse", "ocr": "auto"}


def _client_with(
    make_settings, handler: Callable[[httpx2.Request], httpx2.Response]
) -> UpstageClient:
    settings = make_settings(upstage_api_key=FAKE_KEY, upstage_max_attempts=3)
    http = httpx2.Client(transport=httpx2.MockTransport(handler))
    return UpstageClient(settings, http_client=http, wait_multiplier=0)


def _responses(*statuses: int) -> tuple[Callable[[httpx2.Request], httpx2.Response], list]:
    """차례로 상태 코드를 돌려주는 가짜 Upstage. 받은 요청을 모은다."""
    seen: list[httpx2.Request] = []
    queue = list(statuses)

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        status = queue.pop(0) if len(queue) > 1 else queue[0]
        body = {"elements": [{"id": 0}]} if status == 200 else {"error": "x"}
        return httpx2.Response(status, json=body)

    return handler, seen


def test_success_sends_file_and_bearer(make_settings) -> None:
    handler, seen = _responses(200)

    with _client_with(make_settings, handler) as client:
        result = client.fetch_parse_result("notice.pdf", b"%PDF-1.7", FORM)

    assert result == {"elements": [{"id": 0}]}
    assert len(seen) == 1
    request = seen[0]
    assert request.headers["authorization"] == f"Bearer {FAKE_KEY}"
    body = request.read()
    assert b'name="document"; filename="notice.pdf"' in body
    assert b'name="model"' in body and b"document-parse" in body


def test_retries_5xx_then_succeeds(make_settings) -> None:
    handler, seen = _responses(503, 503, 200)

    with _client_with(make_settings, handler) as client:
        result = client.fetch_parse_result("notice.pdf", b"%PDF", FORM)

    assert result == {"elements": [{"id": 0}]}
    assert len(seen) == 3


def test_gives_up_after_max_attempts(make_settings) -> None:
    handler, seen = _responses(429)

    with _client_with(make_settings, handler) as client:
        with pytest.raises(ExternalServiceError) as error:
            client.fetch_parse_result("notice.pdf", b"%PDF", FORM)

    assert len(seen) == 3
    assert error.value.status_code == 429
    assert error.value.retryable is True


@pytest.mark.parametrize("status", [400, 401, 403, 422])
def test_client_error_is_not_retried(make_settings, status: int) -> None:
    handler, seen = _responses(status)

    with _client_with(make_settings, handler) as client:
        with pytest.raises(ExternalServiceError) as error:
            client.fetch_parse_result("notice.pdf", b"%PDF", FORM)

    assert len(seen) == 1
    assert error.value.retryable is False
    assert FAKE_KEY not in str(error.value)


def test_timeout_is_retried(make_settings) -> None:
    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise httpx2.ReadTimeout("slow", request=request)
        return httpx2.Response(200, json={"elements": []})

    with _client_with(make_settings, handler) as client:
        assert client.fetch_parse_result("notice.pdf", b"%PDF", FORM) == {"elements": []}
    assert calls == 2

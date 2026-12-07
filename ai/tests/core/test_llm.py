import json

import httpx2
import pytest

from oinkoink_ai.core.errors import ConfigError
from oinkoink_ai.core.llm import create_anthropic_client, create_llm_client

FAKE_KEY = "test-gms-key-0000"
FAKE_MESSAGE = {
    "id": "msg_test",
    "type": "message",
    "role": "assistant",
    "model": "claude-haiku-5-5",
    "content": [{"type": "text", "text": "ok"}],
    "stop_reason": "end_turn",
    "stop_sequence": None,
    "usage": {"input_tokens": 1, "output_tokens": 1},
}
MESSAGES_URL = "https://gateway.example.com/gmsapi/api.anthropic.com/v1/messages"


def _send_ping(make_settings, **values: object) -> tuple[httpx2.Request, object]:
    """가짜 GMS로 요청 하나를 보내고, 받은 요청과 클라이언트를 돌려준다."""
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200, json=FAKE_MESSAGE)

    settings = make_settings(
        **({"gms_api_key": FAKE_KEY, "gms_base_url": "https://gateway.example.com/gmsapi"} | values)
    )
    http = httpx2.Client(transport=httpx2.MockTransport(handler))
    client = create_llm_client(settings, http_client=http)
    message = client.messages.create(
        model=settings.gms_filter_model,
        max_tokens=1,
        messages=[{"role": "user", "content": "ping"}],
    )
    assert message.content[0].text == "ok"
    return seen[0], client


@pytest.mark.parametrize("base_url", [None, "https://gateway.example.com/gmsapi/"])
def test_anthropic_path_is_added_to_gms_base(make_settings, base_url: str | None) -> None:
    values = {} if base_url is None else {"gms_base_url": base_url}

    request, _ = _send_ping(make_settings, **values)

    assert str(request.url) == MESSAGES_URL


@pytest.mark.parametrize(
    "base_url",
    [
        "https://gateway.example.com/gmsapi/api.anthropic.com",
        "https://gateway.example.com/gmsapi/api.anthropic.com/v1/messages",
        "https://gateway.example.com/gmsapi/api.openai.com/v1",
    ],
)
def test_provider_path_in_base_url_is_rejected(make_settings, base_url: str) -> None:
    settings = make_settings(gms_api_key=FAKE_KEY, gms_base_url=base_url)

    with pytest.raises(ConfigError, match="GMS_BASE_URL"):
        create_llm_client(settings)


def test_client_sends_only_x_api_key(make_settings, monkeypatch: pytest.MonkeyPatch) -> None:
    # 셸에 남은 Anthropic 토큰이 섞여 나가지 않는지 함께 본다
    monkeypatch.setenv("ANTHROPIC_AUTH_TOKEN", "should-not-be-sent")

    request, client = _send_ping(make_settings, gms_timeout_seconds=120.0, gms_max_retries=1)

    assert client.max_retries == 1
    assert client.timeout == 120.0
    assert request.headers["x-api-key"] == FAKE_KEY
    assert "authorization" not in request.headers
    assert json.loads(request.read())["model"] == "claude-haiku-5-5"


def test_direct_client_only_with_provider_and_key(make_settings) -> None:
    """Claude API 직접 호출은 `anthropic` + 키일 때만(515). 키가 없으면 GMS로 동작한다."""
    assert create_anthropic_client(make_settings(anthropic_api_key="sk-ant-test")) is None
    assert create_anthropic_client(make_settings(llm_provider="anthropic")) is None
    client = create_anthropic_client(
        make_settings(llm_provider="anthropic", anthropic_api_key="sk-ant-test")
    )
    assert client is not None and client.max_retries == 0


def test_anthropic_key_is_masked_in_logs(make_settings) -> None:
    settings = make_settings(anthropic_api_key="sk-ant-secret")
    assert "sk-ant-secret" in settings.list_secret_values()

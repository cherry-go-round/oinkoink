from datetime import date
from urllib.parse import quote

import httpx2
import pytest

from oinkoink_ai.collect.base import redact_url
from oinkoink_ai.collect.lh_client import LHNoticeClient
from oinkoink_ai.core.errors import ConfigError, ExternalServiceError

from .conftest import FAKE_KEY, LIST_URL, FakeLH


def _client(make_settings, handler, **settings) -> tuple[LHNoticeClient, list[float]]:
    slept: list[float] = []
    client = LHNoticeClient(
        make_settings(**settings),
        http_client=httpx2.Client(transport=httpx2.MockTransport(handler)),
        wait_multiplier=0,
        sleep=slept.append,
    )
    return client, slept


def test_list_sends_period_and_decoded_key(make_settings, fake_lh: FakeLH) -> None:
    # 포털의 인코딩 키를 넣어도 한 번만 인코딩해 보낸다
    client, _ = _client(make_settings, fake_lh, data_go_kr_key=quote(FAKE_KEY + "+/=", safe=""))

    with client:
        page = client.fetch_notice_list(date(2026, 10, 1), date(2026, 10, 31), "06", 1, 2)

    assert [row["PAN_ID"] for row in page.rows] == ["0000061190", "2015122300020945"]
    assert page.all_count == 3
    params = fake_lh.requests[0].url.params
    assert params["PAN_ST_DT"] == "20261001"
    assert params["PAN_ED_DT"] == "20261031"
    assert params["UPP_AIS_TP_CD"] == "06"
    assert params["PAGE"] == "1" and params["PG_SZ"] == "2"
    assert params["serviceKey"] == FAKE_KEY + "+/="


def test_retries_5xx_then_succeeds(make_settings) -> None:
    statuses = [503, 502, 200]

    def handler(request: httpx2.Request) -> httpx2.Response:
        status = statuses.pop(0)
        if status != 200:
            return httpx2.Response(status)
        return httpx2.Response(200, json=[{"dsList": []}, {"resHeader": [{"SS_CODE": "Y"}]}])

    client, _ = _client(make_settings, handler)
    with client:
        page = client.fetch_notice_list(date(2026, 10, 1), date(2026, 10, 31), "06", 1)

    assert page.rows == [] and page.all_count == 0
    assert statuses == []


def test_4xx_fails_without_retry_and_hides_key(make_settings) -> None:
    calls = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        calls.append(request)
        return httpx2.Response(403)

    client, _ = _client(make_settings, handler)
    with client, pytest.raises(ExternalServiceError) as error:
        client.fetch_notice_list(date(2026, 10, 1), date(2026, 10, 31), "06", 1)

    assert len(calls) == 1
    assert error.value.retryable is False
    assert error.value.status_code == 403
    assert FAKE_KEY not in str(error.value)
    assert LIST_URL in str(error.value)


def test_xml_error_body_is_not_json(make_settings) -> None:
    # 키 오류는 200 + XML로 온다
    def handler(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(200, content=b"<OpenAPI_ServiceResponse>SERVICE KEY</...>")

    client, _ = _client(make_settings, handler)
    with client, pytest.raises(ExternalServiceError, match="JSON 아닌 응답") as error:
        client.fetch_notice_list(date(2026, 10, 1), date(2026, 10, 31), "06", 1)
    assert error.value.retryable is False


def test_failed_result_code(make_settings) -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(200, json=[{"resHeader": [{"SS_CODE": "N"}]}])

    client, _ = _client(make_settings, handler)
    with client, pytest.raises(ExternalServiceError, match="응답 코드 N"):
        client.fetch_notice_detail({"PAN_ID": "1"})


def test_waits_between_requests(make_settings, fake_lh: FakeLH) -> None:
    client, slept = _client(make_settings, fake_lh, lh_request_interval_seconds=1.0)

    with client:
        client.fetch_notice_list(date(2026, 10, 1), date(2026, 10, 31), "06", 1)
        client.fetch_notice_list(date(2026, 10, 1), date(2026, 10, 31), "06", 2)

    assert len(slept) == 1 and 0 < slept[0] <= 1.0


def test_missing_key_is_config_error(make_settings) -> None:
    with pytest.raises(ConfigError, match="DATA_GO_KR_KEY"):
        LHNoticeClient(make_settings(data_go_kr_key=None))


def test_redact_url_removes_service_key() -> None:
    url = "https://apis.example/list?PAGE=1&serviceKey=abc%2B&ServiceKey=x"
    assert redact_url(url) == "https://apis.example/list?PAGE=1"

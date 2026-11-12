"""판정 API 라우트(S15P31A303-273): -183 예시 요청, 응답 상태 4종, 503·시간 상한, 로그.

샘플 번들은 `fixtures/judgment_api/bundles.json`(README 참고)이다. 설정·번들·동시 계산 상한은
FastAPI 의존성을 바꿔 끼운다.
"""

import json
import logging
import threading
import time
from collections.abc import Callable, Iterator
from contextlib import nullcontext
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from oinkoink_ai.api.bundles import get_bundle_source, get_sample_bundle_store
from oinkoink_ai.api.judgments import JudgmentLimiter, get_judgment_limiter
from oinkoink_ai.core.config import Settings, get_settings
from oinkoink_ai.judgment import BatchResponse, DetailResponse, NoticeBundle
from oinkoink_ai.main import app

TESTS_DIR = Path(__file__).parents[1]
API_DIR = TESTS_DIR / "fixtures" / "judgment_api"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
DETAIL, BATCH = "/internal/judgments", "/internal/judgments/batch"
TRACK_KEYS = ("apply_track_id", "result", "best_scope_unit", "rank")


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def load_example(name: str) -> tuple[dict, dict]:
    return (
        load_json(API_DIR / f"{name}.request.json"),
        load_json(API_DIR / f"{name}.expected.json"),
    )


@pytest.fixture
def limiter() -> JudgmentLimiter:
    return JudgmentLimiter(4)


@pytest.fixture
def use_settings(limiter: JudgmentLimiter) -> Iterator[Callable[..., None]]:
    """설정을 바꿔 끼운다. 기본은 예시 샘플 폴더와 운영 시간 상한."""

    def apply(**changes: object) -> None:
        settings = Settings(**({"judgment_sample_dir": str(API_DIR)} | changes))
        app.dependency_overrides[get_settings] = lambda: settings

    apply()
    app.dependency_overrides[get_judgment_limiter] = lambda: limiter
    yield apply
    app.dependency_overrides.clear()


@pytest.fixture
def client(use_settings: Callable[..., None]) -> Iterator[TestClient]:
    # 요청마다 이벤트 루프를 새로 만들면 루프를 닫을 때 남은 계산 스레드를 기다려 시간 상한을 볼 수
    # 없다. 서버처럼 루프 하나를 유지한다
    with TestClient(app) as test_client:
        yield test_client


def use_finder(find: Callable[[str], NoticeBundle | None]) -> None:
    app.dependency_overrides[get_bundle_source] = lambda: lambda: nullcontext(find)


def wait_until_idle(limiter: JudgmentLimiter) -> None:
    """시간 상한으로 응답을 먼저 보낸 계산 스레드가 끝나 자리를 돌려줄 때까지 기다린다."""
    deadline = time.monotonic() + 5
    while not limiter.try_acquire():
        assert time.monotonic() < deadline, "계산 스레드가 끝나지 않았다"
        time.sleep(0.01)
    limiter.release()


# ---- -183 예시 --------------------------------------------------------------


@pytest.mark.parametrize("name", ["01-minsu-detail", "02-minsu-parents-income"])
def test_detail_examples_follow_contract(client: TestClient, name: str) -> None:
    request, expected = load_example(name)

    response = client.post(DETAIL, json=request)

    assert response.status_code == 200
    body = DetailResponse.model_validate(response.json())
    assert body.status == expected["status"]
    assert body.notice is not None
    assert body.notice.model_dump(mode="json") == expected["notice"]
    actual_tracks = [t.model_dump(mode="json", include=set(TRACK_KEYS)) for t in body.tracks]
    assert actual_tracks == expected["tracks"]
    assert body.judged is not None
    assert body.judged.notice_version_id == request["notice_version_id"]
    assert body.judged.profile_version == request["person"]["profile_version"]


def test_detail_accepts_catalog_states_and_relations(client: TestClient) -> None:
    """해당 없음 칸(`not_applicable_fields`)과 세대원 행의 카탈로그 관계 코드를 받는다(-414)."""
    request, _ = load_example("01-minsu-detail")
    request["person"]["not_applicable_fields"] = ["last_house_disposal_date"]
    request["person"]["members"].append(
        {
            "member_id": "P9",
            "relation": "GRANDPARENT",
            "facts": {},
            "unknown_fields": [],
            "not_applicable_fields": ["monthly_income"],
        }
    )

    response = client.post(DETAIL, json=request)

    assert response.status_code == 200
    assert response.json()["status"] == "JUDGED"


def test_detail_and_batch_accept_fact_history(client: TestClient) -> None:
    """프로필 시점별 값(`person.fact_history`, -624)을 422 없이 받는다. JSON 키는 `from`이다."""
    history = {
        "applicant_monthly_income": [
            {"from": "2026-09-03", "state": "ANSWERED", "value": 2500000},
            {"from": "2026-10-15", "state": "UNKNOWN"},
        ]
    }
    detail, _ = load_example("01-minsu-detail")
    batch, _ = load_example("04-list-batch")
    detail["person"]["fact_history"] = history
    batch["person"]["fact_history"] = history

    detail_response = client.post(DETAIL, json=detail)
    batch_response = client.post(BATCH, json=batch)

    assert detail_response.status_code == 200
    assert detail_response.json()["status"] == "JUDGED"
    assert batch_response.status_code == 200
    BatchResponse.model_validate(batch_response.json())


def test_not_supported_example(client: TestClient) -> None:
    request, expected = load_example("03-not-supported")

    response = client.post(DETAIL, json=request)

    assert response.status_code == 200
    assert response.json()["status"] == expected["status"] == "NOT_SUPPORTED"
    assert DetailResponse.model_validate(response.json()).tracks == []


def test_batch_example_follows_contract(client: TestClient) -> None:
    request, expected = load_example("04-list-batch")

    response = client.post(BATCH, json=request)

    assert response.status_code == 200
    body = BatchResponse.model_validate(response.json())
    assert body.request_id == expected["request_id"]
    assert len(body.results) == len(expected["results"])
    for actual, answer in zip(body.results, expected["results"], strict=True):
        assert actual.notice_version_id == answer["notice_version_id"]
        assert actual.status == answer["status"]
        if actual.status == "JUDGED":
            assert actual.notice is not None
            assert actual.notice.model_dump(mode="json") == answer["notice"]
            summary = [t.model_dump(mode="json") for t in actual.tracks_summary]
            assert summary == answer["tracks_summary"]
        else:
            assert actual.notice is None and actual.tracks_summary == []


# ---- 응답 상태 -------------------------------------------------------------


def test_unknown_notice_version_is_not_ready(client: TestClient) -> None:
    request, _ = load_example("01-minsu-detail")

    response = client.post(DETAIL, json=request | {"notice_version_id": "NV-NONE-1"})

    assert response.status_code == 200
    assert response.json()["status"] == "NOT_READY"


def test_db_source_failure_is_error_for_every_notice(
    client: TestClient, use_settings: Callable[..., None]
) -> None:
    # 샘플 폴더가 없으면 DB를 읽는다. 비밀번호가 없어 연결을 열지 못한다(ConfigError)
    use_settings(judgment_sample_dir=None, postgres_password=None)
    detail_request, _ = load_example("01-minsu-detail")
    batch_request, _ = load_example("04-list-batch")

    detail = client.post(DETAIL, json=detail_request)
    batch = client.post(BATCH, json=batch_request)

    assert (detail.status_code, detail.json()["status"]) == (200, "ERROR")
    assert batch.status_code == 200
    assert [r["status"] for r in batch.json()["results"]] == ["ERROR"] * 3


def test_unexpected_error_is_error_for_that_notice_only(client: TestClient) -> None:
    def find(notice_version_id: str) -> NoticeBundle | None:
        raise RuntimeError(f"{notice_version_id} 읽기 실패")

    use_finder(find)
    detail_request, _ = load_example("01-minsu-detail")
    batch_request, _ = load_example("04-list-batch")

    detail = client.post(DETAIL, json=detail_request)
    batch = client.post(BATCH, json=batch_request)

    assert detail.status_code == 200
    assert DetailResponse.model_validate(detail.json()).status == "ERROR"
    assert batch.status_code == 200
    assert [r["status"] for r in batch.json()["results"]] == ["ERROR"] * 3


def test_batch_keeps_going_after_one_error(client: TestClient) -> None:
    real = get_sample_bundle_store(str(API_DIR)).find_bundle

    def find(notice_version_id: str) -> NoticeBundle | None:
        if notice_version_id == "NV-SH428-1":
            raise RuntimeError("읽기 실패")
        return real(notice_version_id)

    use_finder(find)
    request, _ = load_example("04-list-batch")

    body = client.post(BATCH, json=request).json()

    assert [r["status"] for r in body["results"]] == ["JUDGED", "ERROR", "NOT_SUPPORTED"]


def test_unknown_schema_version_is_needs_review(
    client: TestClient, use_settings: Callable[..., None], tmp_path: Path
) -> None:
    sample = load_json(SAMPLE_DIR / "jeju-youth-purchase.json")
    sample["notice_version"][0]["schema_version"] = "9.9"
    (tmp_path / "sample.json").write_text(json.dumps(sample, ensure_ascii=False), "utf-8")
    entry = {"file": "sample.json", "judgment_enabled": True, "has_published_revision": True}
    (tmp_path / "bundles.json").write_text(json.dumps({"NV-M08-1": entry}), "utf-8")
    use_settings(judgment_sample_dir=str(tmp_path))
    request, _ = load_example("01-minsu-detail")

    response = client.post(DETAIL, json=request)

    assert response.status_code == 200
    body = DetailResponse.model_validate(response.json())
    assert body.status == "JUDGED"
    assert body.judged is not None and body.judged.schema_version == "9.9"
    assert [(t.result, t.main_reason, t.conditions) for t in body.tracks] == [
        ("NEEDS_REVIEW", "UNSUPPORTED", [])
    ]


def test_batch_over_100_items_is_rejected(client: TestClient) -> None:
    request, _ = load_example("04-list-batch")
    request["items"] = [{"notice_version_id": f"NV-X{i}-1"} for i in range(101)]

    assert client.post(BATCH, json=request).status_code == 422


# ---- 과부하·시간 상한 ------------------------------------------------------


def test_overloaded_returns_503(client: TestClient, limiter: JudgmentLimiter) -> None:
    while limiter.try_acquire():
        pass
    request, _ = load_example("01-minsu-detail")

    detail = client.post(DETAIL, json=request)
    batch = client.post(BATCH, json=load_example("04-list-batch")[0])

    assert detail.status_code == 503
    assert batch.status_code == 503


def test_detail_over_time_limit_returns_504(
    client: TestClient, use_settings: Callable[..., None], limiter: JudgmentLimiter
) -> None:
    use_settings(judgment_detail_timeout_seconds=0.05)
    release = threading.Event()

    def find(_: str) -> NoticeBundle | None:
        release.wait(5)
        return None

    use_finder(find)
    request, _ = load_example("01-minsu-detail")

    started = time.monotonic()
    response = client.post(DETAIL, json=request)
    elapsed = time.monotonic() - started
    release.set()

    assert response.status_code == 504
    # 계산이 끝나기를 기다리지 않고 상한에서 바로 응답했다
    assert elapsed < 1
    wait_until_idle(limiter)


def test_batch_over_time_limit_stops_between_notices(
    client: TestClient, use_settings: Callable[..., None], limiter: JudgmentLimiter
) -> None:
    use_settings(judgment_batch_timeout_seconds=0.05)
    release = threading.Event()
    calls: list[str] = []

    def find(notice_version_id: str) -> NoticeBundle | None:
        calls.append(notice_version_id)
        release.wait(5)
        return None

    use_finder(find)
    request, _ = load_example("04-list-batch")

    started = time.monotonic()
    response = client.post(BATCH, json=request)
    elapsed = time.monotonic() - started
    release.set()
    wait_until_idle(limiter)

    assert response.status_code == 504
    # 계산이 끝나기를 기다리지 않고 상한에서 바로 응답했다
    assert elapsed < 1
    # 첫 공고 계산 중에 상한이 지나 나머지 두 공고는 계산하지 않았다
    assert calls == ["NV-M08-1"]


# ---- 로그 -------------------------------------------------------------------


def test_logs_have_no_person_values(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    request, _ = load_example("01-minsu-detail")
    person_values = [request["person"]["facts"]["birth_date"], "2800000"]

    def find(_: str) -> NoticeBundle | None:
        raise ValueError(f"birth_date={person_values[0]} monthly_income={person_values[1]}")

    with caplog.at_level(logging.INFO, logger="oinkoink_ai"):
        client.post(DETAIL, json=request)
        use_finder(find)
        client.post(DETAIL, json=request)

    assert "status=JUDGED" in caplog.text
    assert "error=ValueError" in caplog.text
    for value in person_values:
        assert value not in caplog.text

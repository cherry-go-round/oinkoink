"""배치 트리거 API(294): 202 접수, 같은 slot_key는 기존 배치(200), 진행 중이면 409, DB 장애 503.

DB 연결 의존성(`get_batch_connection`)을 바꿔 끼운다. 접수 규칙은 `-m db`로 실제 PostgreSQL에서
본다.
"""

from collections.abc import Iterator
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from oinkoink_ai.api.batches import get_batch_connection
from oinkoink_ai.core.config import Settings, get_settings
from oinkoink_ai.main import app
from oinkoink_ai.store.jobs import finish_interrupted_batch_jobs, start_next_batch_job

URL = "/internal/batches"


@contextmanager
def _client(conn) -> Iterator[TestClient]:
    app.dependency_overrides[get_batch_connection] = lambda: conn
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_blank_slot_key_is_rejected() -> None:
    with _client(object()) as client:
        response = client.post(URL, json={"kind": "DAILY", "slot_key": "  "})
    assert response.status_code == 422


def test_db_down_is_503() -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(
        postgres_password="test-only-password", postgres_port=1
    )
    try:
        response = TestClient(app).post(URL, json={"kind": "DAILY", "slot_key": "DAILY:x"})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 503


@pytest.mark.db
def test_trigger_accepts_then_returns_same_slot(conn) -> None:
    with _client(conn) as client:
        first = client.post(URL, json={"kind": "DAILY", "slot_key": "DAILY:2026-11-01"})
        again = client.post(URL, json={"kind": "DAILY", "slot_key": "DAILY:2026-11-01"})

    assert first.status_code == 202 and first.json()["created"] is True
    assert first.json()["status"] == "QUEUED"
    assert again.status_code == 200 and again.json()["created"] is False
    assert again.json()["batch_job_id"] == first.json()["batch_job_id"]


@pytest.mark.db
def test_trigger_is_refused_while_another_batch_is_active(conn) -> None:
    with _client(conn) as client:
        first = client.post(URL, json={"kind": "DAILY", "slot_key": "DAILY:2026-11-01"})
        start_next_batch_job(conn)  # worker가 가져가 실행 중
        other = client.post(URL, json={"kind": "NEAR_DEADLINE", "slot_key": "NEAR:2026-11-02"})

    assert other.status_code == 409
    assert other.json()["detail"] == {
        "batch_job_id": first.json()["batch_job_id"],
        "status": "RUNNING",
    }


@pytest.mark.db
def test_trigger_is_accepted_after_interrupted_batch_is_closed(conn) -> None:
    """391: 끊긴 배치가 남으면 409, 워커 시작 때 닫으면 새 배치를 받는다."""
    with _client(conn) as client:
        client.post(URL, json={"kind": "DAILY", "slot_key": "DAILY:2026-11-01"})
        start_next_batch_job(conn)
        refused = client.post(URL, json={"kind": "DAILY", "slot_key": "DAILY:2026-11-02"})
        finish_interrupted_batch_jobs(conn)
        accepted = client.post(URL, json={"kind": "DAILY", "slot_key": "DAILY:2026-11-02"})

    assert refused.status_code == 409
    assert accepted.status_code == 202 and accepted.json()["created"] is True

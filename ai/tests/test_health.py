from fastapi.testclient import TestClient

from oinkoink_ai.main import app


def test_health_returns_up() -> None:
    client = TestClient(app)

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "UP"}

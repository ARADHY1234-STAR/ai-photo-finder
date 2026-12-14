from unittest.mock import patch
from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_liveness_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "alive"}


def test_v1_health_ok_when_dependencies_healthy() -> None:
    with (
        patch("app.api.v1.health.check_database_health", return_value=(True, "connected (pgvector ready)")),
        patch("app.api.v1.health.check_redis_health", return_value=(True, "connected")),
    ):
        response = client.get("/api/v1/health")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["services"]["database"]["healthy"] is True
    assert data["services"]["redis"]["healthy"] is True


def test_v1_health_degraded_when_dependency_down() -> None:
    with (
        patch("app.api.v1.health.check_database_health", return_value=(False, "connection refused")),
        patch("app.api.v1.health.check_redis_health", return_value=(True, "connected")),
    ):
        response = client.get("/api/v1/health")

    assert response.status_code == 503
    data = response.json()
    assert data["status"] == "degraded"
    assert data["services"]["database"]["healthy"] is False

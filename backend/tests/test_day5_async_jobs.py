from types import SimpleNamespace
import uuid

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app


client = TestClient(app)


def test_async_google_scan_queues_celery_task_and_job_status(monkeypatch) -> None:
    monkeypatch.setattr(settings, "GOOGLE_API_KEY", "test-api-key")
    dispatched: list[tuple] = []

    class _FakeTaskResult:
        id = "celery-task-google-123"

    def _fake_delay(*args, **kwargs):
        dispatched.append(args)
        return _FakeTaskResult()

    monkeypatch.setattr("app.api.v1.cloud_drive.scan_google_drive_task.delay", _fake_delay)

    resp = client.post(
        "/api/v1/cloud/google/scan",
        json={
            "folder_id_or_url": "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp",
            "use_public_api_key": True,
            "async_mode": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["async"] is True
    assert data["status"] == "queued"
    assert data["celery_task_id"] == "celery-task-google-123"
    assert len(dispatched) == 1

    job_resp = client.get(f"/api/v1/jobs/{data['job_id']}")
    assert job_resp.status_code == 200
    job_data = job_resp.json()
    assert job_data["id"] == data["job_id"]
    assert job_data["job_type"] == "ingest_google_drive"
    assert job_data["status"] == "queued"
    assert job_data["celery_task_id"] == "celery-task-google-123"


def test_get_job_returns_404_for_missing_id() -> None:
    resp = client.get(f"/api/v1/jobs/{uuid.uuid4()}")
    assert resp.status_code == 404


def test_async_onedrive_export_queues_celery_task(monkeypatch) -> None:
    fake_conn = SimpleNamespace(id=uuid.uuid4())
    monkeypatch.setattr("app.api.v1.cloud_onedrive._get_onedrive_connection", lambda db, uid, cid=None: fake_conn)

    class _FakeTaskResult:
        id = "celery-task-od-export-456"

    monkeypatch.setattr(
        "app.api.v1.cloud_onedrive.export_onedrive_task.delay",
        lambda *args, **kwargs: _FakeTaskResult(),
    )

    resp = client.post(
        "/api/v1/cloud/onedrive/export",
        json={
            "photo_ids": [str(uuid.uuid4())],
            "destination_folder_name": "Async OneDrive Export",
            "async_mode": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["async"] is True
    assert data["status"] == "queued"
    assert data["celery_task_id"] == "celery-task-od-export-456"

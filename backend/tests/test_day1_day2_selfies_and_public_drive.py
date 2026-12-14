from types import SimpleNamespace
import uuid

from fastapi.testclient import TestClient

from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.services.local_ingestion import get_current_user
from app.services.search_service import _assign_distinct_faces


client = TestClient(app)


def test_assign_distinct_faces_requires_separate_faces() -> None:
    # Both selfies only match the same face_id -> cannot satisfy co-occurrence
    assert _assign_distinct_faces([[("f1", 0.9)], [("f1", 0.85)]]) is None

    # Two distinct faces available -> picks highest-total distinct assignment
    assigned = _assign_distinct_faces(
        [
            [("f1", 0.9), ("f2", 0.6)],
            [("f1", 0.85), ("f2", 0.8)],
        ]
    )
    assert assigned is not None
    assert len(assigned) == 2
    assert assigned[0][0] != assigned[1][0]


def test_search_selfies_rejects_more_than_five_files() -> None:
    files = [("files", (f"s{i}.jpg", b"fake-jpeg", "image/jpeg")) for i in range(6)]
    response = client.post("/api/v1/search/selfies", files=files)
    assert response.status_code == 422
    assert "between 1 and 5" in response.json()["detail"]


def test_public_drive_scan_requires_api_key_when_requested(monkeypatch) -> None:
    monkeypatch.setattr(settings, "GOOGLE_API_KEY", "")
    app.dependency_overrides[get_db] = lambda: None
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=uuid.uuid4())
    try:
        response = client.post(
            "/api/v1/cloud/google/scan",
            json={
                "folder_id_or_url": "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp",
                "use_public_api_key": True,
            },
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
    assert response.status_code == 400
    assert "GOOGLE_API_KEY" in response.json()["detail"]

import io
import uuid
import zipfile
from pathlib import Path
from unittest.mock import patch

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import delete

from app.ai.face_engine import DetectedFace, l2_normalize
from app.db.models import User
from app.db.session import SessionLocal
from app.main import app
from app.services.local_ingestion import get_current_user


client = TestClient(app)


def _make_vec(seed: int) -> list[float]:
    rng = np.random.default_rng(seed)
    base = np.zeros(512, dtype=np.float32)
    base[seed % 500] = 1.0
    return l2_normalize(base + rng.normal(0.0, 0.01, 512).astype(np.float32)).tolist()


def test_end_to_end_workflow(tmp_path: Path) -> None:
    db = SessionLocal()
    e2e_user = User(email=f"e2e-{uuid.uuid4()}@aiphotofinder.dev", display_name="E2E Isolated")
    db.add(e2e_user)
    db.commit()
    db.refresh(e2e_user)

    # 1. Create a temporary local photo folder with 3 distinct images
    photo_dir = tmp_path / "e2e_album"
    photo_dir.mkdir()
    for idx, color in enumerate([(20, 40, 80), (80, 40, 20), (30, 90, 50)], start=1):
        img = Image.new("RGB", (320, 240), color=color)
        draw = ImageDraw.Draw(img)
        draw.ellipse([80, 60, 160, 140], fill=(240, 220, 200))
        img.save(photo_dir / f"photo_{idx}.jpg", format="JPEG")

    vec_alice = _make_vec(11)
    vec_bob = _make_vec(77)

    def fake_detect(image_path: Path, **kwargs):
        name = image_path.name
        if name == "photo_1.jpg":
            return [DetectedFace(0.1, 0.1, 0.2, 0.2, 0.96, None, vec_alice)]
        if name == "photo_2.jpg":
            return [
                DetectedFace(0.1, 0.1, 0.2, 0.2, 0.95, None, vec_alice),
                DetectedFace(0.5, 0.1, 0.2, 0.2, 0.94, None, vec_bob),
            ]
        return [DetectedFace(0.2, 0.2, 0.2, 0.2, 0.93, None, vec_bob)]

    try:
        app.dependency_overrides[get_current_user] = lambda: e2e_user
        if True:
            # 2. Health check
            h_res = client.get("/api/v1/health")
            assert h_res.status_code == 200

            # 3. Local folder scan with face detection
            with patch("app.ai.face_engine.FaceEngine.detect_and_embed", side_effect=fake_detect):
                scan_res = client.post(
                    "/api/v1/albums/local-scan",
                    json={"folder_path": str(photo_dir), "album_name": "E2E Trip", "run_face_detection": True},
                )
            assert scan_res.status_code == 200
            scan_data = scan_res.json()
            assert scan_data["ingested"] == 3
            assert scan_data["faces_detected"] == 4

            # 4. Cluster faces into Person records
            cluster_res = client.post(
                "/api/v1/persons/cluster",
                json={"min_cluster_size": 2, "cluster_selection_epsilon": 0.75},
            )
            assert cluster_res.status_code == 200
            assert cluster_res.json()["persons_created"] == 2

            # 5. List persons & rename
            persons = client.get("/api/v1/persons").json()
            assert len(persons) == 2
            p1_id = persons[0]["id"]
            p2_id = persons[1]["id"]
            rename_res = client.patch(f"/api/v1/persons/{p1_id}", json={"name": "E2E Person 1"})
            assert rename_res.status_code == 200
            assert rename_res.json()["is_named"] is True

            # 6. Multi-person AND search (photo_2 has both Alice & Bob)
            search_res = client.post(
                "/api/v1/search/persons",
                json={"include_all": [p1_id, p2_id], "include_any": [], "exclude": []},
            )
            assert search_res.status_code == 200
            matched = search_res.json()["results"]
            assert len(matched) == 1
            assert matched[0]["file_name"] == "photo_2.jpg"
            matched_photo_id = matched[0]["photo_id"]

            # 7. Group events
            ev_res = client.post("/api/v1/events/group?max_gap_hours=6.0")
            assert ev_res.status_code == 200
            assert ev_res.json()["count"] >= 1

            # 8. Create collection & export ZIP
            col_res = client.post(
                "/api/v1/collections",
                json={"name": "E2E Best Shots", "description": "Automated E2E", "photo_ids": [matched_photo_id]},
            )
            assert col_res.status_code == 200
            assert col_res.json()["share_token"]

            zip_res = client.post(
                "/api/v1/export/zip",
                json={"photo_ids": [matched_photo_id], "archive_name": "e2e_export.zip"},
            )
            assert zip_res.status_code == 200
            with zipfile.ZipFile(io.BytesIO(zip_res.content), "r") as zf:
                assert "photo_2.jpg" in zf.namelist()
    finally:
        app.dependency_overrides.pop(get_current_user, None)
        db.execute(delete(User).where(User.id == e2e_user.id))
        db.commit()
        db.close()

import os
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

from app.ai.face_engine import enhance_low_light_bgr
from app.core.config import settings
from app.db.models import Album, User
from app.db.session import SessionLocal
from app.main import app
from app.services.privacy_cleanup import cleanup_expired_session_data


client = TestClient(app)


def test_session_isolation_separates_albums_and_clear_session() -> None:
    sess_a = f"test-a-{uuid.uuid4().hex[:8]}"
    sess_b = f"test-b-{uuid.uuid4().hex[:8]}"

    with SessionLocal() as db:
        r1 = client.get("/api/v1/albums", headers={"X-Session-ID": sess_a})
        assert r1.status_code == 200
        assert r1.json() == []

        user_a = db.query(User).filter(User.email == f"session-{sess_a}@local.session").one()
        album_a = Album(
            user_id=user_a.id,
            provider="local",
            source_path_or_id="/tmp/a",
            name="Session A Album",
            status="completed",
        )
        db.add(album_a)
        db.commit()

    # Session A sees its album; Session B sees 0 albums
    list_a = client.get("/api/v1/albums", headers={"X-Session-ID": sess_a}).json()
    list_b = client.get("/api/v1/albums", headers={"X-Session-ID": sess_b}).json()
    assert len(list_a) == 1
    assert list_a[0]["name"] == "Session A Album"
    assert list_b == []

    # Clearing Session A deletes its album and session user
    cleared = client.delete("/api/v1/privacy/session", headers={"X-Session-ID": sess_a})
    assert cleared.status_code == 200
    assert cleared.json()["status"] == "cleared"
    assert cleared.json()["albums_removed"] == 1

    # Clean up Session B user
    client.delete("/api/v1/privacy/session", headers={"X-Session-ID": sess_b})


def test_ttl_cleanup_removes_expired_session_and_stale_cache(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(settings, "CACHE_DIR", str(tmp_path))
    stale_dir = tmp_path / "google_drive" / "old-album"
    stale_dir.mkdir(parents=True)
    stale_file = stale_dir / "old.jpg"
    stale_file.write_bytes(b"old-bytes")
    old_ts = time.time() - 7200
    os.utime(stale_file, (old_ts, old_ts))

    expired_sess = f"expired-{uuid.uuid4().hex[:8]}"
    with SessionLocal() as db:
        u = User(
            email=f"session-{expired_sess}@local.session",
            display_name="Expired",
            created_at=datetime.now(timezone.utc) - timedelta(hours=48),
        )
        db.add(u)
        db.commit()

        stats = cleanup_expired_session_data(db, session_ttl_hours=24, cache_ttl_minutes=60)
        assert stats["sessions_purged"] >= 1
        assert stats["stale_cache_files_removed"] >= 1
        assert not stale_file.exists()


def test_enhance_low_light_bgr_brightens_dark_frame() -> None:
    dark = np.full((64, 64, 3), 20, dtype=np.uint8)
    enhanced = enhance_low_light_bgr(dark)
    assert enhanced.shape == dark.shape
    assert float(np.mean(enhanced)) >= float(np.mean(dark))

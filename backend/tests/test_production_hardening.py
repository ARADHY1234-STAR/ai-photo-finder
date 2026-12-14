import io
import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.core.config import settings
from app.core.rate_limit import _MEM_WINDOWS, rate_limit
from app.db.models import Album, Photo, User
from app.db.session import SessionLocal
from app.main import app
from app.services.storage import delete_object, read_bytes, save_bytes


client = TestClient(app)


def test_rate_limiter_enforces_limit_and_retry_after(monkeypatch) -> None:
    monkeypatch.setattr(settings, "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr("app.core.rate_limit._check_redis", lambda *args: None)
    _MEM_WINDOWS.clear()

    dep = rate_limit("test_bucket", max_requests=2, window_seconds=60)
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/test",
        "headers": [(b"x-session-id", b"rl-user-1")],
        "client": ("127.0.0.1", 12345),
    }
    req = Request(scope)

    dep(req)
    dep(req)
    with pytest.raises(HTTPException) as exc_info:
        dep(req)
    assert exc_info.value.status_code == 429
    assert "Retry-After" in (exc_info.value.headers or {})


def test_thumbnail_and_zip_enforce_session_ownership(tmp_path) -> None:
    sess_a = f"media-a-{uuid.uuid4().hex[:8]}"
    sess_b = f"media-b-{uuid.uuid4().hex[:8]}"

    thumb_file = tmp_path / "thumb.jpg"
    thumb_file.write_bytes(b"\xff\xd8\xff\xe0fake-jpeg-thumb")

    # Ensure both sessions exist
    client.get("/api/v1/albums", headers={"X-Session-ID": sess_a})
    client.get("/api/v1/albums", headers={"X-Session-ID": sess_b})

    with SessionLocal() as db:
        user_a = db.query(User).filter(User.email == f"session-{sess_a}@local.session").one()
        album_a = Album(
            user_id=user_a.id,
            provider="local",
            source_path_or_id=str(tmp_path),
            name="Private Album",
            status="completed",
        )
        db.add(album_a)
        db.flush()
        photo_a = Photo(
            album_id=album_a.id,
            file_name="private.jpg",
            source_ref=str(thumb_file),
            mime_type="image/jpeg",
            file_size_bytes=thumb_file.stat().st_size,
            sha256_hash=uuid.uuid4().hex,
            thumbnail_path=str(thumb_file),
            processing_status="ai_done",
        )
        db.add(photo_a)
        db.commit()
        photo_id = str(photo_a.id)

    try:
        # Session B cannot access Session A's thumbnail or ZIP
        r_thumb_b = client.get(
            f"/api/v1/photos/{photo_id}/thumbnail",
            headers={"X-Session-ID": sess_b},
        )
        assert r_thumb_b.status_code == 404

        r_zip_b = client.post(
            "/api/v1/export/zip",
            headers={"X-Session-ID": sess_b},
            json={"photo_ids": [photo_id]},
        )
        assert r_zip_b.status_code == 404

        # Session A can access via cookie (as browser <img> tags do)
        r_thumb_a = client.get(
            f"/api/v1/photos/{photo_id}/thumbnail",
            cookies={"ai_photo_session": sess_a},
        )
        assert r_thumb_a.status_code == 200
    finally:
        client.delete("/api/v1/privacy/session", headers={"X-Session-ID": sess_a})
        client.delete("/api/v1/privacy/session", headers={"X-Session-ID": sess_b})


def test_storage_local_and_s3_dispatch(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(settings, "STORAGE_BACKEND", "local")
    monkeypatch.setattr(settings, "STORAGE_ROOT", str(tmp_path))

    ref = save_bytes("thumbnails/test.jpg", b"hello-img")
    assert read_bytes(ref) == b"hello-img"
    delete_object(ref)
    assert not (tmp_path / "thumbnails/test.jpg").exists()

    calls: list[tuple[str, str, str]] = []

    class _FakeS3:
        def put_object(self, Bucket, Key, Body, ContentType):
            calls.append(("put", Bucket, Key))

        def get_object(self, Bucket, Key):
            calls.append(("get", Bucket, Key))
            return {"Body": io.BytesIO(b"s3-bytes")}

        def delete_object(self, Bucket, Key):
            calls.append(("del", Bucket, Key))

    monkeypatch.setattr(settings, "STORAGE_BACKEND", "s3")
    monkeypatch.setattr(settings, "S3_BUCKET", "my-photo-bucket")
    monkeypatch.setattr("app.services.storage._get_s3_client", lambda: _FakeS3())

    s3_ref = save_bytes("thumbnails/x.jpg", b"s3-bytes")
    assert s3_ref == "s3://my-photo-bucket/thumbnails/x.jpg"
    assert read_bytes(s3_ref) == b"s3-bytes"
    delete_object(s3_ref)
    assert calls == [
        ("put", "my-photo-bucket", "thumbnails/x.jpg"),
        ("get", "my-photo-bucket", "thumbnails/x.jpg"),
        ("del", "my-photo-bucket", "thumbnails/x.jpg"),
    ]

from types import SimpleNamespace
import uuid

import pytest

from app.core.config import settings
from app.services.onedrive import (
    build_microsoft_auth_url,
    encode_onedrive_share_id,
    export_photos_to_onedrive_folder,
)


def test_encode_onedrive_share_id_format() -> None:
    token = encode_onedrive_share_id("https://1drv.ms/f/s!ExampleToken123")
    assert token.startswith("u!")
    assert "=" not in token


def test_build_microsoft_auth_url(monkeypatch) -> None:
    monkeypatch.setattr(settings, "MICROSOFT_CLIENT_ID", "test-ms-client-id")
    monkeypatch.setattr(settings, "MICROSOFT_TENANT_ID", "common")
    auth_url, state = build_microsoft_auth_url(state="state-123")
    assert "login.microsoftonline.com/common/oauth2/v2.0/authorize" in auth_url
    assert "client_id=test-ms-client-id" in auth_url
    assert "Files.ReadWrite" in auth_url
    assert state == "state-123"


class _FakeHttpResponse:
    def __init__(self, payload: dict, status_code: int = 200):
        self._payload = payload
        self.status_code = status_code

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")

    def json(self) -> dict:
        return self._payload


class _FakeScalarsResult:
    def __init__(self, items):
        self._items = items

    def scalars(self):
        return self

    def all(self):
        return self._items


class _FakeDB:
    def __init__(self, photos):
        self._photos = photos

    def execute(self, stmt):
        return _FakeScalarsResult(self._photos)


def test_export_onedrive_creates_folder_copies_and_anonymous_edit_link(monkeypatch) -> None:
    recorded_posts: list[tuple[str, dict]] = []

    class _FakeHttpxClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url: str, headers=None, json=None):
            recorded_posts.append((url, json or {}))
            if url.endswith("/root/children"):
                return _FakeHttpResponse(
                    {
                        "id": "od-folder-1",
                        "name": "Party Matches",
                        "parentReference": {"driveId": "drive-dest"},
                        "webUrl": "https://onedrive.live.com/default",
                    }
                )
            if "/items/item-2/copy" in url:
                return _FakeHttpResponse({}, status_code=403)
            if url.endswith("/copy"):
                return _FakeHttpResponse({}, status_code=202)
            if url.endswith("/createLink"):
                return _FakeHttpResponse(
                    {"link": {"webUrl": "https://1drv.ms/f/s!AnonymousEditLink"}}
                )
            raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr("app.services.onedrive.get_valid_onedrive_token", lambda db, conn: "fake-token")
    monkeypatch.setattr("app.services.onedrive.httpx.Client", _FakeHttpxClient)

    od_album = SimpleNamespace(provider="onedrive")
    photos = [
        SimpleNamespace(
            id=uuid.uuid4(),
            source_ref="drive-src:item-1",
            file_name="a.jpg",
            mime_type="image/jpeg",
            album=od_album,
        ),
        SimpleNamespace(
            id=uuid.uuid4(),
            source_ref="drive-src:item-2",
            file_name="b.jpg",
            mime_type="image/jpeg",
            album=od_album,
        ),
    ]

    result = export_photos_to_onedrive_folder(
        db=_FakeDB(photos),
        connection=SimpleNamespace(id=uuid.uuid4()),
        photo_ids=[p.id for p in photos],
        destination_folder_name="Party Matches",
        create_share_link=True,
        share_type="edit",
    )

    assert result["destination_folder_id"] == "od-folder-1"
    assert result["exported_count"] == 1
    assert result["failed_count"] == 1
    assert result["share_url"] == "https://1drv.ms/f/s!AnonymousEditLink"
    assert result["share_type"] == "edit"

    link_calls = [body for url, body in recorded_posts if url.endswith("/createLink")]
    assert link_calls == [{"type": "edit", "scope": "anonymous"}]


def test_export_onedrive_rejects_invalid_share_type() -> None:
    with pytest.raises(ValueError, match="share_type"):
        export_photos_to_onedrive_folder(
            db=_FakeDB([]),
            connection=SimpleNamespace(id=uuid.uuid4()),
            photo_ids=[],
            destination_folder_name="Test",
            share_type="owner",
        )

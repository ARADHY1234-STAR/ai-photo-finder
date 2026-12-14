from types import SimpleNamespace
import uuid

import pytest

from app.services.google_drive import export_photos_to_drive_folder


class _FakeExecute:
    def __init__(self, result):
        self._result = result

    def execute(self):
        return self._result


class _FakeFilesResource:
    def __init__(self, fail_id: str | None = None):
        self.created_folders = []
        self.copied_files = []
        self.fail_id = fail_id

    def create(self, body=None, fields=None, media_body=None):
        self.created_folders.append(body)
        return _FakeExecute({"id": "dest-folder-123", "webViewLink": "https://drive.google.com/drive/folders/dest-folder-123"})

    def copy(self, fileId=None, body=None, supportsAllDrives=False):
        if self.fail_id and fileId == self.fail_id:
            raise RuntimeError("Simulated Drive copy error")
        self.copied_files.append((fileId, body, supportsAllDrives))
        return _FakeExecute({"id": f"copied-{fileId}"})


class _FakePermissionsResource:
    def __init__(self):
        self.created_permissions = []

    def create(self, fileId=None, body=None):
        self.created_permissions.append((fileId, body))
        return _FakeExecute({"id": "perm-anyone"})


class _FakeDriveService:
    def __init__(self, fail_id: str | None = None):
        self._files = _FakeFilesResource(fail_id=fail_id)
        self._perms = _FakePermissionsResource()

    def files(self):
        return self._files

    def permissions(self):
        return self._perms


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


def test_export_sets_anyone_writer_permission_and_handles_partial_failure(monkeypatch) -> None:
    fake_service = _FakeDriveService(fail_id="drive-file-2")
    monkeypatch.setattr("app.services.google_drive.get_valid_google_credentials", lambda db, conn: object())
    monkeypatch.setattr("app.services.google_drive.build", lambda *args, **kwargs: fake_service)

    drive_album = SimpleNamespace(provider="google_drive")
    photos = [
        SimpleNamespace(id=uuid.uuid4(), source_ref="drive-file-1", file_name="a.jpg", mime_type="image/jpeg", album=drive_album),
        SimpleNamespace(id=uuid.uuid4(), source_ref="drive-file-2", file_name="b.jpg", mime_type="image/jpeg", album=drive_album),
    ]

    result = export_photos_to_drive_folder(
        db=_FakeDB(photos),
        connection=SimpleNamespace(id=uuid.uuid4()),
        photo_ids=[p.id for p in photos],
        destination_folder_name="Matched Party Photos",
        create_share_link=True,
        share_role="writer",
    )

    assert result["destination_folder_id"] == "dest-folder-123"
    assert result["exported_count"] == 1
    assert result["failed_count"] == 1
    assert result["share_url"] == "https://drive.google.com/drive/folders/dest-folder-123"
    assert result["share_role"] == "writer"
    assert fake_service._perms.created_permissions == [
        ("dest-folder-123", {"type": "anyone", "role": "writer"})
    ]


def test_export_rejects_invalid_share_role() -> None:
    with pytest.raises(ValueError, match="share_role"):
        export_photos_to_drive_folder(
            db=_FakeDB([]),
            connection=SimpleNamespace(id=uuid.uuid4()),
            photo_ids=[],
            destination_folder_name="Test",
            share_role="owner",
        )

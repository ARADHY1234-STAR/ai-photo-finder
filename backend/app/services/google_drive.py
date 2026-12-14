import io
import logging
import re
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload, MediaIoBaseDownload
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.face_engine import FaceEngine, face_engine as default_face_engine
from app.core.config import settings
from app.core.security import decrypt_token, encrypt_token
from app.db.models import Album, CloudConnection, FaceDetection, Job, Photo
from app.services.image_utils import SUPPORTED_EXTENSIONS, process_image_file

logger = logging.getLogger(__name__)

GOOGLE_SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/drive.readonly",
    "https://www.googleapis.com/auth/drive.file",
]


def _client_config() -> dict[str, Any]:
    return {
        "web": {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": [settings.GOOGLE_REDIRECT_URI],
        }
    }


def _save_pkce_verifier(state: str, verifier: str | None) -> None:
    if not verifier or not state:
        return
    try:
        import redis

        r = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=2)
        r.setex(f"oauth_pkce:{state}", 600, verifier)
    except Exception:
        pass


def _pop_pkce_verifier(state: str | None) -> str | None:
    if not state:
        return None
    try:
        import redis

        r = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=2)
        val = r.get(f"oauth_pkce:{state}")
        if val:
            r.delete(f"oauth_pkce:{state}")
            return val.decode("utf-8") if isinstance(val, bytes) else str(val)
    except Exception:
        pass
    return None


def build_google_auth_url(state: str | None = None) -> tuple[str, str]:
    """Generate Google OAuth 2.0 authorization URL with PKCE verifier stored in Redis."""
    flow = Flow.from_client_config(
        _client_config(),
        scopes=GOOGLE_SCOPES,
        redirect_uri=settings.GOOGLE_REDIRECT_URI,
    )
    auth_url, generated_state = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",
        state=state,
    )
    _save_pkce_verifier(generated_state, getattr(flow, "code_verifier", None))
    return auth_url, generated_state


def exchange_google_code(code: str, state: str | None = None) -> dict[str, Any]:
    """Exchange authorization code for OAuth tokens and user email."""
    import os

    os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")
    flow = Flow.from_client_config(
        _client_config(),
        scopes=GOOGLE_SCOPES,
        redirect_uri=settings.GOOGLE_REDIRECT_URI,
    )
    verifier = _pop_pkce_verifier(state)
    if verifier:
        flow.code_verifier = verifier
    flow.fetch_token(code=code)
    creds = flow.credentials

    oauth2_service = build("oauth2", "v2", credentials=creds, cache_discovery=False)
    user_info = oauth2_service.userinfo().get().execute()

    return {
        "account_email": user_info.get("email"),
        "access_token": creds.token,
        "refresh_token": creds.refresh_token,
        "expiry": creds.expiry.replace(tzinfo=timezone.utc) if creds.expiry and creds.expiry.tzinfo is None else creds.expiry,
        "scopes": " ".join(creds.scopes or GOOGLE_SCOPES),
    }


def get_valid_google_credentials(db: Session, connection: CloudConnection) -> Credentials:
    """Return valid Google Credentials, refreshing and persisting if expired."""
    creds = Credentials(
        token=decrypt_token(connection.access_token_encrypted),
        refresh_token=decrypt_token(connection.refresh_token_encrypted) if connection.refresh_token_encrypted else None,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.GOOGLE_CLIENT_ID,
        client_secret=settings.GOOGLE_CLIENT_SECRET,
        scopes=(connection.scopes or "").split() or GOOGLE_SCOPES,
    )
    if connection.token_expires_at:
        creds.expiry = connection.token_expires_at.replace(tzinfo=None)

    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        connection.access_token_encrypted = encrypt_token(creds.token)
        if creds.expiry:
            connection.token_expires_at = creds.expiry.replace(tzinfo=timezone.utc)
        connection.status = "connected"
        db.commit()
        db.refresh(connection)

    return creds


def extract_drive_folder_id(folder_id_or_url: str) -> str:
    """Resolve a Drive folder ID from either a raw ID or a shared Google Drive URL."""
    raw = folder_id_or_url.strip()
    if raw == "root":
        return "root"

    match = re.search(r"/folders/([a-zA-Z0-9_-]+)", raw)
    if match:
        return match.group(1)

    match_id = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", raw)
    if match_id:
        return match_id.group(1)

    return raw


def _execute_with_backoff(request_fn: Any, max_retries: int = 4) -> Any:
    for attempt in range(max_retries):
        try:
            return request_fn()
        except HttpError as exc:
            status_code = getattr(exc.resp, "status", None)
            if status_code in (429, 500, 502, 503) and attempt < max_retries - 1:
                sleep_s = 2**attempt
                logger.warning("Google Drive API transient error %s; retrying in %ss", status_code, sleep_s)
                time.sleep(sleep_s)
                continue
            raise


def list_drive_folders(service: Any, parent_id: str = "root") -> list[dict[str, str]]:
    """List subfolders under a Google Drive parent folder."""
    folder_id = extract_drive_folder_id(parent_id)
    query = f"'{folder_id}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    folders: list[dict[str, str]] = []
    page_token: str | None = None

    while True:
        resp = _execute_with_backoff(
            lambda: service.files()
            .list(
                q=query,
                fields="nextPageToken, files(id, name)",
                pageSize=100,
                pageToken=page_token,
                supportsAllDrives=True,
                includeItemsFromAllDrives=True,
            )
            .execute()
        )
        for item in resp.get("files", []):
            folders.append({"id": item["id"], "name": item["name"]})
        page_token = resp.get("nextPageToken")
        if not page_token:
            break

    return folders


def list_drive_images_recursive(service: Any, folder_id: str) -> list[dict[str, Any]]:
    """Recursively list all supported image files inside a Google Drive folder."""
    queue = [extract_drive_folder_id(folder_id)]
    visited: set[str] = set()
    images: list[dict[str, Any]] = []

    while queue:
        current_id = queue.pop(0)
        if current_id in visited:
            continue
        visited.add(current_id)

        page_token: str | None = None
        while True:
            resp = _execute_with_backoff(
                lambda cid=current_id, pt=page_token: service.files()
                .list(
                    q=f"'{cid}' in parents and trashed = false",
                    fields="nextPageToken, files(id, name, mimeType, size)",
                    pageSize=200,
                    pageToken=pt,
                    supportsAllDrives=True,
                    includeItemsFromAllDrives=True,
                )
                .execute()
            )
            for item in resp.get("files", []):
                mime = item.get("mimeType", "")
                name = item.get("name", "")
                if mime == "application/vnd.google-apps.folder":
                    queue.append(item["id"])
                elif mime.startswith("image/") or Path(name).suffix.lower() in SUPPORTED_EXTENSIONS:
                    images.append(item)

            page_token = resp.get("nextPageToken")
            if not page_token:
                break

    return images


def _download_drive_file(service: Any, file_id: str, dest_path: Path) -> None:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    request = service.files().get_media(fileId=file_id, supportsAllDrives=True)
    with dest_path.open("wb") as fh:
        downloader = MediaIoBaseDownload(fh, request)
        done = False
        while not done:
            _, done = downloader.next_chunk()


def _build_drive_service(creds: Credentials | None = None, api_key: str | None = None) -> Any:
    """Build a Google Drive v3 client using OAuth credentials or a public API key."""
    if creds is not None:
        return build("drive", "v3", credentials=creds, cache_discovery=False)
    if api_key:
        return build("drive", "v3", developerKey=api_key, cache_discovery=False)
    raise ValueError("Either OAuth credentials or a Google API key is required.")


def ingest_google_drive_folder(
    db: Session,
    user_id: uuid.UUID,
    connection: CloudConnection | None,
    folder_id_or_url: str,
    album_name: str | None = None,
    run_face_detection: bool = True,
    engine: FaceEngine | None = None,
    api_key: str | None = None,
    existing_job_id: uuid.UUID | None = None,
) -> dict[str, object]:
    """Scan a Google Drive folder (or shared link), ingest images, and run face detection."""
    creds = get_valid_google_credentials(db, connection) if connection is not None else None
    resolved_api_key = api_key or (settings.GOOGLE_API_KEY if creds is None else None)
    service = _build_drive_service(creds=creds, api_key=resolved_api_key)
    folder_id = extract_drive_folder_id(folder_id_or_url)

    folder_meta = _execute_with_backoff(
        lambda: service.files().get(fileId=folder_id, fields="id, name", supportsAllDrives=True).execute()
    )
    resolved_name = album_name or folder_meta.get("name") or f"Drive Folder {folder_id[:8]}"

    album = db.execute(
        select(Album).where(
            Album.user_id == user_id,
            Album.provider == "google_drive",
            Album.source_path_or_id == folder_id,
        )
    ).scalar_one_or_none()

    if album is None:
        album = Album(
            user_id=user_id,
            connection_id=connection.id if connection is not None else None,
            provider="google_drive",
            source_path_or_id=folder_id,
            name=resolved_name,
            status="scanning",
        )
        db.add(album)
        db.commit()
        db.refresh(album)
    else:
        album.status = "scanning"
        db.commit()

    image_items = list_drive_images_recursive(service, folder_id)
    album.total_files_estimated = len(image_items)

    job = db.get(Job, existing_job_id) if existing_job_id is not None else None
    if job is None:
        job = Job(
            user_id=user_id,
            album_id=album.id,
            job_type="ingest_google_drive",
            status="running",
            total_items=len(image_items),
            started_at=datetime.now(timezone.utc),
        )
        db.add(job)
    else:
        job.album_id = album.id
        job.status = "running"
        job.total_items = len(image_items)
        job.processed_items = 0
        job.failed_items = 0
        job.started_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(job)

    active_engine = engine or default_face_engine
    thumb_dir = Path(settings.THUMBNAIL_DIR)
    cache_dir = Path(settings.CACHE_DIR) / "google_drive" / str(album.id)
    crops_dir = Path(settings.CACHE_DIR) / "face_crops"

    existing_refs = set(
        db.execute(select(Photo.source_ref).where(Photo.album_id == album.id)).scalars().all()
    )
    existing_hashes = set(
        db.execute(select(Photo.sha256_hash).where(Photo.album_id == album.id)).scalars().all()
    )

    ingested = 0
    skipped = 0
    faces_detected = 0
    failed = 0

    pending_items: list[tuple[str, str, str, Path]] = []
    for item in image_items:
        file_id = item["id"]
        file_name = item.get("name", f"{file_id}.jpg")
        if file_id in existing_refs:
            skipped += 1
            job.processed_items += 1
            continue
        local_file = cache_dir / f"{file_id}_{file_name}"
        pending_items.append((file_id, file_name, item.get("mimeType") or "image/jpeg", local_file))
    db.commit()

    thread_local = threading.local()

    def _download_worker(item_tuple: tuple[str, str, str, Path]) -> tuple[str, str, str, Path, Exception | None]:
        file_id, file_name, mime_type, local_file = item_tuple
        try:
            svc = getattr(thread_local, "drive_service", None)
            if svc is None:
                svc = _build_drive_service(creds=creds, api_key=resolved_api_key)
                thread_local.drive_service = svc
            _download_drive_file(svc, file_id, local_file)
            return file_id, file_name, mime_type, local_file, None
        except Exception as exc:
            return file_id, file_name, mime_type, local_file, exc

    batch_size = 12
    with ThreadPoolExecutor(max_workers=6) as pool:
        for start in range(0, len(pending_items), batch_size):
            batch = pending_items[start : start + batch_size]
            futures = [pool.submit(_download_worker, it) for it in batch]

            for fut in as_completed(futures):
                file_id, file_name, mime_type, local_file, dl_err = fut.result()
                if dl_err is not None:
                    logger.exception("Failed downloading Drive file %s: %s", file_id, dl_err)
                    failed += 1
                    job.failed_items += 1
                    job.processed_items += 1
                    db.commit()
                    continue

                try:
                    photo_id = uuid.uuid4()
                    meta = process_image_file(local_file, thumb_dir, str(photo_id))

                    if meta["sha256_hash"] in existing_hashes:
                        skipped += 1
                        job.processed_items += 1
                        local_file.unlink(missing_ok=True)
                        db.commit()
                        continue

                    existing_hashes.add(meta["sha256_hash"])
                    photo = Photo(
                        id=photo_id,
                        album_id=album.id,
                        file_name=file_name,
                        source_ref=file_id,
                        mime_type=mime_type,
                        file_size_bytes=meta["file_size_bytes"],
                        sha256_hash=meta["sha256_hash"],
                        perceptual_hash=meta["perceptual_hash"],
                        width=meta["width"],
                        height=meta["height"],
                        taken_at=meta["taken_at"],
                        gps_lat=meta["gps_lat"],
                        gps_lon=meta["gps_lon"],
                        camera_model=meta["camera_model"],
                        exif_json=meta["exif_json"],
                        blur_score=meta["blur_score"],
                        quality_score=meta["quality_score"],
                        thumbnail_path=meta["thumbnail_path"],
                        processing_status="ingested",
                    )
                    db.add(photo)
                    db.flush()

                    if run_face_detection:
                        detected = active_engine.detect_and_embed(
                            local_file,
                            save_crops_dir=crops_dir,
                            photo_id_str=str(photo.id),
                        )
                        for idx, face in enumerate(detected):
                            crop_file = crops_dir / f"{photo.id}_face_{idx}.jpg"
                            db.add(
                                FaceDetection(
                                    photo_id=photo.id,
                                    bbox_x=face.bbox_x,
                                    bbox_y=face.bbox_y,
                                    bbox_w=face.bbox_w,
                                    bbox_h=face.bbox_h,
                                    det_score=face.det_score,
                                    landmarks=face.landmarks,
                                    embedding=face.embedding,
                                    face_crop_path=str(crop_file) if crop_file.exists() else None,
                                )
                            )
                        faces_detected += len(detected)
                        photo.processing_status = "ai_done"

                    ingested += 1
                    job.processed_items += 1
                    db.commit()
                except Exception as exc:
                    db.rollback()
                    logger.exception("Failed ingesting Drive file %s: %s", file_id, exc)
                    failed += 1
                    job.failed_items += 1
                    job.processed_items += 1
                    db.commit()

    result_payload = {
        "album_id": str(album.id),
        "job_id": str(job.id),
        "album_name": resolved_name,
        "total_files": len(image_items),
        "ingested": ingested,
        "skipped": skipped,
        "faces_detected": faces_detected,
        "failed": failed,
    }
    album.status = "completed"
    album.last_scanned_at = datetime.now(timezone.utc)
    job.status = "completed"
    job.finished_at = datetime.now(timezone.utc)
    job.metadata_json = result_payload
    db.commit()

    return result_payload


def export_photos_to_drive_folder(
    db: Session,
    connection: CloudConnection,
    photo_ids: list[uuid.UUID],
    destination_folder_name: str,
    create_share_link: bool = True,
    share_role: str = "writer",
) -> dict[str, Any]:
    """Create a Google Drive folder, copy/upload matched photos into it, and return share link."""
    if share_role not in ("writer", "reader"):
        raise ValueError("share_role must be 'writer' or 'reader'")

    creds = get_valid_google_credentials(db, connection)
    service = build("drive", "v3", credentials=creds, cache_discovery=False)

    folder_metadata = {
        "name": destination_folder_name,
        "mimeType": "application/vnd.google-apps.folder",
    }
    created_folder = _execute_with_backoff(
        lambda: service.files().create(body=folder_metadata, fields="id, webViewLink").execute()
    )
    dest_folder_id = created_folder["id"]

    photos = db.execute(select(Photo).where(Photo.id.in_(photo_ids))).scalars().all()
    exported_count = 0
    failed_count = 0
    for photo in photos:
        album = photo.album
        try:
            if album and album.provider == "google_drive":
                _execute_with_backoff(
                    lambda pid=photo.source_ref, name=photo.file_name: service.files()
                    .copy(
                        fileId=pid,
                        body={"name": name, "parents": [dest_folder_id]},
                        supportsAllDrives=True,
                    )
                    .execute()
                )
                exported_count += 1
            else:
                local_path = Path(photo.source_ref)
                if local_path.exists():
                    media = MediaFileUpload(str(local_path), mimetype=photo.mime_type, resumable=True)
                    _execute_with_backoff(
                        lambda name=photo.file_name, m=media: service.files()
                        .create(
                            body={"name": name, "parents": [dest_folder_id]},
                            media_body=m,
                            fields="id",
                        )
                        .execute()
                    )
                    exported_count += 1
                else:
                    failed_count += 1
        except Exception as exc:
            logger.warning("Failed exporting photo %s to Drive: %s", photo.id, exc)
            failed_count += 1

    share_url = created_folder.get("webViewLink")
    if create_share_link:
        _execute_with_backoff(
            lambda: service.permissions()
            .create(
                fileId=dest_folder_id,
                body={"type": "anyone", "role": share_role},
            )
            .execute()
        )

    return {
        "destination_folder_id": dest_folder_id,
        "destination_folder_name": destination_folder_name,
        "exported_count": exported_count,
        "failed_count": failed_count,
        "share_url": share_url,
        "share_role": share_role if create_share_link else None,
    }

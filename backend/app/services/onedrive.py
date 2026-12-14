import base64
import logging
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.face_engine import FaceEngine, face_engine as default_face_engine
from app.core.config import settings
from app.core.security import decrypt_token, encrypt_token
from app.db.models import Album, CloudConnection, FaceDetection, Job, Photo
from app.services.image_utils import SUPPORTED_EXTENSIONS, process_image_file

logger = logging.getLogger(__name__)

GRAPH_BASE = "https://graph.microsoft.com/v1.0"
MICROSOFT_SCOPES = ["offline_access", "User.Read", "Files.ReadWrite"]


def _authority_base() -> str:
    tenant = settings.MICROSOFT_TENANT_ID or "common"
    return f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0"


def build_microsoft_auth_url(state: str | None = None) -> tuple[str, str]:
    """Generate Microsoft Entra ID OAuth 2.0 authorization URL."""
    resolved_state = state or uuid.uuid4().hex
    params = {
        "client_id": settings.MICROSOFT_CLIENT_ID,
        "response_type": "code",
        "redirect_uri": settings.MICROSOFT_REDIRECT_URI,
        "response_mode": "query",
        "scope": " ".join(MICROSOFT_SCOPES),
        "state": resolved_state,
        "prompt": "select_account",
    }
    return f"{_authority_base()}/authorize?{urlencode(params)}", resolved_state


def exchange_microsoft_code(code: str) -> dict[str, Any]:
    """Exchange authorization code for Microsoft Graph tokens and account email."""
    token_url = f"{_authority_base()}/token"
    payload = {
        "client_id": settings.MICROSOFT_CLIENT_ID,
        "client_secret": settings.MICROSOFT_CLIENT_SECRET,
        "code": code,
        "redirect_uri": settings.MICROSOFT_REDIRECT_URI,
        "grant_type": "authorization_code",
        "scope": " ".join(MICROSOFT_SCOPES),
    }
    with httpx.Client(timeout=20.0) as client:
        token_resp = client.post(token_url, data=payload)
        token_resp.raise_for_status()
        tokens = token_resp.json()

        access_token = tokens["access_token"]
        me_resp = client.get(
            f"{GRAPH_BASE}/me",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        me_resp.raise_for_status()
        me = me_resp.json()

    expires_in = int(tokens.get("expires_in", 3600))
    expiry = datetime.now(timezone.utc) + timedelta(seconds=expires_in)

    return {
        "account_email": me.get("mail") or me.get("userPrincipalName"),
        "access_token": access_token,
        "refresh_token": tokens.get("refresh_token"),
        "expiry": expiry,
        "scopes": tokens.get("scope") or " ".join(MICROSOFT_SCOPES),
    }


def get_valid_onedrive_token(db: Session, connection: CloudConnection) -> str:
    """Return a valid Microsoft Graph access token, refreshing if near expiry."""
    now = datetime.now(timezone.utc)
    if (
        connection.token_expires_at is None
        or connection.token_expires_at > now + timedelta(seconds=60)
        or not connection.refresh_token_encrypted
    ):
        return decrypt_token(connection.access_token_encrypted)

    refresh_token = decrypt_token(connection.refresh_token_encrypted)
    token_url = f"{_authority_base()}/token"
    payload = {
        "client_id": settings.MICROSOFT_CLIENT_ID,
        "client_secret": settings.MICROSOFT_CLIENT_SECRET,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
        "scope": connection.scopes or " ".join(MICROSOFT_SCOPES),
    }
    with httpx.Client(timeout=20.0) as client:
        resp = client.post(token_url, data=payload)
        resp.raise_for_status()
        tokens = resp.json()

    new_access = tokens["access_token"]
    expires_in = int(tokens.get("expires_in", 3600))
    connection.access_token_encrypted = encrypt_token(new_access)
    if tokens.get("refresh_token"):
        connection.refresh_token_encrypted = encrypt_token(tokens["refresh_token"])
    connection.token_expires_at = now + timedelta(seconds=expires_in)
    connection.status = "connected"
    db.commit()
    db.refresh(connection)
    return new_access


def encode_onedrive_share_id(sharing_url: str) -> str:
    """Encode a OneDrive/SharePoint sharing URL into a Graph /shares/{id} token."""
    raw_bytes = sharing_url.strip().encode("utf-8")
    encoded = base64.urlsafe_b64encode(raw_bytes).decode("ascii").rstrip("=")
    return f"u!{encoded}"


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def list_onedrive_folders(token: str, parent_id: str = "root") -> list[dict[str, str]]:
    """List child folders under a OneDrive parent folder."""
    url = (
        f"{GRAPH_BASE}/me/drive/root/children"
        if parent_id == "root"
        else f"{GRAPH_BASE}/me/drive/items/{parent_id}/children"
    )
    folders: list[dict[str, str]] = []
    with httpx.Client(timeout=20.0) as client:
        next_url: str | None = f"{url}?$select=id,name,folder&$top=100"
        while next_url:
            resp = client.get(next_url, headers=_auth_headers(token))
            resp.raise_for_status()
            data = resp.json()
            for item in data.get("value", []):
                if "folder" in item:
                    folders.append({"id": item["id"], "name": item["name"]})
            next_url = data.get("@odata.nextLink")
    return folders


def _resolve_onedrive_folder(client: httpx.Client, token: str, folder_id_or_url: str) -> tuple[str, str, str]:
    """Resolve a OneDrive folder ID or sharing URL to (drive_id, item_id, name)."""
    raw = folder_id_or_url.strip()
    if raw.startswith("http://") or raw.startswith("https://"):
        share_id = encode_onedrive_share_id(raw)
        resp = client.get(f"{GRAPH_BASE}/shares/{share_id}/driveItem", headers=_auth_headers(token))
    elif raw == "root":
        resp = client.get(f"{GRAPH_BASE}/me/drive/root", headers=_auth_headers(token))
    else:
        resp = client.get(f"{GRAPH_BASE}/me/drive/items/{raw}", headers=_auth_headers(token))

    resp.raise_for_status()
    item = resp.json()
    drive_id = item.get("parentReference", {}).get("driveId") or "me"
    item_id = item["id"]
    name = item.get("name") or f"OneDrive Folder {item_id[:8]}"
    return drive_id, item_id, name


def list_onedrive_images_recursive(
    token: str,
    drive_id: str,
    folder_item_id: str,
) -> list[dict[str, Any]]:
    """Recursively list all supported image files inside a OneDrive folder."""
    queue = [(drive_id, folder_item_id)]
    visited: set[tuple[str, str]] = set()
    images: list[dict[str, Any]] = []

    with httpx.Client(timeout=30.0) as client:
        while queue:
            cur_drive, cur_item = queue.pop(0)
            if (cur_drive, cur_item) in visited:
                continue
            visited.add((cur_drive, cur_item))

            if cur_drive == "me":
                next_url: str | None = f"{GRAPH_BASE}/me/drive/items/{cur_item}/children?$top=200"
            else:
                next_url = f"{GRAPH_BASE}/drives/{cur_drive}/items/{cur_item}/children?$top=200"

            while next_url:
                resp = client.get(next_url, headers=_auth_headers(token))
                resp.raise_for_status()
                data = resp.json()
                for item in data.get("value", []):
                    name = item.get("name", "")
                    if "folder" in item:
                        child_drive = item.get("parentReference", {}).get("driveId") or cur_drive
                        queue.append((child_drive, item["id"]))
                    elif "file" in item:
                        mime = item["file"].get("mimeType", "")
                        if mime.startswith("image/") or Path(name).suffix.lower() in SUPPORTED_EXTENSIONS:
                            images.append(
                                {
                                    "drive_id": item.get("parentReference", {}).get("driveId") or cur_drive,
                                    "id": item["id"],
                                    "name": name,
                                    "mimeType": mime or "image/jpeg",
                                    "download_url": item.get("@microsoft.graph.downloadUrl"),
                                }
                            )
                next_url = data.get("@odata.nextLink")

    return images


def _download_onedrive_file(
    client: httpx.Client,
    token: str,
    drive_id: str,
    item_id: str,
    download_url: str | None,
    dest_path: Path,
) -> None:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    url = download_url or (
        f"{GRAPH_BASE}/me/drive/items/{item_id}/content"
        if drive_id == "me"
        else f"{GRAPH_BASE}/drives/{drive_id}/items/{item_id}/content"
    )
    headers = {} if download_url else _auth_headers(token)
    with client.stream("GET", url, headers=headers, follow_redirects=True) as resp:
        resp.raise_for_status()
        with dest_path.open("wb") as fh:
            for chunk in resp.iter_bytes():
                fh.write(chunk)


def ingest_onedrive_folder(
    db: Session,
    user_id: uuid.UUID,
    connection: CloudConnection,
    folder_id_or_url: str,
    album_name: str | None = None,
    run_face_detection: bool = True,
    engine: FaceEngine | None = None,
    existing_job_id: uuid.UUID | None = None,
) -> dict[str, object]:
    """Scan a OneDrive folder or shared link, ingest images, and run face detection."""
    token = get_valid_onedrive_token(db, connection)
    with httpx.Client(timeout=30.0) as client:
        drive_id, folder_item_id, resolved_folder_name = _resolve_onedrive_folder(
            client, token, folder_id_or_url
        )

    resolved_name = album_name or resolved_folder_name
    source_key = f"{drive_id}:{folder_item_id}"

    album = db.execute(
        select(Album).where(
            Album.user_id == user_id,
            Album.provider == "onedrive",
            Album.source_path_or_id == source_key,
        )
    ).scalar_one_or_none()

    if album is None:
        album = Album(
            user_id=user_id,
            connection_id=connection.id,
            provider="onedrive",
            source_path_or_id=source_key,
            name=resolved_name,
            status="scanning",
        )
        db.add(album)
        db.commit()
        db.refresh(album)
    else:
        album.status = "scanning"
        db.commit()

    image_items = list_onedrive_images_recursive(token, drive_id, folder_item_id)
    album.total_files_estimated = len(image_items)

    job = db.get(Job, existing_job_id) if existing_job_id is not None else None
    if job is None:
        job = Job(
            user_id=user_id,
            album_id=album.id,
            job_type="ingest_onedrive",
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
    cache_dir = Path(settings.CACHE_DIR) / "onedrive" / str(album.id)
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

    pending_items: list[tuple[str, str, str, str, str | None, Path]] = []
    for item in image_items:
        item_ref = f"{item['drive_id']}:{item['id']}"
        file_name = item.get("name", f"{item['id']}.jpg")
        if item_ref in existing_refs:
            skipped += 1
            job.processed_items += 1
            continue
        local_file = cache_dir / f"{item['id']}_{file_name}"
        pending_items.append(
            (item["drive_id"], item["id"], file_name, item["mimeType"], item.get("download_url"), local_file)
        )
    db.commit()

    thread_local = threading.local()

    def _download_worker(
        item_tuple: tuple[str, str, str, str, str | None, Path],
    ) -> tuple[str, str, str, str, Path, Exception | None]:
        d_id, i_id, f_name, mime_type, dl_url, local_file = item_tuple
        try:
            http_client = getattr(thread_local, "http_client", None)
            if http_client is None:
                http_client = httpx.Client(timeout=60.0)
                thread_local.http_client = http_client
            _download_onedrive_file(http_client, token, d_id, i_id, dl_url, local_file)
            return f"{d_id}:{i_id}", f_name, mime_type, dl_url or "", local_file, None
        except Exception as exc:
            return f"{d_id}:{i_id}", f_name, mime_type, dl_url or "", local_file, exc

    batch_size = 12
    with ThreadPoolExecutor(max_workers=6) as pool:
        for start in range(0, len(pending_items), batch_size):
            batch = pending_items[start : start + batch_size]
            futures = [pool.submit(_download_worker, it) for it in batch]

            for fut in as_completed(futures):
                source_ref, file_name, mime_type, _, local_file, dl_err = fut.result()
                if dl_err is not None:
                    logger.exception("Failed downloading OneDrive item %s: %s", source_ref, dl_err)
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
                        source_ref=source_ref,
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
                    logger.exception("Failed ingesting OneDrive item %s: %s", source_ref, exc)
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


def export_photos_to_onedrive_folder(
    db: Session,
    connection: CloudConnection,
    photo_ids: list[uuid.UUID],
    destination_folder_name: str,
    create_share_link: bool = True,
    share_type: str = "edit",
) -> dict[str, Any]:
    """Create a OneDrive folder, copy/upload matched photos, and return an anonymous edit link."""
    if share_type not in ("edit", "view"):
        raise ValueError("share_type must be 'edit' or 'view'")

    token = get_valid_onedrive_token(db, connection)
    headers = _auth_headers(token)

    with httpx.Client(timeout=60.0) as client:
        create_resp = client.post(
            f"{GRAPH_BASE}/me/drive/root/children",
            headers=headers,
            json={
                "name": destination_folder_name,
                "folder": {},
                "@microsoft.graph.conflictBehavior": "rename",
            },
        )
        create_resp.raise_for_status()
        created_folder = create_resp.json()
        dest_folder_id = created_folder["id"]
        dest_drive_id = created_folder.get("parentReference", {}).get("driveId")

        photos = db.execute(select(Photo).where(Photo.id.in_(photo_ids))).scalars().all()
        exported_count = 0
        failed_count = 0

        for photo in photos:
            album = photo.album
            try:
                if album and album.provider == "onedrive" and ":" in photo.source_ref:
                    src_drive_id, src_item_id = photo.source_ref.split(":", 1)
                    copy_url = (
                        f"{GRAPH_BASE}/me/drive/items/{src_item_id}/copy"
                        if src_drive_id == "me"
                        else f"{GRAPH_BASE}/drives/{src_drive_id}/items/{src_item_id}/copy"
                    )
                    parent_ref: dict[str, str] = {"id": dest_folder_id}
                    if dest_drive_id:
                        parent_ref["driveId"] = dest_drive_id
                    copy_resp = client.post(
                        copy_url,
                        headers=headers,
                        json={"parentReference": parent_ref, "name": photo.file_name},
                    )
                    copy_resp.raise_for_status()
                    exported_count += 1
                else:
                    local_path = Path(photo.source_ref)
                    if not local_path.exists() and album:
                        cached = Path(settings.CACHE_DIR) / album.provider / str(album.id) / f"{photo.source_ref}_{photo.file_name}"
                        if cached.exists():
                            local_path = cached
                    if local_path.exists():
                        data_bytes = local_path.read_bytes()
                        upload_resp = client.put(
                            f"{GRAPH_BASE}/me/drive/items/{dest_folder_id}:/{photo.file_name}:/content",
                            headers={**headers, "Content-Type": photo.mime_type or "application/octet-stream"},
                            content=data_bytes,
                        )
                        upload_resp.raise_for_status()
                        exported_count += 1
                    else:
                        failed_count += 1
            except Exception as exc:
                logger.warning("Failed exporting photo %s to OneDrive: %s", photo.id, exc)
                failed_count += 1

        share_url = created_folder.get("webUrl")
        if create_share_link:
            link_resp = client.post(
                f"{GRAPH_BASE}/me/drive/items/{dest_folder_id}/createLink",
                headers=headers,
                json={"type": share_type, "scope": "anonymous"},
            )
            link_resp.raise_for_status()
            share_url = link_resp.json().get("link", {}).get("webUrl") or share_url

    return {
        "destination_folder_id": dest_folder_id,
        "destination_folder_name": created_folder.get("name") or destination_folder_name,
        "exported_count": exported_count,
        "failed_count": failed_count,
        "share_url": share_url,
        "share_type": share_type if create_share_link else None,
    }

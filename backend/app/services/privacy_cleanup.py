import logging
import shutil
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import Album, CloudConnection, Collection, FaceDetection, Job, Person, Photo, ReferenceSelfie, User

logger = logging.getLogger(__name__)


def purge_user_media_and_data(db: Session, user: User) -> dict[str, int]:
    """Delete all indexed photos, face vectors, thumbnails, cache files, and cloud tokens for a user."""
    albums = db.execute(select(Album).where(Album.user_id == user.id)).scalars().all()
    files_removed = 0
    albums_removed = len(albums)

    for album in albums:
        photos = db.execute(select(Photo).where(Photo.album_id == album.id)).scalars().all()
        for photo in photos:
            if photo.thumbnail_path:
                p = Path(photo.thumbnail_path)
                if p.exists():
                    p.unlink(missing_ok=True)
                    files_removed += 1
            faces = db.execute(select(FaceDetection).where(FaceDetection.photo_id == photo.id)).scalars().all()
            for face in faces:
                if face.face_crop_path:
                    cp = Path(face.face_crop_path)
                    if cp.exists():
                        cp.unlink(missing_ok=True)
                        files_removed += 1

        for provider_dir in ("google_drive", "onedrive"):
            cache_dir = Path(settings.CACHE_DIR) / provider_dir / str(album.id)
            if cache_dir.exists():
                shutil.rmtree(cache_dir, ignore_errors=True)

    selfies = db.execute(select(ReferenceSelfie).where(ReferenceSelfie.user_id == user.id)).scalars().all()
    for s in selfies:
        sp = Path(s.file_path)
        if sp.exists():
            sp.unlink(missing_ok=True)
            files_removed += 1

    if user.email.endswith("@local.session"):
        db.delete(user)
    else:
        for album in albums:
            db.delete(album)
        for model in (Person, Collection, CloudConnection, Job, ReferenceSelfie):
            for row in db.execute(select(model).where(model.user_id == user.id)).scalars().all():
                db.delete(row)

    db.commit()
    return {"albums_removed": albums_removed, "files_removed": files_removed}


def cleanup_expired_session_data(
    db: Session,
    session_ttl_hours: int | None = None,
    cache_ttl_minutes: int | None = None,
) -> dict[str, int]:
    """Purge expired session users/vectors and stale cached downloads past their TTL."""
    ttl_hours = session_ttl_hours if session_ttl_hours is not None else settings.SESSION_TTL_HOURS
    ttl_mins = cache_ttl_minutes if cache_ttl_minutes is not None else settings.CACHE_TTL_MINUTES

    cutoff_user = datetime.now(timezone.utc) - timedelta(hours=ttl_hours)
    expired_users = db.execute(
        select(User).where(
            User.email.like("session-%@local.session"),
            User.created_at < cutoff_user,
        )
    ).scalars().all()

    sessions_purged = 0
    files_removed = 0
    for u in expired_users:
        stats = purge_user_media_and_data(db, u)
        sessions_purged += 1
        files_removed += stats["files_removed"]

    cache_cutoff_epoch = time.time() - (ttl_mins * 60)
    stale_cache_files = 0
    cache_root = Path(settings.CACHE_DIR)
    for sub in ("google_drive", "onedrive", "face_crops"):
        sub_dir = cache_root / sub
        if not sub_dir.exists():
            continue
        for fpath in sub_dir.rglob("*"):
            if fpath.is_file():
                try:
                    if fpath.stat().st_mtime < cache_cutoff_epoch:
                        fpath.unlink(missing_ok=True)
                        stale_cache_files += 1
                except OSError:
                    pass
        for dpath in sorted((d for d in sub_dir.rglob("*") if d.is_dir()), reverse=True):
            try:
                if not any(dpath.iterdir()):
                    dpath.rmdir()
            except OSError:
                pass

    return {
        "sessions_purged": sessions_purged,
        "files_removed": files_removed,
        "stale_cache_files_removed": stale_cache_files,
    }

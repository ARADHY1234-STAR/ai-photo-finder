import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import Album, FaceDetection, Photo, User
from app.db.session import get_db
from app.services.local_ingestion import get_current_user, ingest_local_folder


router = APIRouter(prefix="/albums", tags=["albums"])


class LocalScanRequest(BaseModel):
    folder_path: str
    album_name: str | None = None
    run_face_detection: bool = True


@router.post("/local-scan")
def scan_local_folder(
    req: LocalScanRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    try:
        return ingest_local_folder(
            db=db,
            user_id=user.id,
            folder_path=req.folder_path,
            album_name=req.album_name,
            run_face_detection=req.run_face_detection,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("")
def list_albums(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    rows = db.execute(
        select(Album, func.count(Photo.id).label("photo_count"))
        .outerjoin(Photo, Photo.album_id == Album.id)
        .where(Album.user_id == user.id)
        .group_by(Album.id)
        .order_by(Album.created_at.desc())
    ).all()
    return [
        {
            "id": str(album.id),
            "name": album.name,
            "provider": album.provider,
            "source_path_or_id": album.source_path_or_id,
            "status": album.status,
            "photo_count": int(photo_count),
            "last_scanned_at": album.last_scanned_at.isoformat() if album.last_scanned_at else None,
        }
        for album, photo_count in rows
    ]


@router.delete("/{album_id}")
def delete_album(
    album_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    album = db.execute(
        select(Album).where(Album.id == album_id, Album.user_id == user.id)
    ).scalar_one_or_none()
    if album is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Album not found")

    photos = db.execute(select(Photo).where(Photo.album_id == album.id)).scalars().all()
    for photo in photos:
        if photo.thumbnail_path:
            Path(photo.thumbnail_path).unlink(missing_ok=True)
        faces = db.execute(select(FaceDetection).where(FaceDetection.photo_id == photo.id)).scalars().all()
        for face in faces:
            if face.face_crop_path:
                Path(face.face_crop_path).unlink(missing_ok=True)

    cache_dir = Path(settings.CACHE_DIR) / "google_drive" / str(album.id)
    if cache_dir.exists():
        shutil.rmtree(cache_dir, ignore_errors=True)

    db.delete(album)
    db.commit()
    return {"status": "deleted", "album_id": str(album_id)}

import io
import secrets
import uuid
import zipfile
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Album, Collection, CollectionPhoto, Event, FaceDetection, Job, Photo, User
from app.db.session import get_db
from app.services.event_service import group_photos_into_events
from app.services.local_ingestion import get_current_user


router = APIRouter(tags=["media-collections"])


@router.get("/photos")
def list_photos(
    album_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    stmt = (
        select(Photo)
        .join(Album, Photo.album_id == Album.id)
        .where(Album.user_id == user.id)
        .order_by(Photo.taken_at.desc().nulls_last(), Photo.created_at.desc())
    )
    if album_id is not None:
        stmt = stmt.where(Photo.album_id == album_id)

    photos = db.execute(stmt.limit(limit).offset(offset)).scalars().all()
    return {
        "count": len(photos),
        "photos": [
            {
                "id": str(p.id),
                "album_id": str(p.album_id),
                "file_name": p.file_name,
                "width": p.width,
                "height": p.height,
                "taken_at": p.taken_at.isoformat() if p.taken_at else None,
                "camera_model": p.camera_model,
                "blur_score": p.blur_score,
                "quality_score": p.quality_score,
                "processing_status": p.processing_status,
            }
            for p in photos
        ],
    }


@router.get("/photos/{photo_id}/thumbnail")
def get_photo_thumbnail(
    photo_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileResponse:
    photo = db.execute(
        select(Photo)
        .join(Album, Photo.album_id == Album.id)
        .where(Photo.id == photo_id, Album.user_id == user.id)
    ).scalar_one_or_none()
    if photo is None or not photo.thumbnail_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thumbnail not found")
    path = Path(photo.thumbnail_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Thumbnail file missing")
    return FileResponse(path, media_type="image/jpeg")


@router.delete("/photos/{photo_id}")
def delete_photo(
    photo_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    photo = db.execute(
        select(Photo)
        .join(Album, Photo.album_id == Album.id)
        .where(Photo.id == photo_id, Album.user_id == user.id)
    ).scalar_one_or_none()
    if photo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found")

    if photo.thumbnail_path:
        Path(photo.thumbnail_path).unlink(missing_ok=True)
    faces = db.execute(select(FaceDetection).where(FaceDetection.photo_id == photo.id)).scalars().all()
    for face in faces:
        if face.face_crop_path:
            Path(face.face_crop_path).unlink(missing_ok=True)

    db.delete(photo)
    db.commit()
    return {"status": "deleted", "photo_id": str(photo_id)}


@router.get("/faces/{face_id}/crop")
def get_face_crop(
    face_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileResponse:
    face = db.execute(
        select(FaceDetection)
        .join(Photo, FaceDetection.photo_id == Photo.id)
        .join(Album, Photo.album_id == Album.id)
        .where(FaceDetection.id == face_id, Album.user_id == user.id)
    ).scalar_one_or_none()
    if face is None or not face.face_crop_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Face crop not found")
    path = Path(face.face_crop_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Face crop file missing")
    return FileResponse(path, media_type="image/jpeg")


def _serialize_job(j: Job) -> dict[str, object]:
    return {
        "id": str(j.id),
        "album_id": str(j.album_id) if j.album_id else None,
        "job_type": j.job_type,
        "celery_task_id": j.celery_task_id,
        "status": j.status,
        "total_items": j.total_items,
        "processed_items": j.processed_items,
        "failed_items": j.failed_items,
        "metadata_json": j.metadata_json,
        "error_message": j.error_message,
        "started_at": j.started_at.isoformat() if j.started_at else None,
        "finished_at": j.finished_at.isoformat() if j.finished_at else None,
    }


@router.get("/jobs")
def list_jobs(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    jobs = db.execute(
        select(Job).where(Job.user_id == user.id).order_by(Job.created_at.desc()).limit(50)
    ).scalars().all()
    return [_serialize_job(j) for j in jobs]


@router.get("/jobs/{job_id}")
def get_job(
    job_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    job = db.execute(
        select(Job).where(Job.id == job_id, Job.user_id == user.id)
    ).scalar_one_or_none()
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    return _serialize_job(job)


class CreateCollectionRequest(BaseModel):
    name: str
    description: str | None = None
    photo_ids: list[uuid.UUID] = Field(default_factory=list)


@router.get("/collections")
def list_collections(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    rows = db.execute(
        select(Collection, func.count(CollectionPhoto.photo_id).label("photo_count"))
        .outerjoin(CollectionPhoto, CollectionPhoto.collection_id == Collection.id)
        .where(Collection.user_id == user.id)
        .group_by(Collection.id)
        .order_by(Collection.created_at.desc())
    ).all()
    return [
        {
            "id": str(c.id),
            "name": c.name,
            "description": c.description,
            "share_token": c.share_token,
            "cloud_export_url": c.cloud_export_url,
            "photo_count": int(cnt),
            "created_at": c.created_at.isoformat(),
        }
        for c, cnt in rows
    ]


@router.post("/collections")
def create_collection(
    req: CreateCollectionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    collection = Collection(
        user_id=user.id,
        name=req.name.strip(),
        description=req.description,
        share_token=secrets.token_urlsafe(16),
    )
    db.add(collection)
    db.flush()

    for pid in req.photo_ids:
        db.add(CollectionPhoto(collection_id=collection.id, photo_id=pid))
    db.commit()
    db.refresh(collection)
    return {
        "id": str(collection.id),
        "name": collection.name,
        "share_token": collection.share_token,
        "photo_count": len(req.photo_ids),
    }


class ZipExportRequest(BaseModel):
    photo_ids: list[uuid.UUID]
    archive_name: str = "ai_photo_finder_export.zip"


@router.post("/export/zip")
def export_photos_zip(
    req: ZipExportRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StreamingResponse:
    photos = db.execute(
        select(Photo)
        .join(Album, Photo.album_id == Album.id)
        .where(Photo.id.in_(req.photo_ids), Album.user_id == user.id)
    ).scalars().all()
    if not photos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No matching photos found")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for photo in photos:
            src = Path(photo.source_ref)
            if src.exists() and src.is_file():
                zf.write(src, arcname=photo.file_name)
            elif photo.thumbnail_path and Path(photo.thumbnail_path).exists():
                zf.write(photo.thumbnail_path, arcname=f"thumb_{photo.file_name}")

    buf.seek(0)
    filename = req.archive_name if req.archive_name.endswith(".zip") else f"{req.archive_name}.zip"
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/events")
def list_events(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    events = db.execute(
        select(Event).where(Event.user_id == user.id).order_by(Event.start_time.desc().nulls_last())
    ).scalars().all()
    return [
        {
            "id": str(e.id),
            "name": e.name,
            "start_time": e.start_time.isoformat() if e.start_time else None,
            "end_time": e.end_time.isoformat() if e.end_time else None,
            "photo_count": e.photo_count,
        }
        for e in events
    ]


@router.post("/events/group")
def run_event_grouping(
    max_gap_hours: float = Query(default=6.0, ge=0.5, le=168.0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    events = group_photos_into_events(db=db, user_id=user.id, max_gap_hours=max_gap_hours)
    return {"count": len(events), "events": events}

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from googleapiclient.discovery import build
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import rate_limit
from app.db.models import CloudConnection, Job, User
from app.db.session import get_db
from app.services.google_drive import (
    export_photos_to_drive_folder,
    get_valid_google_credentials,
    ingest_google_drive_folder,
    list_drive_folders,
)
from app.services.local_ingestion import get_current_user
from app.workers.tasks import export_google_drive_task, scan_google_drive_task


router = APIRouter(prefix="/cloud/google", tags=["google-drive"])


def _get_google_connection_optional(
    db: Session,
    user_id: uuid.UUID,
    connection_id: uuid.UUID | None = None,
) -> CloudConnection | None:
    stmt = select(CloudConnection).where(
        CloudConnection.user_id == user_id,
        CloudConnection.provider == "google_drive",
    )
    if connection_id is not None:
        stmt = stmt.where(CloudConnection.id == connection_id)
    return db.execute(stmt.order_by(CloudConnection.created_at.desc())).scalars().first()


def _get_google_connection(db: Session, user_id: uuid.UUID, connection_id: uuid.UUID | None = None) -> CloudConnection:
    conn = _get_google_connection_optional(db, user_id, connection_id)
    if conn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No connected Google Drive account found. Authenticate via /api/v1/auth/google/login first.",
        )
    return conn


class DriveScanRequest(BaseModel):
    folder_id_or_url: str
    album_name: str | None = None
    connection_id: uuid.UUID | None = None
    run_face_detection: bool = True
    use_public_api_key: bool = False
    async_mode: bool = False


class DriveExportRequest(BaseModel):
    photo_ids: list[uuid.UUID]
    destination_folder_name: str
    connection_id: uuid.UUID | None = None
    create_share_link: bool = True
    share_role: Literal["writer", "reader"] = "writer"
    async_mode: bool = False


@router.get("/folders")
def get_drive_folders(
    parent_id: str = Query(default="root"),
    connection_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conn = _get_google_connection(db, user.id, connection_id)
    creds = get_valid_google_credentials(db, conn)
    service = build("drive", "v3", credentials=creds, cache_discovery=False)
    folders = list_drive_folders(service, parent_id=parent_id)
    return {"parent_id": parent_id, "folders": folders}


@router.post("/scan", dependencies=[Depends(rate_limit("cloud_scan", 10, 60))])
def scan_drive_folder(
    req: DriveScanRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conn = None if req.use_public_api_key else _get_google_connection_optional(db, user.id, req.connection_id)

    if req.use_public_api_key or conn is None:
        if not settings.GOOGLE_API_KEY:
            if req.use_public_api_key:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="GOOGLE_API_KEY is not configured in .env for public Google Drive folder scanning.",
                )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No connected Google Drive account found and GOOGLE_API_KEY is not configured. Connect Google Drive OAuth or set GOOGLE_API_KEY for public folders.",
            )

    if req.async_mode:
        job = Job(user_id=user.id, job_type="ingest_google_drive", status="queued")
        db.add(job)
        db.commit()
        db.refresh(job)
        task = scan_google_drive_task.delay(
            str(job.id),
            str(user.id),
            str(conn.id) if conn is not None else None,
            req.folder_id_or_url,
            req.album_name,
            req.run_face_detection,
            req.use_public_api_key or conn is None,
        )
        job.celery_task_id = task.id
        db.commit()
        return {
            "job_id": str(job.id),
            "celery_task_id": task.id,
            "status": "queued",
            "async": True,
        }

    return ingest_google_drive_folder(
        db=db,
        user_id=user.id,
        connection=conn,
        folder_id_or_url=req.folder_id_or_url,
        album_name=req.album_name,
        run_face_detection=req.run_face_detection,
        api_key=settings.GOOGLE_API_KEY if conn is None else None,
    )


@router.post("/export")
def export_to_drive(
    req: DriveExportRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conn = _get_google_connection(db, user.id, req.connection_id)
    if req.async_mode:
        job = Job(
            user_id=user.id,
            job_type="export_google_drive",
            status="queued",
            total_items=len(req.photo_ids),
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        task = export_google_drive_task.delay(
            str(job.id),
            str(conn.id),
            [str(pid) for pid in req.photo_ids],
            req.destination_folder_name,
            req.create_share_link,
            req.share_role,
        )
        job.celery_task_id = task.id
        db.commit()
        return {
            "job_id": str(job.id),
            "celery_task_id": task.id,
            "status": "queued",
            "async": True,
        }

    return export_photos_to_drive_folder(
        db=db,
        connection=conn,
        photo_ids=req.photo_ids,
        destination_folder_name=req.destination_folder_name,
        create_share_link=req.create_share_link,
        share_role=req.share_role,
    )

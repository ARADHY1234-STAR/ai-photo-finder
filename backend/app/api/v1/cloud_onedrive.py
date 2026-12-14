import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.rate_limit import rate_limit
from app.db.models import CloudConnection, Job, User
from app.db.session import get_db
from app.services.local_ingestion import get_current_user
from app.services.onedrive import (
    export_photos_to_onedrive_folder,
    get_valid_onedrive_token,
    ingest_onedrive_folder,
    list_onedrive_folders,
)
from app.workers.tasks import export_onedrive_task, scan_onedrive_task


router = APIRouter(prefix="/cloud/onedrive", tags=["onedrive"])


def _get_onedrive_connection(
    db: Session,
    user_id: uuid.UUID,
    connection_id: uuid.UUID | None = None,
) -> CloudConnection:
    stmt = select(CloudConnection).where(
        CloudConnection.user_id == user_id,
        CloudConnection.provider == "onedrive",
    )
    if connection_id is not None:
        stmt = stmt.where(CloudConnection.id == connection_id)
    conn = db.execute(stmt.order_by(CloudConnection.created_at.desc())).scalars().first()
    if conn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No connected OneDrive account found. Authenticate via /api/v1/auth/microsoft/login first.",
        )
    return conn


class OneDriveScanRequest(BaseModel):
    folder_id_or_url: str
    album_name: str | None = None
    connection_id: uuid.UUID | None = None
    run_face_detection: bool = True
    async_mode: bool = False


class OneDriveExportRequest(BaseModel):
    photo_ids: list[uuid.UUID]
    destination_folder_name: str
    connection_id: uuid.UUID | None = None
    create_share_link: bool = True
    share_type: Literal["edit", "view"] = "edit"
    async_mode: bool = False


@router.get("/folders")
def get_onedrive_folders(
    parent_id: str = Query(default="root"),
    connection_id: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conn = _get_onedrive_connection(db, user.id, connection_id)
    token = get_valid_onedrive_token(db, conn)
    folders = list_onedrive_folders(token, parent_id=parent_id)
    return {"parent_id": parent_id, "folders": folders}


@router.post("/scan", dependencies=[Depends(rate_limit("cloud_scan", 10, 60))])
def scan_onedrive_folder(
    req: OneDriveScanRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conn = _get_onedrive_connection(db, user.id, req.connection_id)
    if req.async_mode:
        job = Job(user_id=user.id, job_type="ingest_onedrive", status="queued")
        db.add(job)
        db.commit()
        db.refresh(job)
        task = scan_onedrive_task.delay(
            str(job.id),
            str(user.id),
            str(conn.id),
            req.folder_id_or_url,
            req.album_name,
            req.run_face_detection,
        )
        job.celery_task_id = task.id
        db.commit()
        return {
            "job_id": str(job.id),
            "celery_task_id": task.id,
            "status": "queued",
            "async": True,
        }

    return ingest_onedrive_folder(
        db=db,
        user_id=user.id,
        connection=conn,
        folder_id_or_url=req.folder_id_or_url,
        album_name=req.album_name,
        run_face_detection=req.run_face_detection,
    )


@router.post("/export")
def export_to_onedrive(
    req: OneDriveExportRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conn = _get_onedrive_connection(db, user.id, req.connection_id)
    if req.async_mode:
        job = Job(
            user_id=user.id,
            job_type="export_onedrive",
            status="queued",
            total_items=len(req.photo_ids),
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        task = export_onedrive_task.delay(
            str(job.id),
            str(conn.id),
            [str(pid) for pid in req.photo_ids],
            req.destination_folder_name,
            req.create_share_link,
            req.share_type,
        )
        job.celery_task_id = task.id
        db.commit()
        return {
            "job_id": str(job.id),
            "celery_task_id": task.id,
            "status": "queued",
            "async": True,
        }

    return export_photos_to_onedrive_folder(
        db=db,
        connection=conn,
        photo_ids=req.photo_ids,
        destination_folder_name=req.destination_folder_name,
        create_share_link=req.create_share_link,
        share_type=req.share_type,
    )

import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from app.core.config import settings
from app.db.models import CloudConnection, Job
from app.db.session import SessionLocal
from app.services.google_drive import export_photos_to_drive_folder, ingest_google_drive_folder
from app.services.onedrive import export_photos_to_onedrive_folder, ingest_onedrive_folder
from app.services.privacy_cleanup import cleanup_expired_session_data
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def _mark_job_failed(job_id: str, exc: Exception) -> None:
    with SessionLocal() as db:
        job = db.get(Job, uuid.UUID(job_id))
        if job is not None:
            job.status = "failed"
            job.error_message = str(exc)
            job.finished_at = datetime.now(timezone.utc)
            db.commit()


@celery_app.task(name="ai_photo_finder.scan_google_drive")
def scan_google_drive_task(
    job_id: str,
    user_id: str,
    connection_id: str | None,
    folder_id_or_url: str,
    album_name: str | None = None,
    run_face_detection: bool = True,
    use_public_api_key: bool = False,
) -> dict[str, Any]:
    try:
        with SessionLocal() as db:
            conn = db.get(CloudConnection, uuid.UUID(connection_id)) if connection_id else None
            api_key = settings.GOOGLE_API_KEY if (use_public_api_key or conn is None) else None
            return ingest_google_drive_folder(
                db=db,
                user_id=uuid.UUID(user_id),
                connection=conn,
                folder_id_or_url=folder_id_or_url,
                album_name=album_name,
                run_face_detection=run_face_detection,
                api_key=api_key,
                existing_job_id=uuid.UUID(job_id),
            )
    except Exception as exc:
        logger.exception("Celery Google Drive scan failed for job %s", job_id)
        _mark_job_failed(job_id, exc)
        raise


@celery_app.task(name="ai_photo_finder.scan_onedrive")
def scan_onedrive_task(
    job_id: str,
    user_id: str,
    connection_id: str,
    folder_id_or_url: str,
    album_name: str | None = None,
    run_face_detection: bool = True,
) -> dict[str, Any]:
    try:
        with SessionLocal() as db:
            conn = db.get(CloudConnection, uuid.UUID(connection_id))
            if conn is None:
                raise ValueError("OneDrive connection not found")
            return ingest_onedrive_folder(
                db=db,
                user_id=uuid.UUID(user_id),
                connection=conn,
                folder_id_or_url=folder_id_or_url,
                album_name=album_name,
                run_face_detection=run_face_detection,
                existing_job_id=uuid.UUID(job_id),
            )
    except Exception as exc:
        logger.exception("Celery OneDrive scan failed for job %s", job_id)
        _mark_job_failed(job_id, exc)
        raise


@celery_app.task(name="ai_photo_finder.export_google_drive")
def export_google_drive_task(
    job_id: str,
    connection_id: str,
    photo_ids: list[str],
    destination_folder_name: str,
    create_share_link: bool = True,
    share_role: str = "writer",
) -> dict[str, Any]:
    try:
        with SessionLocal() as db:
            job = db.get(Job, uuid.UUID(job_id))
            if job is not None:
                job.status = "running"
                job.started_at = datetime.now(timezone.utc)
                db.commit()

            conn = db.get(CloudConnection, uuid.UUID(connection_id))
            if conn is None:
                raise ValueError("Google Drive connection not found")

            result = export_photos_to_drive_folder(
                db=db,
                connection=conn,
                photo_ids=[uuid.UUID(pid) for pid in photo_ids],
                destination_folder_name=destination_folder_name,
                create_share_link=create_share_link,
                share_role=share_role,
            )

            if job is not None:
                job.processed_items = int(result.get("exported_count", 0))
                job.failed_items = int(result.get("failed_count", 0))
                job.metadata_json = result
                job.status = "completed"
                job.finished_at = datetime.now(timezone.utc)
                db.commit()
            return result
    except Exception as exc:
        logger.exception("Celery Google Drive export failed for job %s", job_id)
        _mark_job_failed(job_id, exc)
        raise


@celery_app.task(name="ai_photo_finder.export_onedrive")
def export_onedrive_task(
    job_id: str,
    connection_id: str,
    photo_ids: list[str],
    destination_folder_name: str,
    create_share_link: bool = True,
    share_type: str = "edit",
) -> dict[str, Any]:
    try:
        with SessionLocal() as db:
            job = db.get(Job, uuid.UUID(job_id))
            if job is not None:
                job.status = "running"
                job.started_at = datetime.now(timezone.utc)
                db.commit()

            conn = db.get(CloudConnection, uuid.UUID(connection_id))
            if conn is None:
                raise ValueError("OneDrive connection not found")

            result = export_photos_to_onedrive_folder(
                db=db,
                connection=conn,
                photo_ids=[uuid.UUID(pid) for pid in photo_ids],
                destination_folder_name=destination_folder_name,
                create_share_link=create_share_link,
                share_type=share_type,
            )

            if job is not None:
                job.processed_items = int(result.get("exported_count", 0))
                job.failed_items = int(result.get("failed_count", 0))
                job.metadata_json = result
                job.status = "completed"
                job.finished_at = datetime.now(timezone.utc)
                db.commit()
            return result
    except Exception as exc:
        logger.exception("Celery OneDrive export failed for job %s", job_id)
        _mark_job_failed(job_id, exc)
        raise


@celery_app.task(name="ai_photo_finder.cleanup_expired_data")
def cleanup_expired_data_task() -> dict[str, int]:
    with SessionLocal() as db:
        return cleanup_expired_session_data(db)

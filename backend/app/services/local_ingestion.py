import logging
import mimetypes
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.face_engine import FaceEngine, cluster_embeddings, cosine_similarity, face_engine as default_face_engine, l2_normalize
from app.core.config import settings
from app.db.models import Album, FaceDetection, Job, Person, Photo, User
from app.db.session import get_db
from app.services.image_utils import SUPPORTED_EXTENSIONS, process_image_file

logger = logging.getLogger(__name__)

_SESSION_ID_RE = re.compile(r"[^a-zA-Z0-9_-]")


def ensure_default_user(db: Session) -> User:
    """Return the default local workspace user, creating it if needed."""
    user = db.execute(
        select(User).where(User.email == "local@aiphotofinder.dev")
    ).scalar_one_or_none()
    if user is None:
        user = User(email="local@aiphotofinder.dev", display_name="Local Workspace")
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def resolve_session_user(db: Session, session_id: str | None) -> User:
    """Resolve an isolated User row for a browser session ID, or default user if omitted."""
    if not session_id or not session_id.strip():
        return ensure_default_user(db)

    safe_id = _SESSION_ID_RE.sub("", session_id.strip())[:64]
    if not safe_id:
        return ensure_default_user(db)

    email = f"session-{safe_id}@local.session"
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        user = User(email=email, display_name=f"Session {safe_id[:8]}")
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """FastAPI dependency that scopes requests by X-Session-ID, cookie, or session_id query."""
    session_id = (
        request.headers.get("X-Session-ID")
        or request.cookies.get("ai_photo_session")
        or request.query_params.get("session_id")
    )
    return resolve_session_user(db, session_id)


def ingest_local_folder(
    db: Session,
    user_id: uuid.UUID,
    folder_path: str | Path,
    album_name: str | None = None,
    run_face_detection: bool = True,
    engine: FaceEngine | None = None,
) -> dict[str, object]:
    """Scan a local folder recursively, ingest photos, and optionally run face detection."""
    root = Path(folder_path).resolve()
    if not root.exists() or not root.is_dir():
        raise FileNotFoundError(f"Folder does not exist: {root}")

    active_engine = engine or default_face_engine

    album = db.execute(
        select(Album).where(
            Album.user_id == user_id,
            Album.provider == "local",
            Album.source_path_or_id == str(root),
        )
    ).scalar_one_or_none()

    if album is None:
        album = Album(
            user_id=user_id,
            provider="local",
            source_path_or_id=str(root),
            name=album_name or root.name,
            status="scanning",
        )
        db.add(album)
        db.commit()
        db.refresh(album)
    else:
        album.status = "scanning"
        db.commit()

    image_files = sorted(
        p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS
    )
    album.total_files_estimated = len(image_files)

    job = Job(
        user_id=user_id,
        album_id=album.id,
        job_type="ingest_local",
        status="running",
        total_items=len(image_files),
        started_at=datetime.now(timezone.utc),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    thumb_dir = Path(settings.THUMBNAIL_DIR)
    crops_dir = Path(settings.CACHE_DIR) / "face_crops"

    ingested_count = 0
    skipped_duplicates = 0
    faces_detected = 0
    failed_count = 0

    existing_hashes = set(
        db.execute(select(Photo.sha256_hash).where(Photo.album_id == album.id)).scalars().all()
    )

    for img_path in image_files:
        try:
            photo_id = uuid.uuid4()
            meta = process_image_file(img_path, thumb_dir, str(photo_id))

            if meta["sha256_hash"] in existing_hashes:
                skipped_duplicates += 1
                job.processed_items += 1
                continue

            existing_hashes.add(meta["sha256_hash"])
            mime_type, _ = mimetypes.guess_type(str(img_path))

            photo = Photo(
                id=photo_id,
                album_id=album.id,
                file_name=img_path.name,
                source_ref=str(img_path),
                mime_type=mime_type or "image/jpeg",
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
                    img_path,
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

            ingested_count += 1
            job.processed_items += 1
            db.commit()
        except Exception as exc:
            db.rollback()
            logger.exception("Failed ingesting %s: %s", img_path, exc)
            failed_count += 1
            job.failed_items += 1
            job.processed_items += 1
            db.commit()

    album.status = "completed"
    album.last_scanned_at = datetime.now(timezone.utc)
    job.status = "completed"
    job.finished_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "album_id": str(album.id),
        "job_id": str(job.id),
        "total_files": len(image_files),
        "ingested": ingested_count,
        "skipped_duplicates": skipped_duplicates,
        "faces_detected": faces_detected,
        "failed": failed_count,
    }


def cluster_user_faces(
    db: Session,
    user_id: uuid.UUID,
    min_cluster_size: int = 2,
    cluster_selection_epsilon: float = 0.75,
    match_threshold: float = 0.55,
) -> dict[str, int]:
    """Cluster unassigned faces into Person records without duplicating existing people."""
    import numpy as np

    # 1. Compute normalized centroids for existing persons that already have faces
    existing_persons = db.execute(select(Person).where(Person.user_id == user_id)).scalars().all()
    person_centroids: list[tuple[Person, np.ndarray]] = []
    for person in existing_persons:
        p_faces = db.execute(
            select(FaceDetection).where(FaceDetection.person_id == person.id)
        ).scalars().all()
        if not p_faces:
            if not person.is_named:
                db.delete(person)
            continue
        mat = np.asarray([list(map(float, f.embedding)) for f in p_faces], dtype=np.float32)
        centroid = l2_normalize(mat.mean(axis=0))
        person_centroids.append((person, centroid))

    db.flush()

    # 2. Fetch only unassigned faces (or non-overridden faces without a person)
    unassigned_faces = (
        db.execute(
            select(FaceDetection)
            .join(Photo, FaceDetection.photo_id == Photo.id)
            .join(Album, Photo.album_id == Album.id)
            .where(
                Album.user_id == user_id,
                FaceDetection.person_id.is_(None),
                FaceDetection.is_manual_override.is_(False),
            )
            .order_by(FaceDetection.created_at.asc())
        )
        .scalars()
        .all()
    )

    if not unassigned_faces:
        db.commit()
        return {"faces_clustered": 0, "persons_created": 0, "unclustered": 0}

    # 3. Match unassigned faces to existing people first to prevent duplicates
    remaining_faces: list[FaceDetection] = []
    matched_existing = 0
    for face in unassigned_faces:
        best_person: Person | None = None
        best_sim = match_threshold
        for person, centroid in person_centroids:
            sim = cosine_similarity(list(map(float, face.embedding)), centroid)
            if sim >= best_sim:
                best_sim = sim
                best_person = person
        if best_person is not None:
            face.person_id = best_person.id
            matched_existing += 1
        else:
            remaining_faces.append(face)

    if not remaining_faces:
        db.commit()
        return {"faces_clustered": matched_existing, "persons_created": 0, "unclustered": 0}

    # 4. Cluster remaining unassigned faces with HDBSCAN
    embeddings = [list(map(float, f.embedding)) for f in remaining_faces]
    labels = cluster_embeddings(
        embeddings,
        min_cluster_size=min_cluster_size,
        cluster_selection_epsilon=cluster_selection_epsilon,
    )

    cluster_groups: dict[int, list[FaceDetection]] = {}
    unclustered = 0
    for face, label in zip(remaining_faces, labels, strict=True):
        face.cluster_id = label
        if label == -1:
            face.person_id = None
            unclustered += 1
        else:
            cluster_groups.setdefault(label, []).append(face)

    existing_person_count = len(person_centroids)
    persons_created = 0
    for idx, (_cluster_label, group_faces) in enumerate(sorted(cluster_groups.items()), start=1):
        best_face = max(group_faces, key=lambda f: f.det_score)
        person = Person(
            user_id=user_id,
            name=f"Person #{existing_person_count + idx}",
            is_named=False,
            cover_face_id=best_face.id,
        )
        db.add(person)
        db.flush()
        for f in group_faces:
            f.person_id = person.id
        persons_created += 1

    db.commit()
    return {
        "faces_clustered": matched_existing + len(remaining_faces) - unclustered,
        "persons_created": persons_created,
        "unclustered": unclustered,
    }

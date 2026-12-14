import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from app.ai.visual_engine import VisualSearchEngine, visual_engine as default_visual_engine
from app.db.models import Album, FaceDetection, ImageEmbedding, Photo


def index_missing_visual_embeddings(
    db: Session,
    user_id: uuid.UUID,
    engine: VisualSearchEngine | None = None,
) -> dict[str, int]:
    """Compute and store CLIP embeddings for any user photos missing ImageEmbedding."""
    active_engine = engine or default_visual_engine
    photos = (
        db.execute(
            select(Photo)
            .join(Album, Photo.album_id == Album.id)
            .outerjoin(ImageEmbedding, ImageEmbedding.photo_id == Photo.id)
            .where(Album.user_id == user_id, ImageEmbedding.id.is_(None))
        )
        .scalars()
        .all()
    )

    indexed = 0
    failed = 0
    for photo in photos:
        img_path = Path(photo.source_ref) if Path(photo.source_ref).exists() else (
            Path(photo.thumbnail_path) if photo.thumbnail_path else None
        )
        if img_path is None or not img_path.exists():
            failed += 1
            continue
        try:
            vec = active_engine.encode_image(img_path)
            db.add(ImageEmbedding(photo_id=photo.id, embedding=vec))
            db.commit()
            indexed += 1
        except Exception:
            db.rollback()
            failed += 1

    return {"indexed": indexed, "failed": failed}


def hybrid_visual_search(
    db: Session,
    user_id: uuid.UUID,
    query_embedding: list[float],
    include_person_ids: list[uuid.UUID] | None = None,
    exclude_person_ids: list[uuid.UUID] | None = None,
    min_quality: float = 0.0,
    min_similarity: float = 0.15,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """Hybrid search combining CLIP/SigLIP visual similarity with person & quality filters."""
    include_person_ids = include_person_ids or []
    exclude_person_ids = exclude_person_ids or []

    distance_expr = ImageEmbedding.embedding.cosine_distance(query_embedding)
    sim_expr = (1.0 - distance_expr).label("similarity")

    stmt = (
        select(Photo, sim_expr)
        .join(Album, Photo.album_id == Album.id)
        .join(ImageEmbedding, ImageEmbedding.photo_id == Photo.id)
        .where(
            Album.user_id == user_id,
            (1.0 - distance_expr) >= min_similarity,
        )
    )

    if min_quality > 0:
        stmt = stmt.where(Photo.quality_score >= min_quality)

    for pid in include_person_ids:
        face_and = aliased(FaceDetection)
        stmt = stmt.where(
            select(face_and.id)
            .where(face_and.photo_id == Photo.id, face_and.person_id == pid)
            .exists()
        )

    if exclude_person_ids:
        face_not = aliased(FaceDetection)
        stmt = stmt.where(
            ~select(face_not.id)
            .where(face_not.photo_id == Photo.id, face_not.person_id.in_(exclude_person_ids))
            .exists()
        )

    rows = db.execute(stmt.order_by(distance_expr.asc()).limit(limit)).all()
    return [
        {
            "photo_id": str(photo.id),
            "album_id": str(photo.album_id),
            "file_name": photo.file_name,
            "thumbnail_path": photo.thumbnail_path,
            "taken_at": photo.taken_at.isoformat() if photo.taken_at else None,
            "quality_score": photo.quality_score,
            "similarity": round(float(sim), 4),
        }
        for photo, sim in rows
    ]

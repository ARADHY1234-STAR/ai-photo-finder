import uuid
from typing import Any

from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session, aliased

from app.db.models import Album, FaceDetection, Person, Photo


def search_photos_by_persons(
    db: Session,
    user_id: uuid.UUID,
    include_all_ids: list[uuid.UUID] | None = None,
    include_any_ids: list[uuid.UUID] | None = None,
    exclude_ids: list[uuid.UUID] | None = None,
    min_confidence: float = 0.0,
    min_quality: float = 0.0,
    sort_by: str = "date_desc",
    limit: int = 100,
    offset: int = 0,
) -> list[dict[str, Any]]:
    """Multi-person boolean search supporting AND, OR, NOT, pair, and group queries."""
    include_all_ids = include_all_ids or []
    include_any_ids = include_any_ids or []
    exclude_ids = exclude_ids or []

    stmt = (
        select(
            Photo,
            func.coalesce(func.avg(FaceDetection.det_score), 0.0).label("avg_confidence"),
            func.count(func.distinct(FaceDetection.person_id)).label("matched_person_count"),
        )
        .join(Album, Photo.album_id == Album.id)
        .outerjoin(FaceDetection, FaceDetection.photo_id == Photo.id)
        .where(Album.user_id == user_id)
    )

    if min_quality > 0:
        stmt = stmt.where(Photo.quality_score >= min_quality)

    # AND query: photo must contain ALL persons in include_all_ids
    for pid in include_all_ids:
        face_and = aliased(FaceDetection)
        subq = (
            select(face_and.id)
            .where(
                face_and.photo_id == Photo.id,
                face_and.person_id == pid,
                face_and.det_score >= min_confidence,
            )
            .exists()
        )
        stmt = stmt.where(subq)

    # OR query: photo must contain AT LEAST ONE person in include_any_ids
    if include_any_ids:
        face_or = aliased(FaceDetection)
        any_subq = (
            select(face_or.id)
            .where(
                face_or.photo_id == Photo.id,
                face_or.person_id.in_(include_any_ids),
                face_or.det_score >= min_confidence,
            )
            .exists()
        )
        stmt = stmt.where(any_subq)

    # NOT query: photo must NOT contain ANY person in exclude_ids
    if exclude_ids:
        face_not = aliased(FaceDetection)
        excl_subq = (
            select(face_not.id)
            .where(
                face_not.photo_id == Photo.id,
                face_not.person_id.in_(exclude_ids),
            )
            .exists()
        )
        stmt = stmt.where(~excl_subq)

    stmt = stmt.group_by(Photo.id)

    if sort_by == "date_asc":
        stmt = stmt.order_by(asc(Photo.taken_at).nulls_last(), asc(Photo.created_at))
    elif sort_by == "quality_desc":
        stmt = stmt.order_by(desc(Photo.quality_score).nulls_last())
    elif sort_by == "confidence_desc":
        stmt = stmt.order_by(desc("avg_confidence"))
    else:
        stmt = stmt.order_by(desc(Photo.taken_at).nulls_last(), desc(Photo.created_at))

    rows = db.execute(stmt.limit(limit).offset(offset)).all()
    results: list[dict[str, Any]] = []
    for photo, avg_conf, person_cnt in rows:
        results.append(
            {
                "photo_id": str(photo.id),
                "album_id": str(photo.album_id),
                "file_name": photo.file_name,
                "source_ref": photo.source_ref,
                "thumbnail_path": photo.thumbnail_path,
                "taken_at": photo.taken_at.isoformat() if photo.taken_at else None,
                "blur_score": photo.blur_score,
                "quality_score": photo.quality_score,
                "avg_confidence": round(float(avg_conf), 4),
                "matched_person_count": int(person_cnt),
            }
        )
    return results


def match_embedding_to_faces(
    db: Session,
    user_id: uuid.UUID,
    query_embedding: list[float],
    min_similarity: float = 0.35,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """Find matching faces and photos using pgvector cosine similarity."""
    distance_expr = FaceDetection.embedding.cosine_distance(query_embedding)
    similarity_expr = (1.0 - distance_expr).label("similarity")

    stmt = (
        select(FaceDetection, Photo, Person, similarity_expr)
        .join(Photo, FaceDetection.photo_id == Photo.id)
        .join(Album, Photo.album_id == Album.id)
        .outerjoin(Person, FaceDetection.person_id == Person.id)
        .where(
            Album.user_id == user_id,
            (1.0 - distance_expr) >= min_similarity,
        )
        .order_by(distance_expr.asc())
        .limit(limit)
    )

    rows = db.execute(stmt).all()
    return [
        {
            "face_id": str(face.id),
            "photo_id": str(photo.id),
            "file_name": photo.file_name,
            "person_id": str(person.id) if person else None,
            "person_name": person.name if person else None,
            "similarity": round(float(sim), 4),
            "det_score": face.det_score,
            "thumbnail_path": photo.thumbnail_path,
        }
        for face, photo, person, sim in rows
    ]


def _assign_distinct_faces(
    candidates_per_selfie: list[list[tuple[str, float]]],
) -> list[tuple[str, float]] | None:
    """Assign one distinct face_id per selfie, maximizing total similarity."""
    n = len(candidates_per_selfie)
    if n == 1:
        return [candidates_per_selfie[0][0]] if candidates_per_selfie[0] else None

    order = sorted(range(n), key=lambda i: len(candidates_per_selfie[i]))
    best_total = -1.0
    best_assignment: list[tuple[str, float] | None] = [None] * n
    current: list[tuple[str, float] | None] = [None] * n
    used_faces: set[str] = set()

    def _backtrack(pos: int, total: float) -> None:
        nonlocal best_total, best_assignment
        if pos == n:
            if total > best_total:
                best_total = total
                best_assignment = list(current)
            return

        s_idx = order[pos]
        for face_id, sim in candidates_per_selfie[s_idx][:10]:
            if face_id in used_faces:
                continue
            used_faces.add(face_id)
            current[s_idx] = (face_id, sim)
            _backtrack(pos + 1, total + sim)
            current[s_idx] = None
            used_faces.remove(face_id)

    _backtrack(0, 0.0)
    if best_total < 0:
        return None
    return [item for item in best_assignment if item is not None]


def match_selfies_cooccurrence(
    db: Session,
    user_id: uuid.UUID,
    query_embeddings: list[list[float]],
    min_similarity: float = 0.40,
    album_id: uuid.UUID | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """Find photos where all 1-5 reference selfies appear together (co-occurrence)."""
    if not query_embeddings:
        return []

    per_photo_candidates: dict[uuid.UUID, dict[int, list[tuple[str, float]]]] = {}
    photo_lookup: dict[uuid.UUID, Photo] = {}

    for s_idx, emb in enumerate(query_embeddings):
        distance_expr = FaceDetection.embedding.cosine_distance(emb)
        similarity_expr = (1.0 - distance_expr).label("similarity")

        stmt = (
            select(FaceDetection, Photo, similarity_expr)
            .join(Photo, FaceDetection.photo_id == Photo.id)
            .join(Album, Photo.album_id == Album.id)
            .where(
                Album.user_id == user_id,
                (1.0 - distance_expr) >= min_similarity,
            )
            .order_by(distance_expr.asc())
        )
        if album_id is not None:
            stmt = stmt.where(Album.id == album_id)

        for face, photo, sim in db.execute(stmt).all():
            photo_lookup[photo.id] = photo
            by_selfie = per_photo_candidates.setdefault(photo.id, {})
            by_selfie.setdefault(s_idx, []).append((str(face.id), float(sim)))

    num_selfies = len(query_embeddings)
    results: list[dict[str, Any]] = []

    for pid, by_selfie in per_photo_candidates.items():
        if len(by_selfie) < num_selfies:
            continue
        ordered_candidates = [by_selfie[i] for i in range(num_selfies)]
        assigned = _assign_distinct_faces(ordered_candidates)
        if assigned is None:
            continue

        sims = [sim for _, sim in assigned]
        photo = photo_lookup[pid]
        results.append(
            {
                "photo_id": str(photo.id),
                "album_id": str(photo.album_id),
                "file_name": photo.file_name,
                "source_ref": photo.source_ref,
                "thumbnail_path": photo.thumbnail_path,
                "taken_at": photo.taken_at.isoformat() if photo.taken_at else None,
                "quality_score": photo.quality_score,
                "min_similarity": round(min(sims), 4),
                "avg_similarity": round(sum(sims) / len(sims), 4),
                "matched_faces": [
                    {"selfie_index": idx, "face_id": fid, "similarity": round(sim, 4)}
                    for idx, (fid, sim) in enumerate(assigned)
                ],
            }
        )

    results.sort(
        key=lambda r: (r["avg_similarity"], r["quality_score"] or 0.0),
        reverse=True,
    )
    return results[:limit]


def match_selfies_same_person(
    db: Session,
    user_id: uuid.UUID,
    query_embeddings: list[list[float]],
    min_similarity: float = 0.38,
    album_id: uuid.UUID | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """Find photos matching ANY of 1-5 reference selfies of the same person (best angle wins)."""
    if not query_embeddings:
        return []

    best_per_photo: dict[uuid.UUID, dict[str, Any]] = {}

    for s_idx, emb in enumerate(query_embeddings):
        distance_expr = FaceDetection.embedding.cosine_distance(emb)
        similarity_expr = (1.0 - distance_expr).label("similarity")

        stmt = (
            select(FaceDetection, Photo, similarity_expr)
            .join(Photo, FaceDetection.photo_id == Photo.id)
            .join(Album, Photo.album_id == Album.id)
            .where(
                Album.user_id == user_id,
                (1.0 - distance_expr) >= min_similarity,
            )
            .order_by(distance_expr.asc())
        )
        if album_id is not None:
            stmt = stmt.where(Album.id == album_id)

        for face, photo, sim in db.execute(stmt).all():
            sim_val = float(sim)
            existing = best_per_photo.get(photo.id)
            if existing is None or sim_val > existing["avg_similarity"]:
                best_per_photo[photo.id] = {
                    "photo_id": str(photo.id),
                    "album_id": str(photo.album_id),
                    "file_name": photo.file_name,
                    "source_ref": photo.source_ref,
                    "thumbnail_path": photo.thumbnail_path,
                    "taken_at": photo.taken_at.isoformat() if photo.taken_at else None,
                    "quality_score": photo.quality_score,
                    "min_similarity": round(sim_val, 4),
                    "avg_similarity": round(sim_val, 4),
                    "matched_faces": [
                        {
                            "selfie_index": s_idx,
                            "face_id": str(face.id),
                            "similarity": round(sim_val, 4),
                        }
                    ],
                }

    results = list(best_per_photo.values())
    results.sort(
        key=lambda r: (r["avg_similarity"], r["quality_score"] or 0.0),
        reverse=True,
    )
    return results[:limit]

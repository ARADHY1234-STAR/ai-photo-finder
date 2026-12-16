import tempfile
import uuid
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.face_engine import face_engine
from app.ai.visual_engine import visual_engine
from app.core.config import settings
from app.core.rate_limit import rate_limit
from app.db.models import User
from app.db.session import get_db
from app.services.hybrid_search import hybrid_visual_search, index_missing_visual_embeddings
from app.services.local_ingestion import get_current_user
from app.services.search_service import (
    match_embedding_to_faces,
    match_selfies_cooccurrence,
    match_selfies_same_person,
    search_photos_by_persons,
)


router = APIRouter(prefix="/search", tags=["search"])


class MultiPersonSearchRequest(BaseModel):
    include_all: list[uuid.UUID] = Field(default_factory=list)
    include_any: list[uuid.UUID] = Field(default_factory=list)
    exclude: list[uuid.UUID] = Field(default_factory=list)
    min_confidence: float = 0.0
    min_quality: float = 0.0
    sort_by: str = "date_desc"
    limit: int = 100
    offset: int = 0


@router.post("/persons")
def search_by_persons(
    req: MultiPersonSearchRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    results = search_photos_by_persons(
        db=db,
        user_id=user.id,
        include_all_ids=req.include_all,
        include_any_ids=req.include_any,
        exclude_ids=req.exclude,
        min_confidence=req.min_confidence,
        min_quality=req.min_quality,
        sort_by=req.sort_by,
        limit=req.limit,
        offset=req.offset,
    )
    return {"count": len(results), "results": results}


@router.post("/selfie", dependencies=[Depends(rate_limit("selfie_search", 20, 60))])
async def search_by_selfie(
    file: UploadFile = File(...),
    min_similarity: float = Query(default=settings.DEFAULT_SELFIE_SIMILARITY, ge=0.0, le=1.0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    suffix = Path(file.filename or "selfie.jpg").suffix or ".jpg"

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = Path(tmp.name)

    try:
        faces = face_engine.detect_and_embed(tmp_path, tta=True)
    finally:
        tmp_path.unlink(missing_ok=True)

    if not faces:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No face detected in uploaded selfie",
        )

    primary_face = max(faces, key=lambda f: f.bbox_w * f.bbox_h)
    matches = match_embedding_to_faces(
        db=db,
        user_id=user.id,
        query_embedding=primary_face.embedding,
        min_similarity=min_similarity,
        limit=limit,
    )
    return {"count": len(matches), "matches": matches}


@router.post("/selfies", dependencies=[Depends(rate_limit("selfie_search", 20, 60))])
async def search_by_selfies(
    files: list[UploadFile] = File(...),
    min_similarity: float = Query(default=settings.DEFAULT_SELFIE_SIMILARITY, ge=0.0, le=1.0),
    album_id: uuid.UUID | None = Query(default=None),
    mode: Literal["same_person", "co_occurrence"] = Query(default="same_person"),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    """Match 1-5 reference selfies either as the same person (more angles) or co-occurrence."""
    if not (1 <= len(files) <= 5):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please provide between 1 and 5 reference selfies.",
        )

    embeddings: list[list[float]] = []

    for idx, upload in enumerate(files):
        suffix = Path(upload.filename or f"selfie_{idx}.jpg").suffix or ".jpg"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(await upload.read())
            tmp_path = Path(tmp.name)

        try:
            faces = face_engine.detect_and_embed(tmp_path, tta=True)
        finally:
            tmp_path.unlink(missing_ok=True)

        if not faces:
            label = upload.filename or f"selfie #{idx + 1}"
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"No face detected in selfie #{idx + 1} ({label}).",
            )

        primary_face = max(faces, key=lambda f: f.bbox_w * f.bbox_h)
        embeddings.append(primary_face.embedding)

    effective_mode = "single" if len(embeddings) == 1 else mode
    if effective_mode == "co_occurrence":
        results = match_selfies_cooccurrence(
            db=db,
            user_id=user.id,
            query_embeddings=embeddings,
            min_similarity=min_similarity,
            album_id=album_id,
            limit=limit,
        )
    else:
        results = match_selfies_same_person(
            db=db,
            user_id=user.id,
            query_embeddings=embeddings,
            min_similarity=min_similarity,
            album_id=album_id,
            limit=limit,
        )
    return {
        "count": len(results),
        "selfie_count": len(embeddings),
        "mode": effective_mode,
        "results": results,
    }


class VisualSearchRequest(BaseModel):
    query: str
    include_persons: list[uuid.UUID] = Field(default_factory=list)
    exclude_persons: list[uuid.UUID] = Field(default_factory=list)
    min_quality: float = 0.0
    min_similarity: float = 0.15
    limit: int = 50


@router.post("/ai/index")
def index_visual_embeddings(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, int]:
    return index_missing_visual_embeddings(db=db, user_id=user.id)


@router.post("/ai")
def search_by_natural_language(
    req: VisualSearchRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    if not req.query.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query string cannot be empty",
        )
    query_vec = visual_engine.encode_text(req.query.strip())
    results = hybrid_visual_search(
        db=db,
        user_id=user.id,
        query_embedding=query_vec,
        include_person_ids=req.include_persons,
        exclude_person_ids=req.exclude_persons,
        min_quality=req.min_quality,
        min_similarity=req.min_similarity,
        limit=req.limit,
    )
    return {"count": len(results), "results": results}

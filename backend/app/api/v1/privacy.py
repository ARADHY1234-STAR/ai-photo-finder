from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.models import User
from app.db.session import get_db
from app.services.local_ingestion import get_current_user
from app.services.privacy_cleanup import cleanup_expired_session_data, purge_user_media_and_data


router = APIRouter(prefix="/privacy", tags=["privacy"])


@router.delete("/session")
def clear_current_session(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    """Immediately delete all albums, photos, face vectors, thumbnails, and tokens for this session."""
    stats = purge_user_media_and_data(db, user)
    return {"status": "cleared", **stats}


@router.post("/cleanup")
def run_ttl_cleanup(
    session_ttl_hours: int | None = Query(default=None, ge=1, le=720),
    cache_ttl_minutes: int | None = Query(default=None, ge=1, le=10080),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    """Run TTL cleanup for expired session data and stale cached downloads."""
    return cleanup_expired_session_data(
        db=db,
        session_ttl_hours=session_ttl_hours,
        cache_ttl_minutes=cache_ttl_minutes,
    )

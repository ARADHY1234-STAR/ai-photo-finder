import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import encrypt_token
from app.db.models import CloudConnection, User
from app.db.session import get_db
from app.services.google_drive import build_google_auth_url, exchange_google_code
from app.services.onedrive import build_microsoft_auth_url, exchange_microsoft_code
from app.services.local_ingestion import get_current_user, resolve_session_user


router = APIRouter(prefix="/auth", tags=["cloud-auth"])

_OAUTH_SESSION_FALLBACK: dict[str, str] = {}


def _save_oauth_session(state: str, session_id: str | None) -> None:
    if not state or not session_id:
        return
    _OAUTH_SESSION_FALLBACK[state] = session_id
    try:
        import redis

        r = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=2)
        r.setex(f"oauth_session:{state}", 600, session_id)
    except Exception:
        pass


def _pop_oauth_session(state: str | None) -> str | None:
    if not state:
        return None
    fallback = _OAUTH_SESSION_FALLBACK.pop(state, None)
    try:
        import redis

        r = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=2)
        val = r.get(f"oauth_session:{state}")
        if val:
            r.delete(f"oauth_session:{state}")
            return val.decode("utf-8") if isinstance(val, bytes) else str(val)
    except Exception:
        pass
    return fallback


@router.get("/connections")
def list_connections(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    rows = db.execute(
        select(CloudConnection)
        .where(CloudConnection.user_id == user.id)
        .order_by(CloudConnection.created_at.desc())
    ).scalars().all()
    return [
        {
            "id": str(c.id),
            "provider": c.provider,
            "account_email": c.account_email,
            "status": c.status,
            "token_expires_at": c.token_expires_at.isoformat() if c.token_expires_at else None,
        }
        for c in rows
    ]


@router.get("/google/login", response_model=None)
def google_login(
    request: Request,
    redirect: bool = Query(default=False),
    session_id: str | None = Query(default=None),
) -> dict[str, str] | RedirectResponse:
    if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google OAuth credentials are not configured",
        )
    auth_url, state = build_google_auth_url()
    _save_oauth_session(state, session_id or request.headers.get("X-Session-ID"))
    if redirect:
        return RedirectResponse(url=auth_url)
    return {"auth_url": auth_url, "state": state}


@router.get("/google/callback")
def google_callback(
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> RedirectResponse:
    frontend_base = settings.FRONTEND_URL.rstrip("/")
    if error or not code:
        return RedirectResponse(url=f"{frontend_base}/connections?error={error or 'google_auth_cancelled'}")

    session_id = _pop_oauth_session(state)
    user = resolve_session_user(db, session_id)
    token_data = exchange_google_code(code, state=state)

    granted_scopes = set((token_data.get("scopes") or "").split())
    if not (
        "https://www.googleapis.com/auth/drive.readonly" in granted_scopes
        or "https://www.googleapis.com/auth/drive.file" in granted_scopes
    ):
        return RedirectResponse(url=f"{frontend_base}/connections?error=google_drive_scope_missing")

    existing = db.execute(
        select(CloudConnection).where(
            CloudConnection.user_id == user.id,
            CloudConnection.provider == "google_drive",
            CloudConnection.account_email == token_data.get("account_email"),
        )
    ).scalar_one_or_none()

    if existing is None:
        conn = CloudConnection(
            user_id=user.id,
            provider="google_drive",
            account_email=token_data.get("account_email"),
            access_token_encrypted=encrypt_token(token_data["access_token"]),
            refresh_token_encrypted=encrypt_token(token_data["refresh_token"]) if token_data.get("refresh_token") else None,
            token_expires_at=token_data.get("expiry"),
            scopes=token_data.get("scopes"),
            status="connected",
        )
        db.add(conn)
        db.commit()
        db.refresh(conn)
    else:
        existing.access_token_encrypted = encrypt_token(token_data["access_token"])
        if token_data.get("refresh_token"):
            existing.refresh_token_encrypted = encrypt_token(token_data["refresh_token"])
        existing.token_expires_at = token_data.get("expiry")
        existing.scopes = token_data.get("scopes")
        existing.status = "connected"
        db.commit()
        db.refresh(existing)
        conn = existing

    return RedirectResponse(url=f"{settings.FRONTEND_URL.rstrip('/')}/connections?connected=google")


@router.get("/microsoft/login", response_model=None)
def microsoft_login(
    request: Request,
    redirect: bool = Query(default=False),
    session_id: str | None = Query(default=None),
) -> dict[str, str] | RedirectResponse:
    if not settings.MICROSOFT_CLIENT_ID or not settings.MICROSOFT_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Microsoft Entra ID OAuth credentials are not configured",
        )
    auth_url, state = build_microsoft_auth_url()
    _save_oauth_session(state, session_id or request.headers.get("X-Session-ID"))
    if redirect:
        return RedirectResponse(url=auth_url)
    return {"auth_url": auth_url, "state": state}


@router.get("/microsoft/callback")
def microsoft_callback(
    code: str = Query(...),
    state: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> RedirectResponse:
    session_id = _pop_oauth_session(state)
    user = resolve_session_user(db, session_id)
    token_data = exchange_microsoft_code(code)

    existing = db.execute(
        select(CloudConnection).where(
            CloudConnection.user_id == user.id,
            CloudConnection.provider == "onedrive",
            CloudConnection.account_email == token_data.get("account_email"),
        )
    ).scalar_one_or_none()

    if existing is None:
        conn = CloudConnection(
            user_id=user.id,
            provider="onedrive",
            account_email=token_data.get("account_email"),
            access_token_encrypted=encrypt_token(token_data["access_token"]),
            refresh_token_encrypted=encrypt_token(token_data["refresh_token"]) if token_data.get("refresh_token") else None,
            token_expires_at=token_data.get("expiry"),
            scopes=token_data.get("scopes"),
            status="connected",
        )
        db.add(conn)
        db.commit()
    else:
        existing.access_token_encrypted = encrypt_token(token_data["access_token"])
        if token_data.get("refresh_token"):
            existing.refresh_token_encrypted = encrypt_token(token_data["refresh_token"])
        existing.token_expires_at = token_data.get("expiry")
        existing.scopes = token_data.get("scopes")
        existing.status = "connected"
        db.commit()

    return RedirectResponse(url=f"{settings.FRONTEND_URL.rstrip('/')}/connections?connected=onedrive")


@router.delete("/connections/{connection_id}")
def delete_connection(
    connection_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    conn = db.execute(
        select(CloudConnection).where(
            CloudConnection.id == connection_id,
            CloudConnection.user_id == user.id,
        )
    ).scalar_one_or_none()
    if conn is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connection not found")
    db.delete(conn)
    db.commit()
    return {"status": "disconnected"}

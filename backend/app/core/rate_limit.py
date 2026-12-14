import threading
import time
from typing import Callable

from fastapi import HTTPException, Request, status

from app.core.config import settings

_MEM_LOCK = threading.Lock()
_MEM_WINDOWS: dict[str, tuple[int, int]] = {}


def _check_memory(key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
    now_bucket = int(time.time() // window_seconds)
    with _MEM_LOCK:
        bucket, count = _MEM_WINDOWS.get(key, (now_bucket, 0))
        if bucket != now_bucket:
            bucket, count = now_bucket, 0
        count += 1
        _MEM_WINDOWS[key] = (bucket, count)
        remaining_ttl = window_seconds - int(time.time() % window_seconds)
        return count <= max_requests, max(1, remaining_ttl)


def _check_redis(key: str, max_requests: int, window_seconds: int) -> tuple[bool, int] | None:
    try:
        import redis

        r = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=1)
        now_bucket = int(time.time() // window_seconds)
        redis_key = f"rl:{key}:{now_bucket}"
        pipe = r.pipeline()
        pipe.incr(redis_key, 1)
        pipe.expire(redis_key, window_seconds)
        count, _ = pipe.execute()
        remaining_ttl = window_seconds - int(time.time() % window_seconds)
        return int(count) <= max_requests, max(1, remaining_ttl)
    except Exception:
        return None


def rate_limit(bucket: str, max_requests: int, window_seconds: int = 60) -> Callable[[Request], None]:
    """FastAPI dependency enforcing per-IP/session fixed-window rate limits."""

    def _dependency(request: Request) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        ident = (
            request.headers.get("X-Session-ID")
            or request.cookies.get("ai_photo_session")
            or (request.client.host if request.client else "unknown")
        )
        key = f"{bucket}:{ident}"
        res = _check_redis(key, max_requests, window_seconds)
        if res is None:
            res = _check_memory(key, max_requests, window_seconds)
        allowed, retry_after = res
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded for {bucket}. Try again in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )

    return _dependency

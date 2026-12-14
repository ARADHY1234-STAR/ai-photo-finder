from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.db.session import check_database_health
from app.workers.celery_app import check_redis_health


router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> JSONResponse:
    db_ok, db_detail = check_database_health()
    redis_ok, redis_detail = check_redis_health()

    overall_ok = db_ok and redis_ok
    payload = {
        "status": "ok" if overall_ok else "degraded",
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "services": {
            "database": {"healthy": db_ok, "detail": db_detail},
            "redis": {"healthy": redis_ok, "detail": redis_detail},
        },
    }
    code = status.HTTP_200_OK if overall_ok else status.HTTP_503_SERVICE_UNAVAILABLE
    return JSONResponse(status_code=code, content=payload)

from celery import Celery
import redis

from app.core.config import settings


celery_app = Celery(
    "ai_photo_finder",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.workers.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    beat_schedule={
        "privacy-ttl-cleanup-every-30-mins": {
            "task": "ai_photo_finder.cleanup_expired_data",
            "schedule": 1800.0,
        }
    },
)


def check_redis_health() -> tuple[bool, str]:
    """Verify Redis broker connectivity."""
    try:
        client = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=2)
        if client.ping():
            return True, "connected"
        return False, "ping returned false"
    except Exception as exc:
        return False, str(exc)

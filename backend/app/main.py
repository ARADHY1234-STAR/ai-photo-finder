import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.albums import router as albums_router
from app.api.v1.auth_cloud import router as auth_cloud_router
from app.api.v1.cloud_drive import router as cloud_drive_router
from app.api.v1.cloud_onedrive import router as cloud_onedrive_router
from app.api.v1.health import router as health_router
from app.api.v1.media_and_collections import router as media_router
from app.api.v1.persons import router as persons_router
from app.api.v1.privacy import router as privacy_router
from app.api.v1.search import router as search_router
from app.core.config import settings
from app.core.logging import configure_logging


configure_logging(settings.LOG_LEVEL)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Starting %s in %s mode", settings.APP_NAME, settings.APP_ENV)
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    def liveness() -> dict[str, str]:
        return {"status": "alive"}

    app.include_router(health_router, prefix=settings.API_V1_PREFIX)
    app.include_router(auth_cloud_router, prefix=settings.API_V1_PREFIX)
    app.include_router(cloud_drive_router, prefix=settings.API_V1_PREFIX)
    app.include_router(cloud_onedrive_router, prefix=settings.API_V1_PREFIX)
    app.include_router(albums_router, prefix=settings.API_V1_PREFIX)
    app.include_router(media_router, prefix=settings.API_V1_PREFIX)
    app.include_router(persons_router, prefix=settings.API_V1_PREFIX)
    app.include_router(privacy_router, prefix=settings.API_V1_PREFIX)
    app.include_router(search_router, prefix=settings.API_V1_PREFIX)
    return app


app = create_app()

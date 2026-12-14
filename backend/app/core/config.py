from pathlib import Path
from typing import List, Literal
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "AI Photo Finder & Group Sorter"
    APP_ENV: str = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"
    API_V1_PREFIX: str = "/api/v1"

    SECRET_KEY: str = "change-me-in-local-env"
    TOKEN_ENCRYPTION_KEY: str = "change-me-32-byte-fernet-key"

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/ai_photo_finder"
    DB_POOL_SIZE: int = 20
    DB_MAX_OVERFLOW: int = 30
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"

    STORAGE_ROOT: str = "./data"
    THUMBNAIL_DIR: str = "./data/thumbnails"
    CACHE_DIR: str = "./data/cache"
    STORAGE_BACKEND: Literal["local", "s3"] = "local"
    S3_BUCKET: str = ""
    S3_REGION: str = "us-east-1"
    S3_ENDPOINT_URL: str = ""
    RATE_LIMIT_ENABLED: bool = True

    CORS_ORIGINS: List[str] = ["http://localhost:3000"]
    FRONTEND_URL: str = "http://localhost:3000"

    SESSION_TTL_HOURS: int = 24
    CACHE_TTL_MINUTES: int = 60
    DEFAULT_SELFIE_SIMILARITY: float = 0.38

    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/google/callback"
    GOOGLE_API_KEY: str = ""

    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    MICROSOFT_TENANT_ID: str = "common"
    MICROSOFT_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/microsoft/callback"


settings = Settings()

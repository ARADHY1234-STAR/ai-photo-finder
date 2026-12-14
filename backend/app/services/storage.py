from pathlib import Path
from typing import Any

from app.core.config import settings


def _get_s3_client() -> Any:
    if not settings.S3_BUCKET:
        raise ValueError("S3_BUCKET must be set when STORAGE_BACKEND='s3'")
    try:
        import boto3
    except ImportError as exc:
        raise RuntimeError("boto3 is required when STORAGE_BACKEND='s3'") from exc

    kwargs: dict[str, Any] = {"region_name": settings.S3_REGION}
    if settings.S3_ENDPOINT_URL:
        kwargs["endpoint_url"] = settings.S3_ENDPOINT_URL
    return boto3.client("s3", **kwargs)


def save_bytes(relative_key: str, data: bytes, content_type: str = "image/jpeg") -> str:
    """Persist bytes to either local STORAGE_ROOT or configured S3 bucket."""
    clean_key = relative_key.lstrip("/")
    if settings.STORAGE_BACKEND == "s3":
        client = _get_s3_client()
        client.put_object(
            Bucket=settings.S3_BUCKET,
            Key=clean_key,
            Body=data,
            ContentType=content_type,
        )
        return f"s3://{settings.S3_BUCKET}/{clean_key}"

    dest = Path(settings.STORAGE_ROOT) / clean_key
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return str(dest)


def read_bytes(storage_ref: str) -> bytes:
    """Read bytes from a local path or s3://bucket/key reference."""
    if storage_ref.startswith("s3://"):
        _, _, rest = storage_ref.partition("s3://")
        bucket, _, key = rest.partition("/")
        client = _get_s3_client()
        obj = client.get_object(Bucket=bucket, Key=key)
        return obj["Body"].read()

    return Path(storage_ref).read_bytes()


def delete_object(storage_ref: str) -> None:
    """Delete an object from local disk or S3."""
    if storage_ref.startswith("s3://"):
        _, _, rest = storage_ref.partition("s3://")
        bucket, _, key = rest.partition("/")
        client = _get_s3_client()
        client.delete_object(Bucket=bucket, Key=key)
        return

    Path(storage_ref).unlink(missing_ok=True)

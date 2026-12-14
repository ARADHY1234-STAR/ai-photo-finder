import hashlib
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import cv2
import imagehash
import numpy as np
from PIL import ExifTags, Image, ImageOps

logger = logging.getLogger(__name__)

try:
    from pillow_heif import register_heif_opener

    register_heif_opener()
except ImportError:
    logger.warning("pillow-heif not installed; HEIC/HEIF support disabled")

SUPPORTED_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".heic",
    ".heif",
    ".bmp",
    ".tiff",
}


def compute_sha256(file_path: Path) -> str:
    hasher = hashlib.sha256()
    with file_path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def _dms_to_decimal(dms: Any, ref: str | None) -> float | None:
    try:
        degrees = float(dms[0])
        minutes = float(dms[1])
        seconds = float(dms[2])
        decimal = degrees + (minutes / 60.0) + (seconds / 3600.0)
        if ref in ("S", "W"):
            decimal = -decimal
        return round(decimal, 7)
    except Exception:
        return None


def extract_exif_metadata(image: Image.Image) -> dict[str, Any]:
    """Extract normalized EXIF timestamp, camera model, GPS, and safe JSON metadata."""
    result: dict[str, Any] = {
        "taken_at": None,
        "camera_model": None,
        "gps_lat": None,
        "gps_lon": None,
        "exif_json": {},
    }

    raw_exif = image.getexif()
    if not raw_exif:
        return result

    exif_map: dict[str, Any] = {}
    for tag_id, value in raw_exif.items():
        tag_name = ExifTags.TAGS.get(tag_id, str(tag_id))
        if isinstance(value, (str, int, float)):
            exif_map[tag_name] = value

    # Camera model
    make = str(exif_map.get("Make", "")).strip()
    model = str(exif_map.get("Model", "")).strip()
    if model:
        result["camera_model"] = f"{make} {model}".strip() if make and make not in model else model

    # Timestamp
    date_str = exif_map.get("DateTimeOriginal") or exif_map.get("DateTime")
    if isinstance(date_str, str):
        for fmt in ("%Y:%m:%d %H:%M:%S", "%Y-%m-%d %H:%M:%S"):
            try:
                dt = datetime.strptime(date_str.strip(), fmt).replace(tzinfo=timezone.utc)
                result["taken_at"] = dt
                break
            except ValueError:
                continue

    # GPS
    try:
        gps_ifd = raw_exif.get_ifd(ExifTags.IFD.GPSInfo)
        if gps_ifd:
            gps_tags = {ExifTags.GPSTAGS.get(k, k): v for k, v in gps_ifd.items()}
            lat = _dms_to_decimal(gps_tags.get("GPSLatitude"), gps_tags.get("GPSLatitudeRef"))
            lon = _dms_to_decimal(gps_tags.get("GPSLongitude"), gps_tags.get("GPSLongitudeRef"))
            result["gps_lat"] = lat
            result["gps_lon"] = lon
    except Exception:
        pass

    result["exif_json"] = exif_map
    return result


def compute_blur_and_quality(image_rgb: np.ndarray) -> tuple[float, float]:
    """Compute Laplacian variance blur score and a 0-100 composite quality score."""
    gray = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2GRAY)
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    h, w = gray.shape
    megapixels = (h * w) / 1_000_000.0
    sharpness_norm = min(blur_score / 300.0, 1.0)
    res_norm = min(megapixels / 8.0, 1.0)
    quality_score = round((0.7 * sharpness_norm + 0.3 * res_norm) * 100.0, 2)
    return round(blur_score, 2), quality_score


def process_image_file(
    file_path: Path,
    thumbnail_dir: Path,
    photo_id_str: str,
    thumbnail_max_size: int = 512,
) -> dict[str, Any]:
    """Load an image, normalize orientation, extract metadata, score blur, and save thumbnail."""
    sha256_hash = compute_sha256(file_path)
    file_size = file_path.stat().st_size

    with Image.open(file_path) as img:
        exif_data = extract_exif_metadata(img)
        img_oriented = ImageOps.exif_transpose(img)
        rgb_img = img_oriented.convert("RGB")

        width, height = rgb_img.size
        phash = str(imagehash.phash(rgb_img))

        rgb_array = np.array(rgb_img)
        blur_score, quality_score = compute_blur_and_quality(rgb_array)

        thumbnail_dir.mkdir(parents=True, exist_ok=True)
        thumb = rgb_img.copy()
        thumb.thumbnail((thumbnail_max_size, thumbnail_max_size), Image.Resampling.LANCZOS)
        thumb_path = thumbnail_dir / f"{photo_id_str}.jpg"
        thumb.save(thumb_path, format="JPEG", quality=85, optimize=True)

    return {
        "sha256_hash": sha256_hash,
        "perceptual_hash": phash,
        "file_size_bytes": file_size,
        "width": width,
        "height": height,
        "blur_score": blur_score,
        "quality_score": quality_score,
        "thumbnail_path": str(thumb_path),
        **exif_data,
    }

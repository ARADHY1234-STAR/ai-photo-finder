import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps
from sklearn.cluster import HDBSCAN

logger = logging.getLogger(__name__)


@dataclass
class DetectedFace:
    bbox_x: float
    bbox_y: float
    bbox_w: float
    bbox_h: float
    det_score: float
    landmarks: list[list[float]] | None
    embedding: list[float]
    crop_bgr: np.ndarray | None = None


def l2_normalize(vec: np.ndarray) -> np.ndarray:
    norm = np.linalg.norm(vec)
    if norm == 0:
        return vec
    return vec / norm


def enhance_low_light_bgr(bgr: np.ndarray) -> np.ndarray:
    """Apply CLAHE on the L channel to recover faces in dark or backlit photos."""
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l_chan)
    merged = cv2.merge((l_enhanced, a_chan, b_chan))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def cosine_similarity(a: list[float] | np.ndarray, b: list[float] | np.ndarray) -> float:
    va = l2_normalize(np.asarray(a, dtype=np.float32))
    vb = l2_normalize(np.asarray(b, dtype=np.float32))
    return float(np.dot(va, vb))


class FaceEngine:
    """Lazy-loaded InsightFace (SCRFD + ArcFace) and HDBSCAN clustering engine."""

    def __init__(self, model_name: str = "buffalo_l", det_size: tuple[int, int] = (640, 640)) -> None:
        self.model_name = model_name
        self.det_size = det_size
        self._app: Any | None = None

    def _get_app(self) -> Any:
        if self._app is not None:
            return self._app

        import onnxruntime as ort
        from insightface.app import FaceAnalysis

        available = ort.get_available_providers()
        providers = ["CUDAExecutionProvider", "CPUExecutionProvider"] if "CUDAExecutionProvider" in available else ["CPUExecutionProvider"]
        logger.info("Initializing InsightFace (%s) with providers=%s", self.model_name, providers)

        app = FaceAnalysis(name=self.model_name, providers=providers)
        ctx_id = 0 if "CUDAExecutionProvider" in providers else -1
        app.prepare(ctx_id=ctx_id, det_size=self.det_size)
        self._app = app
        return self._app

    def detect_and_embed(
        self,
        image_path: Path,
        min_det_score: float = 0.42,
        save_crops_dir: Path | None = None,
        photo_id_str: str | None = None,
        tta: bool = False,
    ) -> list[DetectedFace]:
        """Detect all faces in an image and return normalized 512-d ArcFace embeddings."""
        with Image.open(image_path) as img:
            rgb = np.array(ImageOps.exif_transpose(img).convert("RGB"))
        bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        height, width = bgr.shape[:2]
        if height == 0 or width == 0:
            return []

        app = self._get_app()
        faces = app.get(bgr)
        if not faces:
            faces = app.get(enhance_low_light_bgr(bgr))

        flipped_faces = app.get(cv2.flip(bgr, 1)) if (tta and faces) else []
        results: list[DetectedFace] = []

        for idx, face in enumerate(faces):
            score = float(getattr(face, "det_score", 0.0))
            if score < min_det_score:
                continue

            x1, y1, x2, y2 = [float(v) for v in face.bbox]
            x1_clamped = max(0.0, min(x1, float(width)))
            y1_clamped = max(0.0, min(y1, float(height)))
            x2_clamped = max(0.0, min(x2, float(width)))
            y2_clamped = max(0.0, min(y2, float(height)))

            bw = max(0.0, x2_clamped - x1_clamped)
            bh = max(0.0, y2_clamped - y1_clamped)
            if bw < 8 or bh < 8:
                continue

            raw_emb = l2_normalize(np.asarray(face.embedding, dtype=np.float32))
            if flipped_faces:
                orig_cx = (x1_clamped + x2_clamped) * 0.5
                orig_cy = (y1_clamped + y2_clamped) * 0.5
                mirrored_cx = float(width) - orig_cx
                best_flip = min(
                    flipped_faces,
                    key=lambda ff: ((ff.bbox[0] + ff.bbox[2]) * 0.5 - mirrored_cx) ** 2
                    + ((ff.bbox[1] + ff.bbox[3]) * 0.5 - orig_cy) ** 2,
                )
                flip_emb = l2_normalize(np.asarray(best_flip.embedding, dtype=np.float32))
                raw_emb = l2_normalize(raw_emb + flip_emb)
            emb = raw_emb.tolist()
            kps = face.kps.tolist() if getattr(face, "kps", None) is not None else None

            crop_bgr = None
            if save_crops_dir is not None and photo_id_str is not None:
                save_crops_dir.mkdir(parents=True, exist_ok=True)
                pad_x = int(bw * 0.15)
                pad_y = int(bh * 0.15)
                cx1 = max(0, int(x1_clamped) - pad_x)
                cy1 = max(0, int(y1_clamped) - pad_y)
                cx2 = min(width, int(x2_clamped) + pad_x)
                cy2 = min(height, int(y2_clamped) + pad_y)
                crop_bgr = bgr[cy1:cy2, cx1:cx2]
                if crop_bgr.size > 0:
                    crop_resized = cv2.resize(crop_bgr, (160, 160), interpolation=cv2.INTER_AREA)
                    crop_path = save_crops_dir / f"{photo_id_str}_face_{idx}.jpg"
                    cv2.imwrite(str(crop_path), crop_resized, [cv2.IMWRITE_JPEG_QUALITY, 90])

            results.append(
                DetectedFace(
                    bbox_x=round(x1_clamped / width, 6),
                    bbox_y=round(y1_clamped / height, 6),
                    bbox_w=round(bw / width, 6),
                    bbox_h=round(bh / height, 6),
                    det_score=round(score, 4),
                    landmarks=kps,
                    embedding=emb,
                    crop_bgr=crop_bgr,
                )
            )

        return results


def cluster_embeddings(
    embeddings: list[list[float]],
    min_cluster_size: int = 2,
    min_samples: int = 2,
    cluster_selection_epsilon: float = 0.75,
    min_centroid_similarity: float = 0.45,
) -> list[int]:
    """Cluster L2-normalized 512-d face embeddings using HDBSCAN.

    Returns cluster labels (-1 indicates noise / unclustered singleton).
    """
    if len(embeddings) == 0:
        return []
    if len(embeddings) < min_cluster_size:
        return [-1] * len(embeddings)

    matrix = np.asarray(embeddings, dtype=np.float32)
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    matrix = matrix / norms

    clusterer = HDBSCAN(
        min_cluster_size=min_cluster_size,
        min_samples=min_samples,
        metric="euclidean",
        cluster_selection_epsilon=cluster_selection_epsilon,
        copy=True,
    )
    labels = [int(label) for label in clusterer.fit_predict(matrix)]

    # Reject outlier points that HDBSCAN attached at a very large distance
    unique_labels = {lbl for lbl in labels if lbl != -1}
    for lbl in unique_labels:
        indices = [i for i, x in enumerate(labels) if x == lbl]
        centroid = l2_normalize(matrix[indices].mean(axis=0))
        for i in indices:
            if float(np.dot(matrix[i], centroid)) < min_centroid_similarity:
                labels[i] = -1

    return labels


face_engine = FaceEngine()

import logging
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageOps

from app.ai.face_engine import l2_normalize

logger = logging.getLogger(__name__)


class VisualSearchEngine:
    """Lazy-loaded OpenCLIP (ViT-B-32) engine for natural-language & visual image search."""

    def __init__(
        self,
        model_name: str = "ViT-B-32",
        pretrained: str = "laion2b_s34b_b79k",
    ) -> None:
        self.model_name = model_name
        self.pretrained = pretrained
        self._model: Any | None = None
        self._preprocess: Any | None = None
        self._tokenizer: Any | None = None
        self._device: str = "cpu"

    def _load(self) -> None:
        if self._model is not None:
            return

        import open_clip
        import torch

        self._device = "cuda" if torch.cuda.is_available() else "cpu"
        logger.info(
            "Loading OpenCLIP %s (%s) on device=%s",
            self.model_name,
            self.pretrained,
            self._device,
        )
        model, _, preprocess = open_clip.create_model_and_transforms(
            self.model_name,
            pretrained=self.pretrained,
            device=self._device,
        )
        model.eval()
        self._model = model
        self._preprocess = preprocess
        self._tokenizer = open_clip.get_tokenizer(self.model_name)

    def encode_image(self, image_path: Path) -> list[float]:
        import torch

        self._load()
        assert self._model is not None and self._preprocess is not None

        with Image.open(image_path) as img:
            rgb = ImageOps.exif_transpose(img).convert("RGB")

        tensor = self._preprocess(rgb).unsqueeze(0).to(self._device)
        with torch.no_grad():
            features = self._model.encode_image(tensor)
            vec = features[0].detach().cpu().numpy().astype(np.float32)
        return l2_normalize(vec).tolist()

    def encode_text(self, query: str) -> list[float]:
        import torch

        self._load()
        assert self._model is not None and self._tokenizer is not None

        tokens = self._tokenizer([query]).to(self._device)
        with torch.no_grad():
            features = self._model.encode_text(tokens)
            vec = features[0].detach().cpu().numpy().astype(np.float32)
        return l2_normalize(vec).tolist()


visual_engine = VisualSearchEngine()

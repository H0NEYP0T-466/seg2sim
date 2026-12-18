import os
import threading
from functools import lru_cache
from hashlib import sha256
from importlib.util import find_spec
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from pydantic import BaseModel

from .vision import reject


class Click(BaseModel):
    type: Literal["point"]
    xy: tuple[int, int]
    label: Literal[0, 1] = 1


class Box(BaseModel):
    type: Literal["box"]
    xyxy: tuple[int, int, int, int]


class Health(BaseModel):
    status: str = "ok"
    available: bool
    model: str
    checkpoint: str
    device: str


class Sam:
    def __init__(self):
        self.path = Path(os.getenv("SAM_CHECKPOINT", ""))
        self.kind = os.getenv("SAM_MODEL", "vit_b")
        self.device = os.getenv("SAM_DEVICE", "cpu")
        self.lock = threading.Lock()

    @lru_cache
    def info(self):
        available = self.path.is_file() and all(
            find_spec(p) for p in ("segment_anything", "torch", "torchvision")
        )
        checkpoint = "none"
        if available:
            with self.path.open("rb") as f:
                import hashlib

                checkpoint = hashlib.file_digest(f, "sha256").hexdigest()
        return Health(
            available=available,
            model=self.kind,
            checkpoint=checkpoint,
            device=self.device,
        )

    @lru_cache
    def predictor(self):
        from segment_anything import SamPredictor, sam_model_registry

        return SamPredictor(
            sam_model_registry[self.kind](checkpoint=str(self.path)).to(
                device=self.device
            )
        )

    def predict(self, src, prompt):
        if not self.info().available:
            reject(
                "SAM unavailable. Import a binary PNG or use two-photo difference.", 503
            )
        try:
            with self.lock:
                p = self.predictor()
                p.set_image(np.asarray(src))
                args = (
                    dict(
                        point_coords=np.array([prompt.xy]),
                        point_labels=np.array([prompt.label]),
                    )
                    if isinstance(prompt, Click)
                    else dict(box=np.array(prompt.xyxy))
                )
                masks, scores, _ = p.predict(**args, multimask_output=True)
                return masks[np.argmax(scores)]
        except Exception:
            reject("SAM failed. Check weights and device or import a PNG.", 503)


class Difference:
    def __init__(self, bg):
        self.bg = bg

    def info(self):
        return Health(
            available=True,
            model="difference",
            checkpoint=sha256(self.bg.tobytes()).hexdigest(),
            device="cpu",
        )

    def predict(self, src, prompt):
        a = (cv2.absdiff(np.asarray(src), np.asarray(self.bg)).max(axis=2) > 30).astype(
            "uint8"
        )
        if isinstance(prompt, Box):
            x, y, r, b = prompt.xyxy
            crop = a[y:b, x:r].copy()
            a.fill(0)
            a[y:b, x:r] = crop
        n, labels, stats, _ = cv2.connectedComponentsWithStats(a)
        if n < 2:
            reject("No difference found. Check the photos or import a mask.")
        key = (
            labels[prompt.xy[1], prompt.xy[0]]
            if isinstance(prompt, Click)
            else 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
        )
        if not key:
            reject("Click inside a changed region or draw a box.")
        return labels == key

import logging
import os
import threading
from functools import lru_cache
from hashlib import file_digest, sha256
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


DEFAULT_WEIGHTS = (
    Path(__file__).resolve().parents[1] / "weights" / "sam_vit_b_01ec64.pth"
)
SAM_SHA256 = "ec2df62732614e57411cdcf32a23ffdf28910380d03139ee0f4fcbe91eb8c912"


class Sam:
    def __init__(self):
        self.kind = os.getenv("SAM_MODEL", "vit_b")
        configured = os.getenv("SAM_CHECKPOINT")
        self.path = (
            Path(configured).expanduser()
            if configured
            else (DEFAULT_WEIGHTS if self.kind == "vit_b" else Path())
        )
        self.image_key = None
        self.device = os.getenv("SAM_DEVICE", "cpu")
        self.lock = threading.Lock()

    def info(self):
        return self._info(self.path.stat().st_mtime_ns if self.path.is_file() else None)

    @lru_cache(maxsize=1)
    def _info(self, modified):
        available = self.path.is_file() and all(
            find_spec(p) for p in ("segment_anything", "torch", "torchvision")
        )
        checkpoint = "none"
        if available:
            with self.path.open("rb") as f:
                checkpoint = file_digest(f, "sha256").hexdigest()
            if self.path == DEFAULT_WEIGHTS and checkpoint != SAM_SHA256:
                available = False
        return Health(
            available=available,
            model=self.kind,
            checkpoint=checkpoint,
            device=self.device,
        )

    @lru_cache(maxsize=1)
    def predictor(self, checkpoint_hash):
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
                checkpoint = self.info().checkpoint
                p = self.predictor(checkpoint)
                key = (checkpoint, src.size, sha256(src.tobytes()).digest())
                if self.image_key != key:
                    self.image_key = None
                    p.set_image(np.array(src))
                    self.image_key = key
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
            logging.exception("Local SAM inference failed")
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

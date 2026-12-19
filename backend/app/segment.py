import logging
import os
import threading
from dataclasses import dataclass
from functools import lru_cache
from hashlib import file_digest, sha256
from importlib.util import find_spec
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from pydantic import BaseModel, Field

from .vision import reject


class Mark(BaseModel):
    xy: tuple[int, int]
    label: Literal[0, 1] = 1


class Click(Mark):
    type: Literal["point"]


class Points(BaseModel):
    type: Literal["points"]
    points: list[Mark] = Field(min_length=1, max_length=128)


def marks(prompt):
    if isinstance(prompt, Points):
        return prompt.points
    return [prompt] if isinstance(prompt, Click) else []


class Box(BaseModel):
    type: Literal["box"]
    xyxy: tuple[int, int, int, int]


class MaskPrompt(BaseModel):
    type: Literal["mask"]
    mask_id: str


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


ModelKey = Literal["sam2", "sam2_tiny", "sam"]


@dataclass(frozen=True)
class Checkpoint:
    path: Path
    digest: str
    url: str
    config: str | None = None


CHECKPOINTS: dict[ModelKey, Checkpoint] = {
    "sam2": Checkpoint(
        DEFAULT_WEIGHTS.parent / "sam2_hiera_base_plus.pt",
        "d0bb7f236400a49669ffdd1be617959a8b1d1065081789d7bbff88eded3a8071",
        "https://dl.fbaipublicfiles.com/segment_anything_2/072824/sam2_hiera_base_plus.pt",
        "configs/sam2/sam2_hiera_b+.yaml",
    ),
    "sam2_tiny": Checkpoint(
        DEFAULT_WEIGHTS.parent / "sam2.1_hiera_tiny.pt",
        "7402e0d864fa82708a20fbd15bc84245c2f26dff0eb43a4b5b93452deb34be69",
        "https://huggingface.co/facebook/sam2.1-hiera-tiny/resolve/main/sam2.1_hiera_tiny.pt",
        "configs/sam2.1/sam2.1_hiera_t.yaml",
    ),
    "sam": Checkpoint(
        DEFAULT_WEIGHTS,
        SAM_SHA256,
        "https://dl.fbaipublicfiles.com/segment_anything/sam_vit_b_01ec64.pth",
    ),
}


def mask_logits(seed, sam2):
    """SAM pads to a square after scaling its long edge. SAM 2 stretches to a square."""
    w, h = seed.size
    scale = 256 / max(w, h)
    width, height = (
        (256, 256) if sam2 else (max(1, round(w * scale)), max(1, round(h * scale)))
    )
    resized = cv2.resize(
        np.asarray(seed, dtype=np.float32) / 255,
        (width, height),
        interpolation=cv2.INTER_AREA,
    )
    logits = np.full((1, 256, 256), -4, dtype=np.float32)
    logits[0, :height, :width] = 8 * resized - 4
    return logits


class Sam:
    # Both generations share one slot. A predictor owns mutable image features.
    lock = threading.RLock()
    active = None
    _predictor = None
    _image_key = None

    def __init__(self, key: ModelKey = "sam"):
        self.checkpoint = CHECKPOINTS[key]
        self.path = self.checkpoint.path
        self.kind = self.path.stem
        self.second = self.checkpoint.config is not None
        if key == "sam":
            self.kind = os.getenv("SAM_MODEL", "vit_b")
            configured = os.getenv("SAM_CHECKPOINT")
            if configured:
                self.path = Path(configured).expanduser()
            elif self.kind != "vit_b":
                self.path = Path()
        self.device = os.getenv("SAM_DEVICE", "cpu")

    def info(self):
        return self._info(self.path.stat().st_mtime_ns if self.path.is_file() else None)

    @lru_cache(maxsize=3)
    def _info(self, modified):
        available = self.path.is_file() and all(
            find_spec(p)
            for p in (
                "sam2" if self.second else "segment_anything",
                "torch",
                "torchvision",
            )
        )
        checkpoint = "none"
        if available:
            with self.path.open("rb") as f:
                checkpoint = file_digest(f, "sha256").hexdigest()
            if (
                self.path == self.checkpoint.path
                and checkpoint != self.checkpoint.digest
            ):
                available = False
        return Health(
            available=available,
            model=self.kind,
            checkpoint=checkpoint,
            device=self.device,
        )

    def _build(self):
        if self.second:
            from sam2.build_sam import build_sam2
            from sam2.sam2_image_predictor import SAM2ImagePredictor

            model = build_sam2(
                self.checkpoint.config, str(self.path), device=self.device
            )
            return SAM2ImagePredictor(model)
        from segment_anything import SamPredictor, sam_model_registry

        return SamPredictor(
            sam_model_registry[self.kind](checkpoint=str(self.path)).to(
                device=self.device
            )
        )

    def load(self):
        with self.lock:
            if not self.info().available:
                reject(
                    f"{self.kind} unavailable. Check the packages and weights or import a PNG.",
                    503,
                )
            identity = (self.kind, self.info().checkpoint, self.device)
            if Sam.active != identity:
                Sam.active = Sam._predictor = Sam._image_key = None
                try:
                    Sam._predictor = self._build()
                except Exception:
                    logging.exception("Local model load failed")
                    reject(
                        f"Could not load {self.kind}. Check the checkpoint and device.",
                        503,
                    )
                Sam.active = identity
            return Sam._predictor

    def predict(self, src, prompt, seed=None):
        with self.lock:
            p = self.load()
            try:
                key = (src.size, sha256(src.tobytes()).digest())
                if Sam._image_key != key:
                    Sam._image_key = None
                    p.set_image(np.array(src))
                    Sam._image_key = key
                clicks = marks(prompt)
                if clicks:
                    args = dict(
                        point_coords=np.array([p.xy for p in clicks], dtype=np.float32),
                        point_labels=np.array(
                            [p.label for p in clicks], dtype=np.int32
                        ),
                    )
                elif isinstance(prompt, Box):
                    args = dict(box=np.array(prompt.xyxy))
                else:
                    # Binary seeds lack a previous point or box. Supply their extent too.
                    x, y, w, h = cv2.boundingRect(np.asarray(seed))
                    args = dict(
                        mask_input=mask_logits(seed, self.second),
                        box=np.array([x, y, x + w, y + h]),
                    )
                masks, scores, _ = p.predict(**args, multimask_output=len(clicks) == 1)
                return masks[np.argmax(scores)].astype(bool, copy=False)
            except Exception:
                logging.exception("Local inference failed")
                reject(f"{self.kind} failed. Try another prompt or import a PNG.", 503)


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
        if isinstance(prompt, Box):
            return a > 0
        clicked = [(labels[p.xy[1], p.xy[0]], p.label) for p in marks(prompt)]
        include = {i for i, label in clicked if label and i}
        exclude = {i for i, label in clicked if not label}
        keep = list(include - exclude)
        if not keep:
            reject("Include a changed region. Photo difference excludes whole regions.")
        return np.isin(labels, keep)

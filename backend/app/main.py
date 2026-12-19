import json
import re
from hashlib import sha256
from pathlib import Path
from typing import Annotated, Literal
from uuid import uuid4

import cv2
import numpy as np
from fastapi import FastAPI, Form, UploadFile
from fastapi.responses import FileResponse
from PIL import Image
from pydantic import BaseModel, Field

from .segment import (
    CHECKPOINTS,
    Box,
    Click,
    Difference,
    Health,
    MaskPrompt,
    ModelKey,
    Points,
    Sam,
    marks,
)
from .vision import decode, extract, reject, split_regions

root = Path(__file__).resolve().parents[2] / "data"
app = FastAPI(title="Seg2Sim")


class Region(BaseModel):
    id: int
    area: int
    bounds: tuple[int, int, int, int]
    selected: bool


class RegionSelection(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=128)


class Candidate(BaseModel):
    regions: list[Region] = []
    region_map_url: str | None = None
    mask_id: str
    preview_url: str
    cached: bool = False
    warnings: list[str] = []


class Selection(BaseModel):
    mask_id: str
    label: str = Field(min_length=1, max_length=50)


class Request(BaseModel):
    objects: list[Selection] = Field(min_length=1, max_length=12)
    epsilon_ratio: float = Field(default=0.01, gt=0, le=0.1)


Point = tuple[float, float]


class Object(Selection):
    id: str
    mask_url: str
    sprite_url: str
    crop: tuple[int, int, int, int]
    centroid: Point
    pivot: Point
    shapes: dict[str, list[Point]]
    extra_shapes: list[dict[str, list[Point]]] = []
    warnings: list[str]


class Manifest(BaseModel):
    id: str
    width: int
    height: int
    epsilon_ratio: float
    background_url: str
    objects: list[Object]


class Scene(BaseModel):
    id: str
    width: int
    height: int
    mode: Literal["pair", "single"]
    preview_url: str
    empty_url: str | None = None
    manifest: Manifest | None = None


def uid():
    return uuid4().hex


def folder(sid):
    if (
        not re.fullmatch("[a-f0-9]{32}", sid)
        or not (root / sid / "scene.json").exists()
    ):
        reject("Scene not found. Create a new scene.", 404)
    return root / sid


def save(scene):
    path = root / scene.id
    tmp = path / uid()
    tmp.write_text(scene.model_dump_json())
    tmp.replace(path / "scene.json")


def asset(sid, image, key=None):
    key = key or uid()
    image.save(root / sid / (key + ".png"))
    return f"/api/scenes/{sid}/assets/{key}"


def read(sid, url):
    with Image.open(root / sid / (url.split("/")[-1] + ".png")) as im:
        return im.copy()


@app.get("/api/scenes/{sid}")
def get(sid: str) -> Scene:
    return Scene.model_validate_json((folder(sid) / "scene.json").read_text())


@app.get("/api/scenes/{sid}/assets/{key}", response_class=FileResponse)
def fetch(sid: str, key: str):
    path = folder(sid)
    if not re.fullmatch("[a-f0-9]{32}", key) or not (path / (key + ".png")).exists():
        reject("Missing asset. Rebuild scene.", 404)
    return FileResponse(path / (key + ".png"), media_type="image/png")


@app.post("/api/scenes")
def create(
    source: UploadFile,
    mode: Annotated[Literal["pair", "single"], Form()],
    background: UploadFile | None = None,
) -> Scene:
    src = decode(source)
    if mode == "pair" and not background:
        reject("Add an empty background.")
    bg = decode(background, src.size) if background else None
    sid = uid()
    (root / sid).mkdir(parents=True)
    s = Scene(
        id=sid,
        mode=mode,
        width=src.width,
        height=src.height,
        preview_url=asset(sid, src),
        empty_url=asset(sid, bg) if bg else None,
    )
    save(s)
    return s


def store_mask(sid, mask):
    key = uid()
    url = asset(sid, mask, key)
    (root / sid / (key + ".mask")).touch()
    return Candidate(mask_id=key, preview_url=url)


def candidate(sid, mask, prompt=None):
    positives = [p.xy for p in marks(prompt) if p.label]
    labels, regions, removed = split_regions(
        mask, positives, bool(positives) or isinstance(prompt, Box)
    )
    selected = [r["id"] for r in regions if r["selected"]]
    result = store_mask(
        sid, Image.fromarray(np.isin(labels, selected).astype(np.uint8) * 255)
    )
    if removed:
        result.warnings.append(f"Removed {removed} specks or zero-area regions.")
    if len(regions) > 1:
        region_url = asset(sid, Image.fromarray(labels))
        (root / sid / (result.mask_id + ".regions")).write_text(region_url)
        result.region_map_url = region_url
        result.regions = [Region(**r) for r in regions]
    return result


@app.post("/api/scenes/{sid}/masks/{mask_id}/regions")
def choose_regions(sid: str, mask_id: str, selection: RegionSelection) -> Candidate:
    path = folder(sid) / (mask_id + ".regions")
    if not re.fullmatch("[a-f0-9]{32}", mask_id) or not path.is_file():
        reject("Choose a multi-region mask belonging to this scene.")
    labels = np.asarray(read(sid, path.read_text()))
    last = int(labels.max())
    if not all(1 <= i <= last for i in selection.ids):
        reject("Choose a region shown in this preview.")
    selected = np.isin(labels, selection.ids).astype(np.uint8) * 255
    return store_mask(sid, Image.fromarray(selected))


@app.post("/api/scenes/{sid}/masks/import")
def upload(sid: str, mask: UploadFile, seed: bool = False) -> Candidate:
    s = get(sid)
    image = decode(mask, (s.width, s.height), True)
    return store_mask(sid, image) if seed else candidate(sid, image)


@app.post("/api/scenes/{sid}/prepare")
def prepare(sid: str, req: Request) -> Manifest:
    s = get(sid)
    src = read(sid, s.preview_url)
    occupied = np.zeros((s.height, s.width), dtype=np.uint8)
    objects = []
    for sel in req.objects:
        key = sel.mask_id
        if (
            not re.fullmatch("[a-f0-9]{32}", key)
            or not (root / sid / (key + ".mask")).exists()
        ):
            reject("Import a mask belonging to this scene.")
        url = f"/api/scenes/{sid}/assets/{key}"
        mask = read(sid, url)
        if np.any(occupied & np.asarray(mask)):
            reject("Masks overlap. Remove or replace a selection.")
        occupied |= np.asarray(mask)
        sprite, info = extract(src, mask, req.epsilon_ratio)
        objects.append(
            Object(
                **sel.model_dump(),
                id=key,
                mask_url=url,
                sprite_url=asset(sid, sprite),
                **info,
            )
        )
    bg = s.empty_url
    if not bg:
        expanded = cv2.dilate(occupied, np.ones((5, 5), np.uint8))
        repaired = cv2.inpaint(np.asarray(src), expanded, 3, cv2.INPAINT_TELEA)
        bg = asset(sid, Image.fromarray(repaired))
    s.manifest = Manifest(
        id=sid,
        width=s.width,
        height=s.height,
        background_url=bg,
        objects=objects,
        epsilon_ratio=req.epsilon_ratio,
    )
    save(s)
    return s.manifest


models = {key: Sam(key) for key in CHECKPOINTS}


def default_model() -> ModelKey:
    # Availability checks never construct a predictor.
    return next(
        (key for key, adapter in models.items() if adapter.info().available), "sam2"
    )


class ModelHealth(Health):
    method: ModelKey


@app.get("/api/models")
def status() -> dict[str, bool]:
    active = Sam.active
    return {
        key: active is not None and active[0] == model.kind
        for key, model in models.items()
    }


@app.post("/api/models/{model}/load")
def load(model: ModelKey) -> Health:
    selected = models[model]
    selected.load()
    return selected.info()


@app.get("/api/health")
def health() -> ModelHealth:
    key = default_model()
    return ModelHealth(**models[key].info().model_dump(), method=key)


@app.post("/api/scenes/{sid}/masks")
def predict(
    sid: str,
    prompt: Click | Points | Box | MaskPrompt,
    method: ModelKey | Literal["difference"] | None = None,
) -> Candidate:
    s = get(sid)
    seed = None
    if isinstance(prompt, MaskPrompt):
        if method == "difference":
            reject("Choose SAM or SAM 2 to refine a mask.")
        mid = prompt.mask_id
        if (
            not re.fullmatch("[a-f0-9]{32}", mid)
            or not (root / sid / (mid + ".mask")).is_file()
        ):
            reject("Choose a mask from this scene.")
        seed = read(sid, mid)
        ok = True
    elif isinstance(prompt, (Points, Click)):
        clicks = marks(prompt)
        if not any(p.label for p in clicks):
            reject("Add at least one include point.")
        ok = all(0 <= p.xy[0] < s.width and 0 <= p.xy[1] < s.height for p in clicks)
    else:
        x, y, r, b = prompt.xyxy
        ok = 0 <= x < r <= s.width and 0 <= y < b <= s.height
    if not ok:
        reject("Select a point or box inside the image.")
    if method == "difference":
        if not s.empty_url:
            reject("Difference needs an empty background.")
        model = Difference(read(sid, s.empty_url))
    else:
        model = models[method or default_model()]
    src = read(sid, s.preview_url)
    meta = dict(
        image=sha256(src.tobytes()).hexdigest(),
        size=src.size,
        prompt=prompt.model_dump(),
        model=model.info().model_dump(),
        processing="binary-v4-regions",
    )
    key = sha256(json.dumps(meta, sort_keys=True).encode()).hexdigest()
    path = root / sid / (key + ".json")
    if path.exists():
        return Candidate(**json.loads(path.read_text())["candidate"]).model_copy(
            update={"cached": True}
        )
    a = (
        model.predict(src, prompt, seed)
        if seed is not None
        else model.predict(src, prompt)
    )
    if not a.any():
        reject("Empty prediction. Try another prompt.")
    result = candidate(sid, Image.fromarray(a.astype("uint8") * 255), prompt)
    tmp = root / sid / uid()
    tmp.write_text(json.dumps(dict(**meta, candidate=result.model_dump())))
    tmp.replace(path)
    return result

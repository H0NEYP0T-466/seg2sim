"""Export deterministic test geometry from fixture masks."""

import json
from pathlib import Path

from PIL import Image

from app.vision import extract

p = Path(__file__).resolve().parents[1] / "fixtures"
src = Image.open(p / "source.png")
objects = []
for name in ["Mug", "Book", "Star"]:
    _, fields = extract(src, Image.open(p / (name + ".png")), 0.01)
    objects.append(
        dict(
            **fields,
            mask_id=name,
            id=name,
            label=name,
            mask_url="/" + name + ".png",
            sprite_url="",
        )
    )
(p.parent / "frontend/tests/scene.json").write_text(
    json.dumps(
        dict(
            id="fixture",
            width=src.width,
            height=src.height,
            background_url="/empty.png",
            epsilon_ratio=0.01,
            objects=objects,
        )
    )
)

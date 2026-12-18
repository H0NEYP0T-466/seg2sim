import os
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app.segment import Box, Click, Sam


def test_default_checkpoint(monkeypatch):
    monkeypatch.delenv("SAM_CHECKPOINT", raising=False)
    monkeypatch.delenv("SAM_MODEL", raising=False)
    assert (
        Sam().path
        == Path(__file__).resolve().parents[1] / "weights" / "sam_vit_b_01ec64.pth"
    )


@pytest.mark.skipif(
    os.getenv("TEST_SAM") != "1", reason="Set TEST_SAM=1 with SAM weights installed"
)
def test_real_prompts():
    fixture = Path(__file__).resolve().parents[2] / "fixtures"
    sam = Sam()
    assert sam.info().available
    src = Image.open(fixture / "pair.png").convert("RGB")
    for name, prompt in [
        ("Mug", Click(type="point", xy=(280, 160))),
        ("Book", Box(type="box", xyxy=(202, 415, 685, 505))),
    ]:
        mask = sam.predict(src, prompt)
        target = np.asarray(Image.open(fixture / (name + ".png"))) > 0
        score = (mask & target).sum() / (mask | target).sum()
        print(f"{name} {prompt.type} IoU {score:.4f}")
        assert score > 0.75

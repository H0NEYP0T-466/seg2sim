import os
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app.segment import Box, Click, MaskPrompt, Sam, mask_logits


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
@pytest.mark.parametrize("second", [False, True])
def test_real_prompts(second):
    fixture = Path(__file__).resolve().parents[2] / "fixtures"
    sam = Sam(second=second)
    assert sam.info().available
    src = Image.open(fixture / "pair.png").convert("RGB")
    for name, prompt in [
        ("Mug", Click(type="point", xy=(280, 160))),
        ("Mug", MaskPrompt(type="mask", mask_id="fixture")),
        ("Book", Box(type="box", xyxy=(202, 415, 685, 505))),
    ]:
        seed = (
            Image.open(fixture / "Mug.png") if isinstance(prompt, MaskPrompt) else None
        )
        mask = sam.predict(src, prompt, seed)
        target = np.asarray(Image.open(fixture / (name + ".png"))) > 0
        score = (mask & target).sum() / (mask | target).sum()
        print(f"{sam.kind} {name} {prompt.type} IoU {score:.4f}")
        assert score > 0.75


def test_prompt_coordinates():
    mask = Image.new("L", (960, 600), 255)
    original = mask_logits(mask, False)
    second = mask_logits(mask, True)
    assert original.shape == second.shape == (1, 256, 256)
    assert original.dtype == np.float32
    assert np.all(original[0, :160] > 0) and np.all(original[0, 160:] < 0)
    assert np.all(second > 0)

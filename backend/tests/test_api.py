import io
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import main
from app.vision import valid

fixtures = Path(__file__).resolve().parents[2] / "fixtures"


def file(stem):
    return stem + ".png", (fixtures / (stem + ".png")).read_bytes(), "image/png"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "root", tmp_path)
    return TestClient(main.app)


def create(c, mode="pair"):
    r = c.post(
        "/api/scenes",
        files={
            "source": file("pair"),
            **({"background": file("empty")} if mode == "pair" else {}),
        },
        data={"mode": mode},
    )
    assert r.status_code == 200, r.text
    return "/api/scenes/" + r.json()["id"]


def select(c, url, label):
    r = c.post(url + "/masks/import", files={"mask": file(label)})
    return {"label": label, "mask_id": r.json()["mask_id"]}


def test_cutout(client):
    c = client
    u = create(c)
    mug = select(c, u, "Mug")
    r = c.post(u + "/prepare", json={"objects": [mug]})
    assert r.status_code == 200, r.text
    o = r.json()["objects"][0]
    a = np.asarray(Image.open(fixtures / "Mug.png"))
    y, x = np.where(a)
    assert o["crop"] == [234, 98, 252, 189]
    assert np.allclose(o["centroid"], [x.mean(), y.mean()])
    sprite = Image.open(io.BytesIO(c.get(o["sprite_url"]).content))
    assert np.array_equal(np.array(sprite)[:, :, 3], a[98:287, 234:486])
    assert c.get(r.json()["background_url"]).status_code == 200
    assert not valid([(0, 0), (2, 2), (2, 0), (0, 2)])


def test_masks(client, monkeypatch):
    c = client
    u = create(c)
    monkeypatch.setattr(
        main.Sam,
        "info",
        lambda self: main.Health(
            available=False, model="test", checkpoint="none", device="cpu"
        ),
    )
    p = {"type": "point", "xy": [300, 160], "label": 1}
    assert c.post(u + "/masks", json=p).status_code == 503
    assert c.post(u + "/masks", json=dict(p, xy=[-1, 10])).status_code == 422
    url = u + "/masks?method=difference"
    a = c.post(url, json=p).json()
    assert not a["cached"]
    assert c.post(url, json=p).json() == dict(a, cached=True)
    b = c.post(url, json={"type": "box", "xyxy": [130, 400, 750, 510]}).json()
    objects = [
        dict(label=name, mask_id=m["mask_id"])
        for name, m in zip(["Mug", "Book"], [a, b])
    ]
    result = c.post(u + "/prepare", json={"objects": objects})
    assert result.status_code == 200, result.text
    assert c.get(u).json()["manifest"] == result.json()
    assert c.post(create(c) + "/prepare", json={"objects": objects}).status_code == 422
    assert c.post(u + "/prepare", json={"objects": objects * 2}).status_code == 422


def test_inpaint(client, monkeypatch):
    c = client
    u = create(c, "single")
    objects = [select(c, u, name) for name in ["Mug", "Book"]]
    calls = []
    original = main.cv2.inpaint

    def track(src, a, *args):
        calls.append(a)
        return original(src, a, *args)

    monkeypatch.setattr(main.cv2, "inpaint", track)
    r = c.post(u + "/prepare", json={"objects": objects})
    assert len(calls) == 1 and calls[0][150, 300] and calls[0][450, 400]
    bg = np.array(Image.open(io.BytesIO(c.get(r.json()["background_url"]).content)))
    assert bg[150, 300, 2] > 130 and bg[450, 400, 0] > 130


def test_rejections(client):
    c = client
    assert (
        c.post(
            "/api/scenes", files={"source": ("x", b"bad")}, data={"mode": "single"}
        ).status_code
        == 422
    )
    assert (
        c.post(
            "/api/scenes",
            files={"source": ("x", bytes(16 * 1024**2 + 1))},
            data={"mode": "single"},
        ).status_code
        == 413
    )
    u = create(c)
    for size, value in [((960, 600), 0), ((960, 600), 100), ((10, 20), 255)]:
        f = io.BytesIO()
        Image.new("L", size, value).save(f, "PNG")
        assert (
            c.post(
                u + "/masks/import", files={"mask": ("a.png", f.getvalue())}
            ).status_code
            == 422
        )
    assert c.get(u + "/assets/secret").status_code == 404
    assert (
        c.post(
            u + "/prepare", json={"objects": [select(c, u, "Book")], "epsilon_ratio": 2}
        ).status_code
        == 422
    )


def test_orientation_and_size():
    from fastapi import HTTPException, UploadFile

    from app.vision import decode

    stream = io.BytesIO()
    exif = Image.Exif()
    exif[274] = 6
    Image.new("RGB", (40, 60)).save(stream, "JPEG", exif=exif)
    stream.seek(0)
    assert decode(UploadFile(stream)).size == (60, 40)
    stream.seek(0)
    with pytest.raises(HTTPException) as exc:
        decode(UploadFile(stream), (40, 60))
    assert exc.value.status_code == 422


def test_lazy_selection_and_mask_cache(client, monkeypatch):
    built = []

    class Predictor:
        def set_image(self, img):
            self.shape = img.shape[:2]

        def predict(self, mask_input, box, multimask_output):
            assert list(box) == [234, 98, 486, 287]
            assert mask_input.shape == (1, 256, 256)
            assert not multimask_output
            return np.ones((1, *self.shape), dtype=bool), np.ones(1), None

    def build(self):
        built.append(self.kind)
        return Predictor()

    for key in ["active", "_predictor", "_image_key"]:
        monkeypatch.setattr(main.Sam, key, None)
    monkeypatch.setattr(main.Sam, "_build", build)
    monkeypatch.setattr(
        main.Sam,
        "info",
        lambda self: main.Health(
            available=True, model=self.kind, checkpoint="test", device="cpu"
        ),
    )
    assert client.get("/api/models").json() == {
        "sam": False,
        "sam2": False,
        "sam2_tiny": False,
    }
    u = create(client)
    mug = select(client, u, "Mug")
    assert client.get("/api/health").json()["method"] == "sam2"
    assert not built
    for _ in range(2):
        assert client.post("/api/models/sam2/load").status_code == 200
    assert built == ["sam2_hiera_base_plus"]
    prompt = {"type": "mask", "mask_id": mug["mask_id"]}
    assert client.post(u + "/masks?method=difference", json=prompt).status_code == 422
    assert (
        client.post(create(client) + "/masks?method=sam2", json=prompt).status_code
        == 422
    )
    url = u + "/masks?method=sam2"
    assert not client.post(url, json=prompt).json()["cached"]
    assert client.post(url, json=prompt).json()["cached"]
    assert client.post(u + "/masks", json=prompt).json()["cached"]
    assert not client.post(u + "/masks?method=sam2_tiny", json=prompt).json()["cached"]
    assert client.get("/api/models").json() == {
        "sam": False,
        "sam2": False,
        "sam2_tiny": True,
    }
    assert not client.post(u + "/masks?method=sam", json=prompt).json()["cached"]
    assert built == ["sam2_hiera_base_plus", "sam2.1_hiera_tiny", "vit_b"]
    assert client.get("/api/models").json() == {
        "sam": True,
        "sam2": False,
        "sam2_tiny": False,
    }

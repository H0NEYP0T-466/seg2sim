"""Deterministic synthetic controls. Run with backend environment from project root."""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import math

out = Path(__file__).parent
size = (960, 600)
y, x = np.indices(size[::-1])
rng = np.random.default_rng(32)


def rgb(a):
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8"))


light = (
    12 * np.cos((x + y * 0.4) / 350)
    + rng.normal(0, 1.6, x.shape)
    - 9 * ((x % 40 == 0) | (y % 40 == 0))
)
bg = rgb(np.array([216, 228, 237]) + light[..., None])
bg.save(out / "empty.png")
scene = bg.copy()


def layer():
    global mask, d
    mask = Image.new("L", size)
    d = ImageDraw.Draw(mask)


def paint(a):
    global art, p
    art = rgb(a + rng.normal(0, 1.8, x.shape)[..., None])
    p = ImageDraw.Draw(art)


def save(name):
    mask.save(out / (name + ".png"))
    scene.paste(art, (0, 0), mask)


layer()
d.rounded_rectangle((399, 138, 485, 236), 40, 255)
d.rounded_rectangle((411, 156, 466, 217), 22, 0)
d.rounded_rectangle((234, 111, 425, 286), 38, 255)
d.rectangle((234, 111, 425, 217), 255)
d.ellipse((234, 98, 425, 124), 255)
shade = (
    46 * np.cos((x - 293) / 51)
    - 0.15 * (y - 150)
    + 28 * np.exp(-(((x - 260) / 6) ** 2))
    - np.maximum(y - 270, 0) * 2
)
paint([222, 78, 28] + shade[..., None] * [0.85, 1, 0.6])
p.arc((416, 142, 480, 230), 267, 392, "#ffb375", 4)
p.ellipse((234, 98, 425, 125), "#ffd29b")
p.ellipse((240, 102, 419, 121), "#a33717")
p.ellipse((250, 108, 410, 121), "#462b21")
for i in range(8):
    a = math.pi * i / 4
    u, v = 327 + 22 * math.cos(a), 198 + 22 * math.sin(a)
    p.ellipse((u - 13, v - 13, u + 13, v + 13), "#fff4da")
p.ellipse((312, 183, 342, 213), "#ffbb23")
save("Mug")
layer()
d.rounded_rectangle((206, 419, 680, 500), 10, 255)
paint(
    [34, 76, 170]
    + (10 * np.cos(x / 200) + 22 * np.exp(-(((y - 425) / 4) ** 2)) - 0.35 * (y - 451))[
        ..., None
    ]
)
for u in [230, 236, 649, 655]:
    p.rectangle((u, 420, u + 2, 499), "#efc37b")
for u, t, s in [(266, "01", 20), (320, "Applied Physics", 32), (594, "◆", 27)]:
    p.text(
        (u, 458),
        t,
        fill="#fff3cf",
        font=ImageFont.truetype("DejaVuSerif.ttf", s),
        anchor="lm",
    )
save("Book")
scene.save(out / "pair.png")
layer()
points = []
for i in range(10):
    a = math.pi * i / 5 - 1.4
    r = 101 if i % 2 == 0 else 54
    points.append((724 + r * math.cos(a), 211 + r * math.sin(a)))
d.polygon(points, 255)
paint([255, 193, 32] + (211 - y)[..., None] * [0, 0.42, 0.2])
p.line(points + [points[0]], "#d3850e", 7)
save("Star")
scene.save(out / "source.png")

"""Independent polygon annotations made from half-size source preview."""

from pathlib import Path
from PIL import Image, ImageDraw

labels = {
    "Mug": [
        [
            (117, 55),
            (124, 52),
            (141, 50),
            (164, 49),
            (192, 50),
            (207, 52),
            (212, 55),
            (212, 70),
            (223, 69),
            (233, 71),
            (240, 78),
            (243, 88),
            (242, 103),
            (238, 111),
            (230, 117),
            (222, 119),
            (212, 118),
            (212, 127),
            (209, 135),
            (203, 141),
            (197, 143),
            (133, 143),
            (125, 140),
            (119, 134),
            (117, 127),
        ],
        [
            (213, 78),
            (223, 78),
            (229, 81),
            (233, 87),
            (233, 99),
            (230, 105),
            (224, 109),
            (213, 109),
        ],
    ],
    "Book": [
        [
            (103, 213),
            (106, 210),
            (337, 210),
            (340, 213),
            (340, 247),
            (337, 250),
            (106, 250),
            (103, 247),
        ]
    ],
    "Star": [
        [
            (318, 82),
            (350, 82),
            (371, 56),
            (381, 87),
            (411, 99),
            (385, 118),
            (384, 151),
            (357, 132),
            (326, 140),
            (335, 109),
        ]
    ],
}
for key, loops in labels.items():
    im = Image.new("L", (960, 600))
    for i, loop in enumerate(loops):
        ImageDraw.Draw(im).polygon([(2 * x, 2 * y) for x, y in loop], 0 if i else 255)
    im.save(Path(__file__).parent / f"ref-{key}.png")

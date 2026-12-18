import io

import cv2
import numpy as np
from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps
from shapely.geometry import Polygon


def reject(message, code=422):
    raise HTTPException(code, message)


def decode(file: UploadFile, size=None, binary=False):
    data = file.file.read(16 * 1024**2 + 1)
    if len(data) > 16 * 1024**2:
        reject("Choose a file under 16 MiB.", 413)
    try:
        with Image.open(io.BytesIO(data)) as im:
            if im.width * im.height > 12_000_000:
                reject("Resize to 12 megapixels or less.", 413)
            if im.format not in (["PNG"] if binary else ["PNG", "JPEG"]):
                reject("Use PNG masks and PNG or JPEG photos.")
            im = ImageOps.exif_transpose(im)
            if size and im.size != size:
                reject("Match the normalized source dimensions.")
            if not binary:
                return im.convert("RGB")
            a = np.array(im.convert("L"))
            if not np.isin(a, [0, 1, 255]).all():
                reject("Use a binary black and white PNG.")
            if not a.any():
                reject("Empty mask. Select foreground pixels.")
            return Image.fromarray((a > 0).astype(np.uint8) * 255)
    except Image.DecompressionBombError:
        reject("Resize the photo.", 413)
    except (OSError, ValueError, SyntaxError):
        reject("Unreadable image. Try exporting a new PNG.")


def valid(points):
    if len(points) < 3:
        return False
    poly = Polygon(points)
    return poly.is_valid and poly.area > 0


def extract(src, mask, eps):
    a = np.array(mask)
    m = cv2.moments(a, binaryImage=True)
    if not m["m00"]:
        reject("Empty mask. Retry selection.")
    c = np.array([m["m10"], m["m01"]]) / m["m00"]
    x, y, w, h = cv2.boundingRect(a)
    contours, _ = cv2.findContours(a, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if len(contours) != 1:
        reject("Disconnected foreground. Import a single connected object.")
    contour = contours[0]
    hull = cv2.convexHull(contour).reshape(-1, 2)
    if not valid(hull):
        reject("Degenerate shape. Select a larger region.")
    simple = cv2.approxPolyDP(
        contour, eps * cv2.arcLength(contour, True), True
    ).reshape(-1, 2)
    simple = np.array(list(dict.fromkeys(map(tuple, simple))))
    warnings = []
    if not valid(simple) or len(simple) > 512:
        warnings.append("Invalid or overly complex contour. Using hull.")
        simple = hull
    box = np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])
    sprite = src.crop((x, y, x + w, y + h))
    sprite.putalpha(mask.crop((x, y, x + w, y + h)))
    return sprite, dict(
        crop=[x, y, w, h],
        centroid=c.tolist(),
        pivot=(c - [x, y]).tolist(),
        shapes={
            k: (v - c).tolist()
            for k, v in dict(box=box, hull=hull, contour=simple).items()
        },
        warnings=warnings,
    )

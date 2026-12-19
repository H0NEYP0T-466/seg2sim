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
    n, labels, stats, _ = cv2.connectedComponentsWithStats(a)
    if n > 129:
        reject("Choose at most 128 regions per object.")
    shapes = []
    warnings = []
    for k in range(1, n):
        left, top, width, height, _ = map(int, stats[k])
        roi = (labels[top : top + height, left : left + width] == k).astype(np.uint8)
        contours, _ = cv2.findContours(
            roi, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE, offset=(left, top)
        )
        contour = contours[0]
        hull = cv2.convexHull(contour).reshape(-1, 2)
        if not valid(hull):
            reject("A selected region has no collision area. Deselect it and retry.")
        simple = cv2.approxPolyDP(
            contour, eps * cv2.arcLength(contour, True), True
        ).reshape(-1, 2)
        simple = np.array(list(dict.fromkeys(map(tuple, simple))))
        if not valid(simple) or len(simple) > 512:
            warnings.append(f"Invalid contour for region {k}. Using its hull.")
            simple = hull
        right, bottom = left + width, top + height
        box = np.array([[left, top], [right, top], [right, bottom], [left, bottom]])
        shapes.append(
            {
                key: (vertices - c).tolist()
                for key, vertices in dict(box=box, hull=hull, contour=simple).items()
            }
        )
    sprite = src.crop((x, y, x + w, y + h))
    sprite.putalpha(mask.crop((x, y, x + w, y + h)))
    return sprite, dict(
        crop=[x, y, w, h],
        centroid=c.tolist(),
        pivot=(c - [x, y]).tolist(),
        shapes=shapes[0],
        extra_shapes=shapes[1:],
        warnings=warnings,
    )


def split_regions(mask, positives=(), prefer_largest=False):
    """Assign compact IDs by area. Preserve explicitly marked small islands."""
    a = np.asarray(mask)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(a, connectivity=8)
    if n == 1:
        reject("Empty mask. Retry selection.")
    areas = stats[:, cv2.CC_STAT_AREA]
    hits = {int(labels[y, x]) for x, y in positives} - {0}
    largest = int(areas[1:].argmax()) + 1
    threshold = max(8, int(np.ceil(areas[largest] * 0.001)))
    keep = set(np.flatnonzero(areas >= threshold)) | hits | {largest}
    keep.discard(0)
    if len(keep) > 128:
        reject(
            "More than 128 substantial regions. Narrow the selection or clean up the mask."
        )
    lookup = np.zeros(n, dtype=np.uint8)
    regions = []
    for k in sorted(keep, key=lambda i: (-int(areas[i]), i)):
        x, y, w, h, area = map(int, stats[k])
        if (
            w < 2
            or h < 2
            or area < 3
            or (
                area <= max(w, h)
                and cv2.contourArea(
                    cv2.convexHull(
                        cv2.findNonZero(
                            (labels[y : y + h, x : x + w] == k).astype(np.uint8)
                        )
                    )
                )
                == 0
            )
        ):
            continue
        number = len(regions) + 1
        lookup[k] = number
        selected = k in hits if hits else (not prefer_largest or not regions)
        regions.append(
            dict(id=number, area=area, selected=selected, bounds=(x, y, w, h))
        )
    if not regions:
        reject("Only isolated pixels or thin lines found. Select a larger area.")
    if not any(r["selected"] for r in regions):
        regions[0]["selected"] = True
    return lookup[labels], regions, n - 1 - len(regions)

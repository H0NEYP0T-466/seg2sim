"""Fetch and verify Meta's ViT-B weights without exposing partial files to the API."""

import hashlib
import shutil
import tempfile
from pathlib import Path
from urllib.request import urlopen

from app.segment import DEFAULT_WEIGHTS, SAM_SHA256

URL = "https://dl.fbaipublicfiles.com/segment_anything/sam_vit_b_01ec64.pth"


def verify(path: Path) -> bool:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest() == SAM_SHA256


def install():
    target = DEFAULT_WEIGHTS
    if target.exists():
        if not verify(target):
            raise SystemExit(f"Checksum mismatch. Move {target} aside before retrying.")
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target.parent) as folder:
            partial = Path(folder) / "download.part"
            with urlopen(URL, timeout=90) as response, partial.open("wb") as out:
                shutil.copyfileobj(response, out, length=1024 * 1024)
            if not verify(partial):
                raise SystemExit("SHA-256 mismatch. The checkpoint was not installed.")
            partial.replace(target)
    print(f"Verified {target} ({SAM_SHA256})")


if __name__ == "__main__":
    install()

"""Fetch and verify Meta's SAM weights without exposing partial files to the API."""

import argparse
import hashlib
import shutil
import tempfile
from pathlib import Path
from urllib.request import urlopen

from app.segment import CHECKPOINTS


def verify(path: Path, expected: str) -> bool:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest() == expected


def install(target, expected, url):
    if target.exists():
        if not verify(target, expected):
            raise SystemExit(f"Checksum mismatch. Move {target} aside before retrying.")
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target.parent) as folder:
            partial = Path(folder) / "download.part"
            with urlopen(url, timeout=90) as response, partial.open("wb") as out:
                shutil.copyfileobj(response, out, length=1024 * 1024)
            if not verify(partial, expected):
                raise SystemExit("SHA-256 mismatch. The checkpoint was not installed.")
            partial.replace(target)
    print(f"Verified {target} ({expected})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "model", choices=[*CHECKPOINTS, "both", "all"], nargs="?", default="sam2"
    )
    choice = parser.parse_args().model
    # Keep the original two-model installer command working.
    keys = (
        list(CHECKPOINTS)
        if choice == "all"
        else ["sam", "sam2_tiny"]
        if choice == "both"
        else [choice]
    )
    for key in keys:
        checkpoint = CHECKPOINTS[key]
        install(checkpoint.path, checkpoint.digest, checkpoint.url)

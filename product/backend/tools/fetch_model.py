"""Fetch and verify the MediaPipe hand landmark bundle.

The detector is a third-party artefact (Google, Apache-2.0). It is pinned by
SHA-256 so that "the model is what the evaluation used" is checkable rather than
asserted. Downloading is the only network access this product ever performs, and
it happens once, at setup — never at request time.

    python tools/fetch_model.py            # download if missing, then verify
    python tools/fetch_model.py --verify   # verify only; no network
"""

from __future__ import annotations

import argparse
import hashlib
import urllib.request
from pathlib import Path

TARGET = Path(__file__).resolve().parent.parent / "models" / "hand_landmarker.task"
URL = (
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
    "hand_landmarker/float16/1/hand_landmarker.task"
)
SHA256 = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"


def digest(path: Path) -> str:
    sha = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            sha.update(chunk)
    return sha.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="verify only, do not download")
    args = parser.parse_args()

    if not TARGET.exists():
        if args.verify:
            print(f"missing: {TARGET}")
            return 1
        TARGET.parent.mkdir(parents=True, exist_ok=True)
        print(f"downloading {URL}")
        with urllib.request.urlopen(URL, timeout=120) as response:  # noqa: S310 - fixed https URL
            TARGET.write_bytes(response.read())

    actual = digest(TARGET)
    if actual != SHA256:
        print(f"hash mismatch\nexpected {SHA256}\nactual   {actual}")
        return 2
    print(f"ok {TARGET.name} {actual[:16]}… {TARGET.stat().st_size} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

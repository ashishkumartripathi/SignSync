"""Live smoke probe: is the running build actually answering?

Sends a blank frame and expects `no_hand`, which proves the detector ran and
found nothing — an honest rejection rather than a crash or a fabricated reading.

    python product/scripts/probe.py --base http://127.0.0.1:8119
"""

from __future__ import annotations

import argparse
import io
import sys

import httpx
from PIL import Image


def blank_png(width: int = 480, height: int = 360) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), (200, 200, 200)).save(buffer, format="PNG")
    return buffer.getvalue()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8119")
    args = parser.parse_args()

    with httpx.Client(base_url=args.base, timeout=30.0) as client:
        health = client.get("/api/v2/health")
        health.raise_for_status()
        payload = health.json()
        print(f"health      {payload['status']}  schema={payload['schemaVersion']}  engine={payload['engine']}")
        if payload["status"] != "ok":
            print("FAIL: the engine is not loaded")
            return 1

        shapes = client.get("/api/v2/shapes").json()
        print(f"shapes      {shapes['count']}")
        if shapes["count"] != 12:
            print("FAIL: unexpected vocabulary size")
            return 1

        frame = client.post(
            "/api/v2/recognize",
            files={"file": ("blank.png", blank_png(), "image/png")},
        )
        frame.raise_for_status()
        result = frame.json()
        print(f"blank frame {result['state']}  detectMs={result['timing']['detectMs']}")
        if result["state"] != "no_hand":
            print(f"FAIL: a blank frame was reported as {result['state']}")
            return 1

        page = client.get("/")
        page.raise_for_status()
        if "SignSync" not in page.text:
            print("FAIL: the served page is not this product's build")
            return 1
        print(f"page        {len(page.text)} bytes")

    print("probe ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Decoding of untrusted image payloads, with hard bounds applied first.

The rules here exist because the endpoint is reachable by anyone who can open the
page:

* the byte length is checked *before* the decoder sees the buffer;
* the declared format is confirmed from magic bytes, not from the multipart
  ``Content-Type`` header, which the client controls;
* the pixel count is checked from the header *before* full decompression, so a
  20 000 x 20 000 PNG cannot be used to exhaust memory;
* anything that fails to decode becomes one typed error, never a 500.
"""

from __future__ import annotations

import base64
import binascii
import io

import numpy as np
from PIL import Image, UnidentifiedImageError

from .errors import InvalidPayload, PayloadTooLarge, UnsupportedMedia

_SIGNATURES: tuple[tuple[bytes, str], ...] = (
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"BM", "image/bmp"),
)


def sniff_mime(data: bytes) -> str | None:
    """Return the real MIME type from magic bytes, or ``None``."""

    for signature, mime in _SIGNATURES:
        if data.startswith(signature):
            return mime
    if len(data) > 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def decode_image(
    data: bytes,
    *,
    max_bytes: int,
    max_pixels: int,
    allowed: tuple[str, ...],
) -> tuple[np.ndarray, str]:
    """Decode to an ``(H, W, 3)`` uint8 RGB array and its verified MIME type."""

    if not data:
        raise InvalidPayload("The image body was empty.")
    if len(data) > max_bytes:
        raise PayloadTooLarge(f"The image exceeds the {max_bytes // 1024} KiB limit.")

    mime = sniff_mime(data)
    if mime is None:
        raise UnsupportedMedia("Only PNG, JPEG, WebP and BMP are accepted.")
    if mime not in allowed:
        raise UnsupportedMedia(f"{mime} is not an accepted image type.")

    try:
        with Image.open(io.BytesIO(data)) as probe:
            width, height = probe.size
            if width < 8 or height < 8:
                raise InvalidPayload("The image is too small to contain a hand.")
            if width * height > max_pixels:
                raise PayloadTooLarge(
                    f"The image is {width}x{height}; the limit is {max_pixels} pixels."
                )
            probe.load()
            rgb = probe.convert("RGB")
    except UnidentifiedImageError as exc:
        raise InvalidPayload("The image could not be decoded.") from exc
    except OSError as exc:
        raise InvalidPayload("The image is truncated or corrupt.") from exc

    array = np.asarray(rgb, dtype=np.uint8)
    if array.ndim != 3 or array.shape[2] != 3:  # pragma: no cover - PIL guarantees this
        raise InvalidPayload("The image could not be converted to RGB.")
    return array, mime


def decode_base64_image(payload: str, *, max_chars: int) -> bytes:
    """Decode a bare base64 string or a ``data:`` URI, bounded in size."""

    if not payload:
        raise InvalidPayload("No image data was supplied.")
    if len(payload) > max_chars:
        raise PayloadTooLarge("The encoded image is too large.")

    body = payload
    if body.startswith("data:"):
        header, _, body = body.partition(",")
        if ";base64" not in header:
            raise InvalidPayload("Only base64 data URIs are accepted.")
    try:
        return base64.b64decode(body, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise InvalidPayload("The image data was not valid base64.") from exc

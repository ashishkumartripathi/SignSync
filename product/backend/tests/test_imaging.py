"""Input validation tests. Every one of these is a request an attacker can send."""

from __future__ import annotations

import base64

import numpy as np
import pytest
from PIL import Image

from accsyn.errors import InvalidPayload, PayloadTooLarge, UnsupportedMedia
from accsyn.imaging import decode_base64_image, decode_image, sniff_mime
from conftest import jpeg_bytes, png_bytes

ALLOWED = ("image/png", "image/jpeg", "image/webp", "image/bmp")


def _decode(data: bytes, *, max_bytes: int = 200_000, max_pixels: int = 1_000_000):
    return decode_image(data, max_bytes=max_bytes, max_pixels=max_pixels, allowed=ALLOWED)


def test_decodes_png_and_reports_the_real_type() -> None:
    rgb, mime = _decode(png_bytes())
    assert mime == "image/png"
    assert rgb.shape == (240, 320, 3)
    assert rgb.dtype == np.uint8


def test_decodes_jpeg() -> None:
    rgb, mime = _decode(jpeg_bytes())
    assert mime == "image/jpeg"
    assert rgb.shape[:2] == (240, 320)


def test_rejects_a_type_that_is_not_on_the_allow_list() -> None:
    buffer = __import__("io").BytesIO()
    Image.new("RGB", (40, 40)).save(buffer, format="GIF")
    with pytest.raises(UnsupportedMedia):
        _decode(buffer.getvalue())


def test_rejects_a_body_that_is_not_an_image() -> None:
    with pytest.raises(UnsupportedMedia):
        _decode(b"<html>not an image</html>")


def test_rejects_a_truncated_png() -> None:
    data = png_bytes()
    with pytest.raises(InvalidPayload):
        _decode(data[: len(data) // 3])


def test_rejects_before_decoding_when_bytes_exceed_the_limit() -> None:
    with pytest.raises(PayloadTooLarge):
        _decode(png_bytes(1200, 1200), max_bytes=1024)


def test_rejects_a_decompression_bomb_by_pixel_count() -> None:
    # A 3000x3000 image of one colour compresses to a few KiB; only a pixel-count
    # check catches it before the decoder allocates 27 MB.
    buffer = __import__("io").BytesIO()
    Image.new("RGB", (3000, 3000), (10, 10, 10)).save(buffer, format="PNG")

    with pytest.raises(PayloadTooLarge):
        _decode(buffer.getvalue(), max_bytes=5_000_000, max_pixels=1_000_000)


def test_rejects_an_empty_body() -> None:
    with pytest.raises(InvalidPayload):
        _decode(b"")


def test_sniffing_ignores_a_lying_content_type() -> None:
    assert sniff_mime(png_bytes()) == "image/png"
    assert sniff_mime(b"\xff\xd8\xff\xe0rest") == "image/jpeg"
    assert sniff_mime(b"RIFF0000WEBPVP8 ") == "image/webp"
    assert sniff_mime(b"II*\x00") is None  # TIFF: valid image, not accepted here


def test_base64_helper_accepts_a_data_uri_and_bare_base64() -> None:
    raw = png_bytes()
    encoded = base64.b64encode(raw).decode()

    assert decode_base64_image(f"data:image/png;base64,{encoded}", max_chars=10**6) == raw
    assert decode_base64_image(encoded, max_chars=10**6) == raw


def test_base64_helper_rejects_garbage_and_oversize() -> None:
    with pytest.raises(InvalidPayload):
        decode_base64_image("data:image/png;base64,!!!!", max_chars=1000)
    with pytest.raises(PayloadTooLarge):
        decode_base64_image("A" * 5000, max_chars=1000)
    with pytest.raises(InvalidPayload):
        decode_base64_image("", max_chars=1000)

"""Error model shared by the API and the recognition engine.

One shape for every failure: a stable machine code, a human message, and an
HTTP status. The client can branch on ``code`` without parsing prose, and the
message never contains a stack trace, a path or a model artifact name.
"""

from __future__ import annotations


class AccsynError(Exception):
    """Base class for expected, client-visible failures."""

    code = "error"
    status = 400

    def __init__(self, message: str, *, code: str | None = None, status: int | None = None) -> None:
        super().__init__(message)
        self.message = message
        if code is not None:
            self.code = code
        if status is not None:
            self.status = status

    def as_payload(self) -> dict:
        return {"error": {"code": self.code, "message": self.message}}


class InvalidPayload(AccsynError):
    code = "invalid_payload"
    status = 400


class UnsupportedMedia(AccsynError):
    code = "unsupported_media"
    status = 415


class PayloadTooLarge(AccsynError):
    code = "payload_too_large"
    status = 413


class NotFound(AccsynError):
    code = "not_found"
    status = 404


class Unauthorized(AccsynError):
    code = "unauthorized"
    status = 401


class ConsentRequired(AccsynError):
    code = "consent_required"
    status = 403


class EngineUnavailable(AccsynError):
    code = "engine_unavailable"
    status = 503

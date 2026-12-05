"""Accio SignSync — an independent implementation of the SignSync product.

This package is self-contained. It does not import, wrap or re-export anything
from the neighbouring ``backend/`` application, which belongs to a different
line of work and carries its own API, models and vocabulary. The only shared
thing is the repository they are committed to.

Layout
------
``accsyn.config``    settings resolved from the ``ACCSYN_`` environment namespace
``accsyn.db``        SQLite schema, versioned migrations, session/dataset stores
``accsyn.geometry``  handshape classifier over 21 landmarks (the recognition engine)
``accsyn.landmarks`` MediaPipe Tasks wrapper (third-party library, own code)
``accsyn.imaging``   bounded, validated decoding of untrusted image payloads
``accsyn.api``       ``/api/v2`` router
``accsyn.app``       application factory
"""

__all__ = ["__version__"]

__version__ = "0.1.0"

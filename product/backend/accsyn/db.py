"""SQLite persistence: sessions, consent, dataset provenance, model registry.

Three properties matter more than features here.

* **Migrations are append-only.** ``MIGRATIONS`` is a list of numbered scripts.
  A released number is never edited; a change is a new number. ``schema_version``
  records what has been applied so a copy of the database can be upgraded in
  place and audited afterwards.
* **No image data in the transcript store.** ``entries`` has no column for a
  frame, a crop or landmarks. The privacy statement in the UI is therefore a
  fact about the schema, not a retention policy somebody has to remember.
* **Dataset samples are separate and consented.** Images are written only when
  the operator enabled capture *and* the user turned consent on, and each row
  records the consent version that was in force. Filenames are content hashes,
  never user-supplied text, so a crafted label cannot escape the directory.
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from .errors import AccsynError, NotFound

MIGRATIONS: list[tuple[int, str]] = [
    (
        1,
        """
        CREATE TABLE sessions (
            id         TEXT PRIMARY KEY,
            title      TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE entries (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            token      TEXT NOT NULL,
            shape      TEXT NOT NULL,
            score      REAL NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE INDEX entries_by_session ON entries(session_id, id);
        """,
    ),
    (
        2,
        """
        CREATE TABLE consent (
            id              INTEGER PRIMARY KEY CHECK (id = 1),
            dataset_capture INTEGER NOT NULL DEFAULT 0,
            version         TEXT NOT NULL,
            updated_at      TEXT NOT NULL
        );
        CREATE TABLE dataset_samples (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            label           TEXT NOT NULL,
            shape_id        TEXT,
            sha256          TEXT NOT NULL,
            mime            TEXT NOT NULL,
            bytes           INTEGER NOT NULL,
            width           INTEGER NOT NULL,
            height          INTEGER NOT NULL,
            captured_at     TEXT NOT NULL,
            consent_version TEXT NOT NULL,
            UNIQUE (sha256, label)
        );
        CREATE INDEX samples_by_label ON dataset_samples(label, id);
        """,
    ),
    (
        3,
        """
        CREATE TABLE models (
            id         TEXT PRIMARY KEY,
            kind       TEXT NOT NULL,
            status     TEXT NOT NULL
                       CHECK (status IN ('candidate','active','quarantined','retired')),
            provenance TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE evaluations (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            model_id   TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
            dataset    TEXT NOT NULL,
            samples    INTEGER NOT NULL,
            top1       REAL NOT NULL,
            detail     TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL
        );
        CREATE INDEX evaluations_by_model ON evaluations(model_id, id DESC);
        """,
    ),
]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _row(row: sqlite3.Row | None) -> dict | None:
    return dict(row) if row is not None else None


class Repository:
    """All database access for the product, behind one object."""

    def __init__(self, path: Path | str, *, dataset_dir: Path | str | None = None) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.dataset_dir = Path(dataset_dir) if dataset_dir else self.path.parent / "dataset"
        self._lock = threading.Lock()
        self._migrate()

    # -- plumbing --------------------------------------------------------

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            connection = sqlite3.connect(self.path, timeout=10.0)
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            connection.execute("PRAGMA journal_mode = WAL")
            try:
                yield connection
                connection.commit()
            except Exception:
                connection.rollback()
                raise
            finally:
                connection.close()

    def _migrate(self) -> None:
        with self._connect() as connection:
            connection.execute(
                "CREATE TABLE IF NOT EXISTS schema_version ("
                " version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)"
            )
            applied = {
                row["version"]
                for row in connection.execute("SELECT version FROM schema_version").fetchall()
            }
            for version, script in MIGRATIONS:
                if version in applied:
                    continue
                connection.executescript(script)
                connection.execute(
                    "INSERT INTO schema_version (version, applied_at) VALUES (?, ?)",
                    (version, _now()),
                )

    def schema_version(self) -> int:
        with self._connect() as connection:
            row = connection.execute("SELECT MAX(version) AS v FROM schema_version").fetchone()
        return int(row["v"] or 0)

    # -- sessions --------------------------------------------------------

    def create_session(self, title: str = "") -> dict:
        identifier = uuid.uuid4().hex[:12]
        stamp = _now()
        clean = (title or "").strip()[:80] or f"Session {stamp[:10]}"
        with self._connect() as connection:
            connection.execute(
                "INSERT INTO sessions (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
                (identifier, clean, stamp, stamp),
            )
        return {"id": identifier, "title": clean, "createdAt": stamp, "updatedAt": stamp, "entries": 0}

    def list_sessions(self) -> list[dict]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT s.id, s.title, s.created_at, s.updated_at, COUNT(e.id) AS n
                FROM sessions s LEFT JOIN entries e ON e.session_id = s.id
                GROUP BY s.id
                ORDER BY s.updated_at DESC
                """
            ).fetchall()
        return [
            {
                "id": row["id"],
                "title": row["title"],
                "createdAt": row["created_at"],
                "updatedAt": row["updated_at"],
                "entries": row["n"],
            }
            for row in rows
        ]

    def get_session(self, session_id: str) -> dict:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT id, title, created_at, updated_at FROM sessions WHERE id = ?",
                (session_id,),
            ).fetchone()
        if row is None:
            raise NotFound("That session does not exist.")
        return {
            "id": row["id"],
            "title": row["title"],
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "entries": len(self.entries(session_id)),
        }

    def delete_session(self, session_id: str) -> None:
        with self._connect() as connection:
            cursor = connection.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
            connection.execute("DELETE FROM entries WHERE session_id = ?", (session_id,))
        if cursor.rowcount == 0:
            raise NotFound("That session does not exist.")

    def purge_sessions(self) -> int:
        with self._connect() as connection:
            cursor = connection.execute("DELETE FROM sessions")
            connection.execute("DELETE FROM entries")
        return int(cursor.rowcount)

    # -- entries ---------------------------------------------------------

    def add_entry(self, session_id: str, token: str, shape: str, score: float) -> dict:
        stamp = _now()
        with self._connect() as connection:
            exists = connection.execute(
                "SELECT 1 FROM sessions WHERE id = ?", (session_id,)
            ).fetchone()
            if exists is None:
                raise NotFound("That session does not exist.")
            cursor = connection.execute(
                "INSERT INTO entries (session_id, token, shape, score, created_at)"
                " VALUES (?, ?, ?, ?, ?)",
                (session_id, token[:40], shape[:40], float(score), stamp),
            )
            connection.execute(
                "UPDATE sessions SET updated_at = ? WHERE id = ?", (stamp, session_id)
            )
        return {
            "id": int(cursor.lastrowid),
            "token": token[:40],
            "shape": shape[:40],
            "score": round(float(score), 4),
            "createdAt": stamp,
        }

    def entries(self, session_id: str) -> list[dict]:
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT id, token, shape, score, created_at FROM entries"
                " WHERE session_id = ? ORDER BY id",
                (session_id,),
            ).fetchall()
        return [
            {
                "id": row["id"],
                "token": row["token"],
                "shape": row["shape"],
                "score": row["score"],
                "createdAt": row["created_at"],
            }
            for row in rows
        ]

    def export(self, session_id: str) -> dict:
        session = self.get_session(session_id)
        items = self.entries(session_id)
        return {
            "session": session,
            "text": " ".join(item["token"] for item in items).strip(),
            "entries": items,
            "note": "Tokens and shape ids only. No image, crop or landmark is stored.",
        }

    # -- consent ---------------------------------------------------------

    def set_consent(self, enabled: bool, version: str) -> dict:
        stamp = _now()
        with self._connect() as connection:
            connection.execute(
                "INSERT INTO consent (id, dataset_capture, version, updated_at)"
                " VALUES (1, ?, ?, ?)"
                " ON CONFLICT(id) DO UPDATE SET dataset_capture = excluded.dataset_capture,"
                " version = excluded.version, updated_at = excluded.updated_at",
                (1 if enabled else 0, version, stamp),
            )
        return {"datasetCapture": enabled, "version": version, "updatedAt": stamp}

    def consent(self, default_version: str) -> dict:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT dataset_capture, version, updated_at FROM consent WHERE id = 1"
            ).fetchone()
        if row is None:
            return {"datasetCapture": False, "version": default_version, "updatedAt": None}
        return {
            "datasetCapture": bool(row["dataset_capture"]),
            "version": row["version"],
            "updatedAt": row["updated_at"],
        }

    # -- dataset ---------------------------------------------------------

    def add_sample(
        self,
        *,
        label: str,
        shape_id: str | None,
        data: bytes,
        mime: str,
        width: int,
        height: int,
        consent_version: str,
    ) -> dict:
        digest = hashlib.sha256(data).hexdigest()
        extension = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/bmp": "bmp"}[mime]
        self.dataset_dir.mkdir(parents=True, exist_ok=True)
        target = self.dataset_dir / f"{digest}.{extension}"
        # Content-addressed: an identical sample is stored once, and the name
        # cannot be influenced by the caller.
        if not target.exists():
            target.write_bytes(data)
        stamp = _now()
        with self._connect() as connection:
            try:
                cursor = connection.execute(
                    "INSERT INTO dataset_samples"
                    " (label, shape_id, sha256, mime, bytes, width, height, captured_at, consent_version)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (label[:40], shape_id, digest, mime, len(data), width, height, stamp, consent_version),
                )
            except sqlite3.IntegrityError:
                existing = connection.execute(
                    "SELECT id FROM dataset_samples WHERE sha256 = ? AND label = ?",
                    (digest, label[:40]),
                ).fetchone()
                return {"id": existing["id"], "sha256": digest, "duplicate": True}
        return {"id": int(cursor.lastrowid), "sha256": digest, "duplicate": False}

    def samples(self) -> list[dict]:
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT id, label, shape_id, sha256, mime, bytes, width, height,"
                " captured_at, consent_version FROM dataset_samples ORDER BY id"
            ).fetchall()
        return [dict(row) for row in rows]

    def sample_counts(self) -> dict[str, int]:
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT label, COUNT(*) AS n FROM dataset_samples GROUP BY label ORDER BY label"
            ).fetchall()
        return {row["label"]: row["n"] for row in rows}

    def delete_dataset(self) -> int:
        """Remove every stored sample, file included. Used by 'delete my data'."""

        with self._connect() as connection:
            cursor = connection.execute("DELETE FROM dataset_samples")
        removed = 0
        if self.dataset_dir.is_dir():
            for item in self.dataset_dir.iterdir():
                if item.is_file():
                    item.unlink(missing_ok=True)
                    removed += 1
        return int(cursor.rowcount) or removed

    # -- models ----------------------------------------------------------

    def register_model(
        self,
        *,
        model_id: str,
        kind: str,
        status: str,
        provenance: dict | None = None,
    ) -> dict:
        if status not in {"candidate", "active", "quarantined", "retired"}:
            raise ValueError(f"unknown model status {status!r}")
        stamp = _now()
        with self._connect() as connection:
            connection.execute(
                "INSERT INTO models (id, kind, status, provenance, created_at, updated_at)"
                " VALUES (?, ?, ?, ?, ?, ?)"
                " ON CONFLICT(id) DO UPDATE SET status = excluded.status,"
                " provenance = excluded.provenance, updated_at = excluded.updated_at",
                (model_id, kind, status, json.dumps(provenance or {}, sort_keys=True), stamp, stamp),
            )
        return self.model(model_id)

    def model(self, model_id: str) -> dict:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT id, kind, status, provenance, created_at, updated_at FROM models WHERE id = ?",
                (model_id,),
            ).fetchone()
            if row is None:
                raise NotFound("That model is not registered.")
            latest = connection.execute(
                "SELECT id, dataset, samples, top1, created_at FROM evaluations"
                " WHERE model_id = ? ORDER BY id DESC LIMIT 1",
                (model_id,),
            ).fetchone()
        payload = _row(row) or {}
        payload["provenance"] = json.loads(payload.get("provenance") or "{}")
        payload["latestEvaluation"] = _row(latest)
        return payload

    def models(self) -> list[dict]:
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT id, kind, status, created_at, updated_at FROM models ORDER BY created_at"
            ).fetchall()
        return [dict(row) for row in rows]

    def record_evaluation(
        self, *, model_id: str, dataset: str, samples: int, top1: float, detail: dict | None = None
    ) -> dict:
        stamp = _now()
        with self._connect() as connection:
            if connection.execute("SELECT 1 FROM models WHERE id = ?", (model_id,)).fetchone() is None:
                raise NotFound("That model is not registered.")
            cursor = connection.execute(
                "INSERT INTO evaluations (model_id, dataset, samples, top1, detail, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (model_id, dataset[:120], int(samples), float(top1), json.dumps(detail or {}), stamp),
            )
        return {"id": int(cursor.lastrowid), "modelId": model_id, "samples": samples, "top1": top1}

    def promote(self, model_id: str, *, min_samples: int, min_accuracy: float) -> dict:
        """Promote a candidate only if its latest evaluation clears the gate."""

        detail = self.model(model_id)
        evaluation = detail.get("latestEvaluation")
        if evaluation is None:
            raise AccsynError(
                "A model cannot be promoted without an evaluation.",
                code="evaluation_required",
                status=409,
            )
        if int(evaluation["samples"]) < min_samples:
            raise AccsynError(
                f"The latest evaluation used {evaluation['samples']} samples; "
                f"at least {min_samples} are required.",
                code="insufficient_samples",
                status=409,
            )
        if float(evaluation["top1"]) < min_accuracy:
            raise AccsynError(
                f"Top-1 of {evaluation['top1']:.3f} is below the required {min_accuracy:.2f}.",
                code="below_accuracy_gate",
                status=409,
            )
        stamp = _now()
        with self._connect() as connection:
            connection.execute(
                "UPDATE models SET status = 'retired', updated_at = ?"
                " WHERE kind = ? AND status = 'active' AND id <> ?",
                (stamp, detail["kind"], model_id),
            )
            connection.execute(
                "UPDATE models SET status = 'active', updated_at = ? WHERE id = ?",
                (stamp, model_id),
            )
        return self.model(model_id)

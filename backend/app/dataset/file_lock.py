"""Cross-platform advisory file locking and durable atomic write helpers.

Combines a per-process ``threading.Lock`` (keyed by resolved lock path) with an
OS advisory lock (``msvcrt.locking`` on Windows, ``fcntl.flock`` on POSIX) so
multi-threaded and multi-process writers serialize cleanly without introducing
an external database dependency.
"""

from __future__ import annotations

from contextlib import contextmanager
import os
from pathlib import Path
import threading
import time
from typing import Iterator

if os.name == "nt":
    import msvcrt
else:
    import fcntl


_REGISTRY_LOCK = threading.Lock()
_THREAD_LOCKS: dict[str, threading.Lock] = {}


def _get_thread_lock(resolved_path: str) -> threading.Lock:
    with _REGISTRY_LOCK:
        lock = _THREAD_LOCKS.get(resolved_path)
        if lock is None:
            lock = threading.Lock()
            _THREAD_LOCKS[resolved_path] = lock
        return lock


def ensure_not_symlink(path: Path) -> None:
    """Reject symlinks on security-sensitive paths."""
    if path.is_symlink():
        raise ValueError(f"Symlink path is not permitted: {path.name}")


@contextmanager
def interprocess_file_lock(lock_path: Path, timeout_seconds: float = 30.0) -> Iterator[None]:
    """Serialize threads and processes on ``lock_path``."""
    ensure_not_symlink(lock_path)
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    ensure_not_symlink(lock_path.parent)
    resolved = str(lock_path.resolve())
    thread_lock = _get_thread_lock(resolved)

    with thread_lock:
        flags = os.O_CREAT | os.O_RDWR
        fd = os.open(str(lock_path), flags, 0o600)
        locked = False
        try:
            if os.name == "nt":
                if os.fstat(fd).st_size == 0:
                    os.lseek(fd, 0, os.SEEK_SET)
                    os.write(fd, b"\0")
                deadline = time.monotonic() + timeout_seconds
                while True:
                    os.lseek(fd, 0, os.SEEK_SET)
                    try:
                        msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
                        locked = True
                        break
                    except OSError:
                        if time.monotonic() >= deadline:
                            raise TimeoutError(
                                f"Timed out waiting for file lock: {lock_path.name}"
                            )
                        time.sleep(0.01)
            else:
                deadline = time.monotonic() + timeout_seconds
                while True:
                    try:
                        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        locked = True
                        break
                    except BlockingIOError:
                        if time.monotonic() >= deadline:
                            raise TimeoutError(
                                f"Timed out waiting for file lock: {lock_path.name}"
                            )
                        time.sleep(0.01)
            yield
        finally:
            try:
                if locked:
                    if os.name == "nt":
                        os.lseek(fd, 0, os.SEEK_SET)
                        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
                    else:
                        fcntl.flock(fd, fcntl.LOCK_UN)
            finally:
                os.close(fd)


def atomic_fsync_write(path: Path, content: str, encoding: str = "utf-8") -> None:
    """Write ``content`` to a sibling temp file, fsync, and replace ``path`` atomically."""
    ensure_not_symlink(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    ensure_not_symlink(path.parent)
    tmp_path = path.with_suffix(path.suffix + f".{os.getpid()}.{threading.get_ident()}.tmp")
    try:
        with tmp_path.open("w", encoding=encoding) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_path, path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def append_fsync_line(path: Path, line: str, encoding: str = "utf-8") -> None:
    """Append a single line to ``path`` and flush + fsync to disk."""
    ensure_not_symlink(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    ensure_not_symlink(path.parent)
    with path.open("a", encoding=encoding) as handle:
        handle.write(line)
        handle.flush()
        os.fsync(handle.fileno())

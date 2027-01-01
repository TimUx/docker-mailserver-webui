"""In-memory limit for failed logins. The WebUI runs as a single process."""
import math
import threading
import time

from fastapi import HTTPException, Request


class LoginLimiter:
    """Allow *attempts* logins per key within *window* seconds; a success resets the key."""

    def __init__(self, attempts: int = 5, window: float = 300):
        self.attempts = attempts
        self.window = window
        self._log: dict[tuple[str, str], list[float]] = {}
        self._lock = threading.Lock()

    def acquire(self, key: tuple[str, str]) -> None:
        """Count an attempt or raise 429.

        Counted before the password is checked, so that parallel requests
        cannot get more attempts than sequential ones.
        """
        now = time.monotonic()
        with self._lock:
            self._log = {k: v for k, v in self._log.items() if now - v[-1] < self.window}
            recent = [t for t in self._log.get(key, []) if now - t < self.window]
            if len(recent) >= self.attempts:
                wait = math.ceil(recent[0] + self.window - now)
                raise HTTPException(
                    status_code=429,
                    detail=f"Too many failed logins. Try again in {wait} seconds.",
                    headers={"Retry-After": str(wait)},
                )
            self._log[key] = [*recent, now]

    def reset(self, key: tuple[str, str] | None = None) -> None:
        with self._lock:
            if key is None:
                self._log.clear()
            else:
                self._log.pop(key, None)


def client_ip(request: Request) -> str:
    # Never read X-Real-IP or X-Forwarded-For here: without nginx in front, clients
    # can forge them. uvicorn already sets client to the address nginx reports, but
    # only for connections from a trusted proxy (FORWARDED_ALLOW_IPS, default 127.0.0.1).
    return request.client.host if request.client else ""


login_limiter = LoginLimiter()

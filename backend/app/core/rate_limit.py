"""Simple in-memory rate limiter for login attempts."""

import time
import threading
from dataclasses import dataclass, field
from fastapi import HTTPException, Request


@dataclass
class _Bucket:
    failures: int = 0
    locked_until: float = 0.0


class LoginRateLimiter:
    def __init__(self, max_attempts: int = 5, lockout_seconds: int = 300, cleanup_interval: int = 600):
        self._max = max_attempts
        self._lockout = lockout_seconds
        self._cleanup_interval = cleanup_interval
        self._buckets: dict[str, _Bucket] = {}
        self._lock = threading.Lock()
        self._last_cleanup = time.monotonic()

    def _cleanup(self) -> None:
        now = time.monotonic()
        if now - self._last_cleanup < self._cleanup_interval:
            return
        self._last_cleanup = now
        expired = [k for k, b in self._buckets.items() if b.locked_until < now and b.failures == 0]
        for k in expired:
            del self._buckets[k]

    def _client_ip(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
        return request.client.host if request.client else "unknown"

    def check(self, request: Request) -> None:
        ip = self._client_ip(request)
        now = time.monotonic()
        with self._lock:
            self._cleanup()
            bucket = self._buckets.get(ip)
            if bucket and bucket.locked_until > now:
                remaining = int(bucket.locked_until - now)
                raise HTTPException(
                    status_code=429,
                    detail=f"Too many failed attempts. Try again in {remaining}s.",
                )

    def record_failure(self, request: Request) -> None:
        ip = self._client_ip(request)
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets.setdefault(ip, _Bucket())
            bucket.failures += 1
            if bucket.failures >= self._max:
                bucket.locked_until = now + self._lockout

    def record_success(self, request: Request) -> None:
        ip = self._client_ip(request)
        with self._lock:
            self._buckets.pop(ip, None)


login_limiter = LoginRateLimiter()

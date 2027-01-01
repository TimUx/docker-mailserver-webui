import logging

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from jose import jwt
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app.core import rate_limit
from app.core.config import PUBLIC_SECRET_KEYS, Settings
from app.core.rate_limit import LoginLimiter, login_limiter
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.user import User
from app.services import security

EMAIL, PASSWORD = "admin@example.com", "correct-password"


@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)
    with session() as db:
        db.add(User(email=EMAIL, hashed_password=security.hash_password(PASSWORD)))
        db.commit()

    def override():
        with session() as db:
            yield db

    app.dependency_overrides[get_db] = override
    login_limiter.reset()
    # Like uvicorn behind nginx. Without "with": no lifespan, no real database.
    yield TestClient(ProxyHeadersMiddleware(app, trusted_hosts="127.0.0.1"), client=("127.0.0.1", 50000))
    app.dependency_overrides.clear()
    login_limiter.reset()


def login(client, password, *, email=EMAIL, ip="192.0.2.1", **headers):
    return client.post("/api/auth/login", json={"email": email, "password": password}, headers={"X-Forwarded-For": ip, **headers})


def test_locked_after_five_failures(client):
    assert [login(client, "wrong-password").status_code for _ in range(5)] == [401] * 5
    blocked = login(client, PASSWORD)
    assert blocked.status_code == 429
    assert 0 < int(blocked.headers["Retry-After"]) <= 300
    assert "set-cookie" not in blocked.headers


def test_forged_forwarded_for_does_not_help(client):
    for i in range(5):
        login(client, "wrong-password", ip=f"198.51.100.{i}, 192.0.2.1")  # nginx appends the real address
    assert login(client, PASSWORD, ip="198.51.100.99, 192.0.2.1").status_code == 429


def test_forged_headers_do_not_help_without_nginx(client):
    direct = TestClient(client.app, client=("192.0.2.9", 50000))
    for i in range(5):
        login(direct, "wrong-password", ip=f"198.51.100.{i}", **{"X-Real-IP": f"198.51.100.{i}"})
    assert login(direct, PASSWORD, ip="198.51.100.99", **{"X-Real-IP": "198.51.100.99"}).status_code == 429


def test_other_address_is_not_locked(client):
    for _ in range(5):
        login(client, "wrong-password")
    assert login(client, PASSWORD, ip="192.0.2.2").status_code == 200


def test_unknown_accounts_share_a_limit_and_do_not_lock_the_admin(client):
    codes = [login(client, "wrong-password", email=f"user{i}@example.com").status_code for i in range(6)]
    assert codes == [401] * 5 + [429]
    assert login(client, PASSWORD).status_code == 200


def test_success_resets_the_counter(client):
    for _ in range(3):
        for _ in range(4):
            assert login(client, "wrong-password").status_code == 401
        assert login(client, PASSWORD).status_code == 200


def test_limit_expires(monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(rate_limit.time, "monotonic", lambda: now[0])
    limiter, key = LoginLimiter(attempts=2, window=10), ("ip", "mail")
    limiter.acquire(key)
    limiter.acquire(key)
    with pytest.raises(HTTPException) as exc:
        limiter.acquire(key)
    assert exc.value.headers["Retry-After"] == "10"
    now[0] += 10
    limiter.acquire(key)
    now[0] += 10
    limiter.acquire(("other", "mail"))
    assert list(limiter._log) == [("other", "mail")]  # expired keys do not pile up


def test_me_is_usable_for_auth_request(client):
    """nginx asks /api/auth/me before it proxies /rspamd-ui/."""
    assert client.get("/api/auth/me").status_code == 401
    login(client, PASSWORD)
    assert client.get("/api/auth/me").status_code == 200


@pytest.mark.parametrize("key", ["", *PUBLIC_SECRET_KEYS])
def test_public_secret_key_does_not_sign_sessions(key, caplog):
    with caplog.at_level(logging.CRITICAL):
        signing_key = security._jwt_key(Settings(_env_file=None, secret_key=key))
    assert signing_key != key and len(signing_key) >= 32
    assert "SECRET_KEY" in caplog.text


def test_own_secret_key_signs_sessions(caplog):
    assert security._jwt_key(Settings(_env_file=None, secret_key="my-own-key")) == "my-own-key"
    assert not caplog.records


def test_token_forged_with_the_default_key_is_rejected(client):
    client.cookies.set("dms_session", jwt.encode({"sub": EMAIL}, "change-me-super-secret", algorithm="HS256"))
    assert client.get("/api/auth/me").status_code == 401

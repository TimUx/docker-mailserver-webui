import base64
import logging
import secrets
from datetime import datetime, timedelta, timezone

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes
from jose import jwt
from passlib.context import CryptContext

from app.core.config import get_settings

logger = logging.getLogger(__name__)
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")
settings = get_settings()


def _get_fernet() -> Fernet:
    if settings.encryption_key:
        raw = settings.encryption_key.encode()
        try:
            return Fernet(raw)
        except ValueError:
            pass
        derived = HKDF(
            algorithm=hashes.SHA256(), length=32,
            salt=b"dms-webui-fernet", info=b"encryption-key",
        ).derive(raw)
        return Fernet(base64.urlsafe_b64encode(derived))
    derived = HKDF(
        algorithm=hashes.SHA256(), length=32,
        salt=b"dms-webui-fernet", info=b"secret-key-fallback",
    ).derive(settings.secret_key.encode())
    return Fernet(base64.urlsafe_b64encode(derived))


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return pwd_context.verify(password, hashed_password)


def create_access_token(subject: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode({"sub": subject, "exp": exp}, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    return jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])


def create_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def encrypt_secret(secret: str) -> str:
    return _get_fernet().encrypt(secret.encode()).decode()


def decrypt_secret(secret_enc: str) -> str:
    return _get_fernet().decrypt(secret_enc.encode()).decode()

import base64
from io import BytesIO

import pyotp
import qrcode
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import csrf_protect, get_current_user
from app.core.config import get_settings
from app.core.rate_limit import login_limiter
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import AdminPasswordChange, AuthResponse, AuthUser, LoginRequest, TotpVerifyRequest
from app.services.security import create_access_token, create_csrf_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


def _auth_user(user: User) -> AuthUser:
    return AuthUser(id=user.id, email=user.email, is_admin=user.is_admin, totp_enabled=user.totp_enabled)


def _set_session(response: Response, user: User) -> str:
    token = create_access_token(user.email)
    csrf_token = create_csrf_token()
    response.set_cookie(settings.session_cookie_name, token, httponly=True, secure=settings.cookie_secure, samesite="strict")
    response.set_cookie(settings.csrf_cookie_name, csrf_token, httponly=False, secure=settings.cookie_secure, samesite="strict")
    return csrf_token


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    login_limiter.check(request)
    user = db.query(User).filter(User.email == payload.email, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        login_limiter.record_failure(request)
        raise HTTPException(status_code=401, detail="Invalid credentials")

    if user.totp_enabled and user.totp_secret:
        if not payload.totp_code:
            return {"totp_required": True}
        totp = pyotp.TOTP(user.totp_secret)
        if not totp.verify(payload.totp_code, valid_window=1):
            login_limiter.record_failure(request)
            raise HTTPException(status_code=401, detail="Invalid TOTP code")

    login_limiter.record_success(request)
    csrf_token = _set_session(response, user)
    return AuthResponse(user=_auth_user(user), csrf_token=csrf_token)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(settings.session_cookie_name)
    response.delete_cookie(settings.csrf_cookie_name)
    return {"message": "Logged out"}


@router.get("/me", response_model=AuthUser)
def me(user: User = Depends(get_current_user)):
    return _auth_user(user)


@router.get("/check")
def auth_check(_: User = Depends(get_current_user)):
    return Response(status_code=200)


@router.put("/password", dependencies=[Depends(csrf_protect)])
def change_admin_password(
    payload: AdminPasswordChange,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password changed successfully"}


@router.post("/totp/setup", dependencies=[Depends(csrf_protect)])
def totp_setup(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    secret = pyotp.random_base32()
    user.totp_secret = secret
    db.commit()
    totp = pyotp.TOTP(secret)
    uri = totp.provisioning_uri(name=user.email, issuer_name="DMS WebUI")
    img = qrcode.make(uri)
    buf = BytesIO()
    img.save(buf, format="PNG")
    qr_b64 = base64.b64encode(buf.getvalue()).decode()
    return {"secret": secret, "qr_code": f"data:image/png;base64,{qr_b64}", "uri": uri}


@router.post("/totp/verify", dependencies=[Depends(csrf_protect)])
def totp_verify(payload: TotpVerifyRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not user.totp_secret:
        raise HTTPException(status_code=400, detail="TOTP not set up")
    totp = pyotp.TOTP(user.totp_secret)
    if not totp.verify(payload.code, valid_window=1):
        raise HTTPException(status_code=400, detail="Invalid code")
    user.totp_enabled = True
    db.commit()
    return {"message": "2FA enabled"}


@router.post("/totp/disable", dependencies=[Depends(csrf_protect)])
def totp_disable(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    user.totp_secret = None
    user.totp_enabled = False
    db.commit()
    return {"message": "2FA disabled"}

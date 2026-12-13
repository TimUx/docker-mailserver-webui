from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    totp_code: Optional[str] = None


class AuthUser(BaseModel):
    id: int
    email: EmailStr
    is_admin: bool
    totp_enabled: bool = False


class AuthResponse(BaseModel):
    user: AuthUser
    csrf_token: str


class TotpRequiredResponse(BaseModel):
    totp_required: bool = True


class AdminPasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class TotpVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)

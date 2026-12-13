from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, field_validator

from app.api.deps import csrf_protect, get_current_user
from app.services import email_restrict

router = APIRouter(prefix="/email-restrict", tags=["email-restrict"])

_VALID_DIRECTIONS = {"send", "receive"}


class RestrictionPayload(BaseModel):
    email: EmailStr
    direction: str

    @field_validator("direction")
    @classmethod
    def validate_direction(cls, v: str) -> str:
        if v not in _VALID_DIRECTIONS:
            raise ValueError(f"direction must be one of: {', '.join(_VALID_DIRECTIONS)}")
        return v


@router.get("")
def list_restrictions(_=Depends(get_current_user)):
    return email_restrict.list_restrictions()


@router.post("", dependencies=[Depends(csrf_protect)])
def add(payload: RestrictionPayload, _=Depends(get_current_user)):
    result = email_restrict.add_restriction(payload.email, payload.direction)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result


@router.delete("", dependencies=[Depends(csrf_protect)])
def remove(payload: RestrictionPayload, _=Depends(get_current_user)):
    result = email_restrict.remove_restriction(payload.email, payload.direction)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result

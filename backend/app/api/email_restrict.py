from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.deps import csrf_protect, get_current_user
from app.services import email_restrict

router = APIRouter(prefix="/email-restrict", tags=["email-restrict"])


class RestrictionPayload(BaseModel):
    email: str
    direction: str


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

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.deps import csrf_protect, get_current_user
from app.services import relay

router = APIRouter(prefix="/relay", tags=["relay"])


class RelayCreate(BaseModel):
    domain: str
    host: str
    port: int = 25


class RelayAuth(BaseModel):
    domain: str
    username: str
    password: str


class RelayDomain(BaseModel):
    domain: str


@router.get("")
def list_relays(_=Depends(get_current_user)):
    return {"relays": relay.list_relays()}


@router.post("", dependencies=[Depends(csrf_protect)])
def add(payload: RelayCreate, _=Depends(get_current_user)):
    result = relay.add_relay(payload.domain, payload.host, payload.port)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result


@router.post("/auth", dependencies=[Depends(csrf_protect)])
def add_auth(payload: RelayAuth, _=Depends(get_current_user)):
    result = relay.add_relay_auth(payload.domain, payload.username, payload.password)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result


@router.delete("", dependencies=[Depends(csrf_protect)])
def delete(payload: RelayDomain, _=Depends(get_current_user)):
    result = relay.delete_relay(payload.domain)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result


@router.post("/exclude", dependencies=[Depends(csrf_protect)])
def exclude(payload: RelayDomain, _=Depends(get_current_user)):
    result = relay.exclude_domain(payload.domain)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result

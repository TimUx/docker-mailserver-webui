from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.deps import csrf_protect, get_current_user
from app.services.dovecot_master import list_master_users, add_master_user, update_master_user, delete_master_user

router = APIRouter(tags=["dovecot-master"])


class MasterUserPayload(BaseModel):
    username: str
    password: str


class MasterUserDelete(BaseModel):
    username: str


@router.get("/dovecot-master")
def get_master_users(_=Depends(get_current_user)):
    try:
        return {"users": list_master_users()}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))


@router.post("/dovecot-master", dependencies=[Depends(csrf_protect)])
def create_master_user(payload: MasterUserPayload, _=Depends(get_current_user)):
    try:
        add_master_user(payload.username, payload.password)
        return {"status": "ok"}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))


@router.put("/dovecot-master", dependencies=[Depends(csrf_protect)])
def change_master_password(payload: MasterUserPayload, _=Depends(get_current_user)):
    try:
        update_master_user(payload.username, payload.password)
        return {"status": "ok"}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))


@router.delete("/dovecot-master", dependencies=[Depends(csrf_protect)])
def remove_master_user(payload: MasterUserDelete, _=Depends(get_current_user)):
    try:
        delete_master_user(payload.username)
        return {"status": "ok"}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))

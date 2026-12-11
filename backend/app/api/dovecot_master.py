from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.deps import require_admin
from app.services.dovecot_master import list_master_users, add_master_user, update_master_user, delete_master_user

router = APIRouter(tags=["dovecot-master"], dependencies=[Depends(require_admin)])


class MasterUserPayload(BaseModel):
    username: str
    password: str


class MasterUserDelete(BaseModel):
    username: str


@router.get("/dovecot-master")
def get_master_users():
    try:
        return {"users": list_master_users()}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))


@router.post("/dovecot-master")
def create_master_user(payload: MasterUserPayload):
    try:
        add_master_user(payload.username, payload.password)
        return {"status": "ok"}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))


@router.put("/dovecot-master")
def change_master_password(payload: MasterUserPayload):
    try:
        update_master_user(payload.username, payload.password)
        return {"status": "ok"}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))


@router.delete("/dovecot-master")
def remove_master_user(payload: MasterUserDelete):
    try:
        delete_master_user(payload.username)
        return {"status": "ok"}
    except RuntimeError as exc:
        raise HTTPException(500, str(exc))

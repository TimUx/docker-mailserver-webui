from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.api.deps import csrf_protect, get_current_user
from app.services import fail2ban

router = APIRouter(prefix="/fail2ban", tags=["fail2ban"])


class IpPayload(BaseModel):
    ip: str


@router.get("/status")
def status(_=Depends(get_current_user)):
    return {"jails": fail2ban.get_all_jails()}


@router.get("/log")
def log(_=Depends(get_current_user)):
    return fail2ban.get_log()


@router.post("/{jail}/unban/{ip:path}", dependencies=[Depends(csrf_protect)])
def unban(jail: str, ip: str, _=Depends(get_current_user)):
    return fail2ban.unban_ip(jail, ip)


@router.post("/{jail}/ban", dependencies=[Depends(csrf_protect)])
def ban(jail: str, payload: IpPayload, _=Depends(get_current_user)):
    return fail2ban.ban_ip(jail, payload.ip)


@router.post("/{jail}/ignore", dependencies=[Depends(csrf_protect)])
def ignore(jail: str, payload: IpPayload, _=Depends(get_current_user)):
    return fail2ban.ignore_ip(jail, payload.ip)


@router.post("/{jail}/consider", dependencies=[Depends(csrf_protect)])
def consider(jail: str, payload: IpPayload, _=Depends(get_current_user)):
    return fail2ban.consider_ip(jail, payload.ip)


@router.post("/unban-all", dependencies=[Depends(csrf_protect)])
def unban_all(_=Depends(get_current_user)):
    return fail2ban.unban_all("")

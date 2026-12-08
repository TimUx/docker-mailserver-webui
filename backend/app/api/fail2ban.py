from fastapi import APIRouter, Depends

from app.api.deps import csrf_protect, get_current_user
from app.services import fail2ban

router = APIRouter(prefix="/fail2ban", tags=["fail2ban"])


@router.get("/status")
def status(_=Depends(get_current_user)):
    return {"jails": fail2ban.get_all_jails()}


@router.post("/{jail}/unban/{ip:path}", dependencies=[Depends(csrf_protect)])
def unban(jail: str, ip: str, _=Depends(get_current_user)):
    return fail2ban.unban_ip(jail, ip)


@router.post("/unban-all", dependencies=[Depends(csrf_protect)])
def unban_all(_=Depends(get_current_user)):
    return fail2ban.unban_all("")

from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.services.mail_stats import get_mail_stats

router = APIRouter(tags=["mail-stats"])


@router.get("/mail-stats")
def mail_stats(_=Depends(get_current_user)):
    return get_mail_stats()

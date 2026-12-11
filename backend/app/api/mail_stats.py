from fastapi import APIRouter, Depends

from app.api.deps import require_admin
from app.services.mail_stats import get_mail_stats

router = APIRouter(tags=["mail-stats"], dependencies=[Depends(require_admin)])


@router.get("/mail-stats")
def mail_stats():
    return get_mail_stats()

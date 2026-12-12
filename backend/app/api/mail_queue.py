from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import csrf_protect, get_current_user
from app.services import mail_queue

router = APIRouter(prefix="/queue", tags=["mail-queue"])


@router.get("/status")
def status(_=Depends(get_current_user)):
    return mail_queue.get_queue()


@router.post("/flush", dependencies=[Depends(csrf_protect)])
def flush(_=Depends(get_current_user)):
    return mail_queue.flush_queue()


@router.post("/{queue_id}/delete", dependencies=[Depends(csrf_protect)])
def delete(queue_id: str, _=Depends(get_current_user)):
    result = mail_queue.delete_message(queue_id)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result


@router.post("/delete-all", dependencies=[Depends(csrf_protect)])
def delete_all(_=Depends(get_current_user)):
    return mail_queue.delete_all()


@router.post("/{queue_id}/hold", dependencies=[Depends(csrf_protect)])
def hold(queue_id: str, _=Depends(get_current_user)):
    result = mail_queue.hold_message(queue_id)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result


@router.post("/{queue_id}/release", dependencies=[Depends(csrf_protect)])
def release(queue_id: str, _=Depends(get_current_user)):
    result = mail_queue.release_message(queue_id)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    return result

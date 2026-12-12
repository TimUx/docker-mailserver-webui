from fastapi import APIRouter, Depends, Query, Body

from app.api.deps import csrf_protect, get_current_user
from app.services import rspamd

router = APIRouter(prefix="/rspamd", tags=["rspamd"])


@router.get("/stat")
def stat(_=Depends(get_current_user)):
    try:
        return rspamd.get_stat()
    except Exception as exc:
        return {"error": str(exc)}


@router.get("/actions")
def actions(_=Depends(get_current_user)):
    try:
        return rspamd.get_actions()
    except Exception as exc:
        return {"error": str(exc)}


@router.get("/history")
def history(
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _=Depends(get_current_user),
):
    try:
        return rspamd.get_history(limit, offset)
    except Exception as exc:
        return {"error": str(exc), "rows": []}


@router.post("/learn/spam", dependencies=[Depends(csrf_protect)])
def learn_spam(message: bytes = Body(...), _=Depends(get_current_user)):
    try:
        return rspamd.learn_spam(message)
    except Exception as exc:
        return {"success": False, "error": str(exc)}


@router.post("/learn/ham", dependencies=[Depends(csrf_protect)])
def learn_ham(message: bytes = Body(...), _=Depends(get_current_user)):
    try:
        return rspamd.learn_ham(message)
    except Exception as exc:
        return {"success": False, "error": str(exc)}


@router.get("/errors")
def errors(_=Depends(get_current_user)):
    try:
        return rspamd.get_errors()
    except Exception as exc:
        return {"error": str(exc)}


@router.get("/maps")
def maps(_=Depends(get_current_user)):
    try:
        return rspamd.get_maps()
    except Exception as exc:
        return {"error": str(exc)}


@router.get("/maps/{map_id}")
def get_map(map_id: int, _=Depends(get_current_user)):
    try:
        content = rspamd.get_map_by_id(map_id)
        return {"id": map_id, "content": content}
    except Exception as exc:
        return {"error": str(exc)}


@router.put("/maps/{map_id}", dependencies=[Depends(csrf_protect)])
def save_map(map_id: int, content: str = Body(..., media_type="text/plain"), _=Depends(get_current_user)):
    try:
        return rspamd.save_map(map_id, content)
    except Exception as exc:
        return {"success": False, "error": str(exc)}

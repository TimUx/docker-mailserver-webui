"""Backup & restore API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from app.api.deps import csrf_protect, get_current_user
from app.services.backup import create_backup, restore_backup

router = APIRouter(prefix="/backup", tags=["backup"], dependencies=[Depends(get_current_user)])


@router.get("/download")
async def download_backup():
    try:
        buf, filename = create_backup()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    return StreamingResponse(
        buf,
        media_type="application/gzip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/restore", dependencies=[Depends(csrf_protect)])
async def upload_restore(file: UploadFile):
    if not file.filename or not file.filename.endswith((".tar.gz", ".tgz")):
        raise HTTPException(status_code=400, detail="Upload a .tar.gz file")
    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 50MB)")
    results = restore_backup(content)
    if "error" in results:
        raise HTTPException(status_code=400, detail=results["error"])
    return {"restored": results}

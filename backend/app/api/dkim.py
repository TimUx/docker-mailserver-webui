import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import csrf_protect, get_current_user

logger = logging.getLogger(__name__)
from app.db.session import get_db
from app.models.dkim_key import DkimKey
from app.schemas.dkim import DkimGenerate
from app.services.dkim import DkimError, DkimService, validate_names

router = APIRouter(prefix="/dkim", tags=["dkim"])
service = DkimService()


@router.get("")
def list_keys(db: Session = Depends(get_db), _=Depends(get_current_user)):
    try:
        discovered = service.scan_filesystem()
        fs_index = {(d["domain"], d["selector"]): d["dns_record"] for d in discovered}
        for key in db.query(DkimKey).all():
            real = fs_index.get((key.domain, key.selector))
            if real and real != key.dns_record:
                key.dns_record = real
                logger.info("Auto-synced DKIM record for %s (selector=%s)", key.domain, key.selector)
        for (domain, selector), dns_record in fs_index.items():
            if not db.query(DkimKey).filter(DkimKey.domain == domain, DkimKey.selector == selector).first():
                db.add(DkimKey(domain=domain, selector=selector, dns_record=dns_record))
        db.commit()
    except Exception as exc:
        logger.debug("DKIM auto-sync skipped: %s", exc)
    keys = db.query(DkimKey).order_by(DkimKey.domain, DkimKey.selector).all()
    try:
        active = service.read_signing_conf()
    except Exception:
        active = {}
    return {
        "keys": [
            {
                "domain": k.domain,
                "selector": k.selector,
                "dns_record": k.dns_record,
                "created_at": k.created_at.isoformat() if k.created_at else None,
            }
            for k in keys
        ],
        "active_selectors": active,
    }


@router.post("/scan", dependencies=[Depends(csrf_protect)])
def scan_keys(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Scan the filesystem for pre-existing DKIM keys and import any missing from the DB."""
    try:
        discovered = service.scan_filesystem()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    imported = 0
    updated = 0
    for item in discovered:
        exists = db.query(DkimKey).filter(
            DkimKey.domain == item["domain"], DkimKey.selector == item["selector"]
        ).first()
        if exists:
            if exists.dns_record != item["dns_record"]:
                exists.dns_record = item["dns_record"]
                updated += 1
        else:
            db.add(DkimKey(domain=item["domain"], selector=item["selector"], dns_record=item["dns_record"]))
            imported += 1
    if imported or updated:
        db.commit()
    keys = db.query(DkimKey).order_by(DkimKey.domain, DkimKey.selector).all()
    try:
        active = service.read_signing_conf()
    except Exception:
        active = {}
    return {
        "imported": imported,
        "updated": updated,
        "keys": [
            {
                "domain": k.domain,
                "selector": k.selector,
                "dns_record": k.dns_record,
                "created_at": k.created_at.isoformat() if k.created_at else None,
            }
            for k in keys
        ],
        "active_selectors": active,
    }


@router.get("/{domain}")
def get_key(domain: str, selector: str = "dkim", db: Session = Depends(get_db), _=Depends(get_current_user)):
    key = db.query(DkimKey).filter(DkimKey.domain == domain, DkimKey.selector == selector).first()
    if not key:
        raise HTTPException(status_code=404, detail="DKIM key not found for this domain")
    return {
        "domain": key.domain,
        "selector": key.selector,
        "dns_record": key.dns_record,
        "created_at": key.created_at.isoformat() if key.created_at else None,
    }


@router.delete("/{domain}", dependencies=[Depends(csrf_protect)])
def delete_key(domain: str, selector: str = "dkim", db: Session = Depends(get_db), _=Depends(get_current_user)):
    key = db.query(DkimKey).filter(DkimKey.domain == domain).first()
    if not key:
        raise HTTPException(status_code=404, detail="DKIM key not found for this domain")
    actual_selector = key.selector or selector
    try:
        service.delete(domain, actual_selector)
    except DkimError as exc:
        logger.warning("Could not remove DKIM key files for %s: %s", domain, exc)
    db.query(DkimKey).filter(DkimKey.domain == domain).delete()
    db.commit()
    return {"deleted": True}


@router.post("/generate", dependencies=[Depends(csrf_protect)])
def generate_key(payload: DkimGenerate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    try:
        domain, selector = validate_names(payload.domain, payload.selector)
        try:
            service.delete(domain, selector)
        except DkimError:
            pass
        dns_record = service.generate(domain, selector, payload.bits)
    except DkimError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.query(DkimKey).filter(DkimKey.domain == domain).delete()
    key = DkimKey(domain=domain, selector=selector, dns_record=dns_record)
    db.add(key)
    db.commit()
    db.refresh(key)

    return {
        "domain": key.domain,
        "selector": key.selector,
        "dns_record": key.dns_record,
        "created_at": key.created_at.isoformat() if key.created_at else None,
    }

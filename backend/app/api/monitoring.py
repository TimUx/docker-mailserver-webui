from pathlib import Path

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
import json
import urllib.error
import urllib.request

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.imapsync_job import ImapSyncJob
from app.services.dms_setup import DMSSetupService
from app.services.logs import get_logs
from app.services.stack_integrations import StackIntegrationService

router = APIRouter(tags=["monitoring"])
service = DMSSetupService()
stack = StackIntegrationService()
_settings = get_settings()


def _read_version() -> str:
    for candidate in [Path(__file__).resolve().parent.parent.parent.parent / "VERSION", Path("/app/VERSION")]:
        try:
            return candidate.read_text().strip()
        except FileNotFoundError:
            continue
    return "unknown"


APP_VERSION = _read_version()


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), _=Depends(get_current_user)):
    try:
        accounts = service.list_accounts()
    except Exception:
        accounts = []
    try:
        aliases = service.list_aliases()
    except Exception:
        aliases = []
    domains = sorted({a["email"].split('@')[1] for a in accounts})
    active_sync = db.query(ImapSyncJob).filter(ImapSyncJob.enabled.is_(True)).count()
    last_sync = db.query(ImapSyncJob).order_by(ImapSyncJob.last_run_at.desc()).first()
    try:
        integrations = stack.get_status()
    except Exception as exc:
        integrations = {
            name: {"container": name, "status": "unknown", "message": str(exc)}
            for name in ("rspamd", "redis", "clamav")
        }
    try:
        mailserver = stack.get_mailserver_status()
    except Exception as exc:
        mailserver = {"container": "mail-server", "status": "unknown", "message": str(exc)}
    running = sum(1 for v in integrations.values() if v.get("status") == "running")
    # Deliberately disabled services are neither degraded nor part of the total
    active = {k: v for k, v in integrations.items() if v.get("status") != "disabled"}
    degraded = [k for k, v in active.items() if v.get("status") != "running"]
    try:
        mailq_data = stack.get_mailq()
        mail_queue_count = mailq_data.get("count", 0)
    except Exception:
        mail_queue_count = 0
    return {
        "domains": len(domains),
        "accounts": len(accounts),
        "aliases": len(aliases),
        "active_sync_jobs": active_sync,
        "last_sync_status": last_sync.last_status if last_sync else "never",
        "system_health": "degraded" if degraded else "ok",
        "security_services_running": running,
        "security_services_total": len(active),
        "security_services_degraded": degraded,
        "security_services": integrations,
        "mailserver": mailserver,
        "mail_queue_count": mail_queue_count,
    }


@router.get("/observability")
def observability(_=Depends(get_current_user)):
    """Return detailed observability data for Rspamd and other services."""
    rspamd_stats = _fetch_rspamd_stats()
    services = stack.get_status()
    mailserver = stack.get_mailserver_status()
    return {
        "services": {**services, "mailserver": mailserver},
        "rspamd": rspamd_stats,
    }


def _fetch_rspamd_stats() -> dict:
    """Fetch detailed stats from Rspamd controller API."""
    try:
        base_url = _settings.rspamd_controller_url.removesuffix("/stat").rstrip("/")
    except (AttributeError, TypeError) as exc:
        return {"stat": {"error": str(exc)}, "actions": {}, "symbols": {}}
    endpoints = {
        "stat": f"{base_url}/stat",
        "actions": f"{base_url}/actions",
        "symbols": f"{base_url}/symbols",
    }
    result: dict = {}
    for key, url in endpoints.items():
        try:
            req = urllib.request.Request(url)
            if _settings.rspamd_controller_password:
                req.add_header("Password", _settings.rspamd_controller_password)
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode())
                if key == "actions" and isinstance(data, list):
                    data = {
                        item["action"]: item["value"]
                        for item in data
                        if isinstance(item, dict)
                        and isinstance(item.get("action"), str)
                        and isinstance(item.get("value"), (int, float))
                    }
                result[key] = data
        except Exception as exc:
            result[key] = {"error": str(exc)}
    return result


@router.get("/logs/{log_type}")
def logs(
    log_type: str,
    lines: int = Query(default=200, ge=10, le=1000),
    search: str | None = Query(default=None),
    _=Depends(get_current_user),
):
    return {"lines": get_logs(log_type, lines, search)}


@router.get("/mailq")
def mailq(_=Depends(get_current_user)):
    """Return the mail queue from the docker-mailserver container."""
    return stack.get_mailq()


@router.get("/supervisorctl")
def supervisorctl_status(_=Depends(get_current_user)):
    """Return supervisorctl status from the docker-mailserver container."""
    return stack.get_supervisorctl_status()


@router.get("/doveadm/who")
def doveadm_who(_=Depends(get_current_user)):
    """Return active IMAP/POP3 sessions via doveadm who."""
    return stack.get_doveadm_who()


@router.get("/version")
def version(_=Depends(get_current_user)):
    result: dict = {"current": APP_VERSION, "latest": None, "update_available": False, "release_url": None}
    try:
        req = urllib.request.Request(
            "https://api.github.com/repos/SurMod/docker-mailserver-webui/releases/latest",
            headers={"Accept": "application/vnd.github.v3+json", "User-Agent": "dms-webui"},
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            latest = data.get("tag_name", "").lstrip("v")
            result["latest"] = latest
            result["release_url"] = data.get("html_url")
            if latest and APP_VERSION != "unknown" and latest != APP_VERSION:
                try:
                    from packaging.version import Version
                    result["update_available"] = Version(latest) > Version(APP_VERSION)
                except Exception:
                    lp = [int(x) for x in latest.split(".")]
                    cp = [int(x) for x in APP_VERSION.split(".")]
                    result["update_available"] = lp > cp
    except Exception:
        pass
    return result

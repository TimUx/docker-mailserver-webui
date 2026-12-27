"""Relay host management via DMS setup commands and config files."""
from __future__ import annotations

import re

from app.core.config import get_settings
from app.services.docker_cli import docker_exec

settings = get_settings()

_RELAYMAP = f"{settings.dms_config_mount_path}/postfix-relaymap.cf"
_SASL_PASSWD = f"{settings.dms_config_mount_path}/postfix-sasl-password.cf"


def _exec_setup(args: list[str]) -> tuple[bool, str]:
    result = docker_exec(settings.dms_container_name, ["setup", *args])
    return result.ok, result.stdout.strip()


def _read_file(path: str) -> str:
    result = docker_exec(settings.dms_container_name, ["cat", path])
    if not result.ok:
        return ""
    return result.stdout.strip()


def _delete_line(path: str, domain: str) -> bool:
    key = f"@{domain}"
    result = docker_exec(
        settings.dms_container_name,
        ["sed", "-i", f"/^{re.escape(key)}\\s/d", path],
    )
    return result.ok


def list_relays() -> list[dict]:
    relaymap_raw = _read_file(_RELAYMAP)
    sasl_raw = _read_file(_SASL_PASSWD)

    auth_map: dict[str, dict] = {}
    for line in sasl_raw.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(None, 1)
        if len(parts) == 2:
            domain = parts[0].lstrip("@")
            creds = parts[1]
            user, _, password = creds.partition(":")
            auth_map[domain] = {"username": user, "has_password": bool(password)}

    relays: list[dict] = []
    for line in relaymap_raw.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(None, 1)
        if len(parts) == 2:
            domain = parts[0].lstrip("@")
            host_port = parts[1].strip("[]")
            match = re.match(r"\[?([^\]]+)\]?:(\d+)", parts[1])
            if match:
                host, port = match.group(1), int(match.group(2))
            else:
                host, port = host_port, 25
            auth = auth_map.get(domain, {})
            relays.append({
                "domain": domain,
                "host": host,
                "port": port,
                "username": auth.get("username", ""),
                "has_password": auth.get("has_password", False),
            })

    return relays


def add_relay(domain: str, host: str, port: int = 25) -> dict:
    ok, out = _exec_setup(["relay", "add-domain", domain, host, str(port)])
    return {"ok": ok, "message": out or "Relay added"}


def add_relay_auth(domain: str, username: str, password: str) -> dict:
    ok, out = _exec_setup(["relay", "add-auth", domain, username, password])
    return {"ok": ok, "message": out or "Relay auth added"}


def delete_relay(domain: str) -> dict:
    # Since v18.1 DMS removes both entries itself, without racing its own change detection.
    ok, out = _exec_setup(["relay", "del", domain])
    if ok:
        return {"ok": True, "message": out or "Relay removed"}
    r1 = _delete_line(_RELAYMAP, domain)
    r2 = _delete_line(_SASL_PASSWD, domain)
    return {"ok": r1 or r2, "message": "Relay removed"}


def exclude_domain(domain: str) -> dict:
    ok, out = _exec_setup(["relay", "exclude-domain", domain])
    return {"ok": ok, "message": out or "Domain excluded from relay"}

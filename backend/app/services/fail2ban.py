"""Fail2ban management via fail2ban-client inside the DMS container."""
from __future__ import annotations

import re

from app.core.config import get_settings
from app.services.docker_cli import docker_exec

settings = get_settings()


def _exec(args: list[str]) -> tuple[bool, str]:
    result = docker_exec(settings.dms_container_name, ["fail2ban-client", *args])
    return result.ok, result.stdout.strip()


def get_status() -> dict:
    ok, out = _exec(["status"])
    if not ok:
        return {"ok": False, "jails": [], "raw": out}
    jails: list[str] = []
    for line in out.splitlines():
        if "Jail list" in line:
            jails = [j.strip() for j in line.split(":", 1)[1].split(",") if j.strip()]
    return {"ok": True, "jails": jails}


def get_jail_status(jail: str) -> dict:
    ok, out = _exec(["status", jail])
    if not ok:
        return {"ok": False, "jail": jail, "raw": out}
    result: dict = {"ok": True, "jail": jail, "currently_failed": 0, "total_failed": 0, "currently_banned": 0, "total_banned": 0, "banned_ips": []}
    for line in out.splitlines():
        line = line.strip().lstrip("|`- ")
        if line.startswith("Currently failed:"):
            result["currently_failed"] = int(line.split(":", 1)[1].strip())
        elif line.startswith("Total failed:"):
            result["total_failed"] = int(line.split(":", 1)[1].strip())
        elif line.startswith("Currently banned:"):
            result["currently_banned"] = int(line.split(":", 1)[1].strip())
        elif line.startswith("Total banned:"):
            result["total_banned"] = int(line.split(":", 1)[1].strip())
        elif line.startswith("Banned IP list:"):
            ips_str = line.split(":", 1)[1].strip()
            if ips_str:
                result["banned_ips"] = ips_str.split()
    return result


def get_jail_config(jail: str) -> dict:
    config: dict = {}
    for key in ("bantime", "maxretry", "findtime"):
        ok, out = _exec(["get", jail, key])
        if ok:
            try:
                config[key] = int(out)
            except ValueError:
                config[key] = out
    ok, out = _exec(["get", jail, "ignoreip"])
    if ok:
        ips = re.findall(r"[|`]-\s+(\S+)", out)
        config["ignoreip"] = ips
    return config


def get_all_jails() -> list[dict]:
    status = get_status()
    if not status["ok"]:
        return []
    jails = []
    for jail_name in status["jails"]:
        jail_status = get_jail_status(jail_name)
        jail_config = get_jail_config(jail_name)
        jails.append({**jail_status, **jail_config})
    return jails


def unban_ip(jail: str, ip: str) -> dict:
    ok, out = _exec(["set", jail, "unbanip", ip])
    return {"ok": ok, "message": out or "unbanned"}


def unban_all(jail: str) -> dict:
    ok, out = _exec(["unban", "--all"])
    return {"ok": ok, "message": out or "all IPs unbanned"}


def ban_ip(jail: str, ip: str) -> dict:
    ok, out = _exec(["set", jail, "banip", ip])
    return {"ok": ok, "message": out or "banned"}


def ignore_ip(jail: str, ip: str) -> dict:
    ok, out = _exec(["set", jail, "addignoreip", ip])
    return {"ok": ok, "message": out or "added to ignore list"}


def consider_ip(jail: str, ip: str) -> dict:
    ok, out = _exec(["set", jail, "delignoreip", ip])
    return {"ok": ok, "message": out or "removed from ignore list"}


def get_log() -> dict:
    result = docker_exec(settings.dms_container_name, ["setup", "fail2ban", "log"])
    return {"ok": result.ok, "log": result.stdout.strip()}

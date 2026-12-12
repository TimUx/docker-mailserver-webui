"""Email send/receive restriction management via DMS setup commands."""
from __future__ import annotations

import re

from app.core.config import get_settings
from app.services.docker_cli import docker_exec

settings = get_settings()


def _exec_setup(args: list[str]) -> tuple[bool, str]:
    result = docker_exec(settings.dms_container_name, ["setup", *args])
    return result.ok, result.stdout.strip()


def _parse_list(raw: str) -> list[str]:
    users: list[str] = []
    for line in raw.splitlines():
        line = line.strip()
        if "REJECT" in line:
            match = re.match(r"(\S+)\s+REJECT", line)
            if match:
                users.append(match.group(1))
    return users


def list_restrictions() -> dict:
    ok_send, out_send = _exec_setup(["email", "restrict", "list", "send"])
    ok_recv, out_recv = _exec_setup(["email", "restrict", "list", "receive"])
    return {
        "send_restricted": _parse_list(out_send) if ok_send else [],
        "receive_restricted": _parse_list(out_recv) if ok_recv else [],
    }


def add_restriction(email: str, direction: str) -> dict:
    if direction not in ("send", "receive"):
        return {"ok": False, "message": "Direction must be 'send' or 'receive'"}
    ok, out = _exec_setup(["email", "restrict", "add", direction, email])
    return {"ok": ok, "message": out or f"{email} restricted from {direction}"}


def remove_restriction(email: str, direction: str) -> dict:
    if direction not in ("send", "receive"):
        return {"ok": False, "message": "Direction must be 'send' or 'receive'"}
    ok, out = _exec_setup(["email", "restrict", "del", direction, email])
    return {"ok": ok, "message": out or f"{email} restriction removed"}

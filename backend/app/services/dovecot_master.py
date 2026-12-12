"""Manage Dovecot master users via DMS setup commands."""
from __future__ import annotations

import logging

from app.services.docker_cli import docker_exec
from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


def list_master_users() -> list[str]:
    result = docker_exec(settings.dms_container_name, ["setup", "dovecot-master", "list"])
    if not result.ok:
        if "does not exist" in result.output:
            return []
        raise RuntimeError(result.output)
    users = []
    for line in result.stdout.splitlines():
        line = line.strip()
        if line.startswith("* "):
            users.append(line[2:].strip())
        elif line:
            users.append(line)
    return users


def add_master_user(username: str, password: str) -> str:
    result = docker_exec(settings.dms_container_name, ["setup", "dovecot-master", "add", username, password])
    if not result.ok:
        raise RuntimeError(result.output)
    return "ok"


def update_master_user(username: str, password: str) -> str:
    result = docker_exec(settings.dms_container_name, ["setup", "dovecot-master", "update", username, password])
    if not result.ok:
        raise RuntimeError(result.output)
    return "ok"


def delete_master_user(username: str) -> str:
    result = docker_exec(settings.dms_container_name, ["setup", "dovecot-master", "del", username])
    if not result.ok:
        raise RuntimeError(result.output)
    return "ok"

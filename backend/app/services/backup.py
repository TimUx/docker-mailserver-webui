"""Backup & restore for docker-mailserver configuration."""
from __future__ import annotations

import logging
import tarfile
import tempfile
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from app.core.config import get_settings
from app.services.docker_cli import docker_exec

logger = logging.getLogger(__name__)
settings = get_settings()

BACKUP_PATHS = [
    "postfix-accounts.cf",
    "postfix-virtual.cf",
    "postfix-aliases.cf",
    "postfix-regexp.cf",
    "postfix-main.cf",
    "postfix-master.cf",
    "dovecot.cf",
    "fail2ban-jail.cf",
    "user-patches.sh",
    "rspamd",
    "opendkim",
]


def _read_file_from_container(rel_path: str) -> bytes | None:
    result = docker_exec(
        settings.dms_container_name,
        ["cat", f"{settings.dms_config_mount_path}/{rel_path}"],
        timeout=10,
    )
    if result.ok:
        return result.stdout.encode("utf-8", errors="replace")
    return None


def _list_dir_in_container(rel_path: str) -> list[str]:
    result = docker_exec(
        settings.dms_container_name,
        ["find", f"{settings.dms_config_mount_path}/{rel_path}", "-type", "f"],
        timeout=10,
    )
    if not result.ok:
        return []
    prefix = f"{settings.dms_config_mount_path}/{rel_path}/"
    files = []
    for line in result.stdout.strip().splitlines():
        line = line.strip()
        if line.startswith(prefix):
            files.append(f"{rel_path}/{line[len(prefix):]}")
        elif line == f"{settings.dms_config_mount_path}/{rel_path}":
            files.append(rel_path)
    return files


def create_backup() -> tuple[BytesIO, str]:
    buf = BytesIO()
    ts = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    filename = f"dms-config-backup-{ts}.tar.gz"

    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for path in BACKUP_PATHS:
            check = docker_exec(
                settings.dms_container_name,
                ["test", "-e", f"{settings.dms_config_mount_path}/{path}"],
                timeout=5,
            )
            if not check.ok:
                continue

            is_dir = docker_exec(
                settings.dms_container_name,
                ["test", "-d", f"{settings.dms_config_mount_path}/{path}"],
                timeout=5,
            )

            if is_dir.ok:
                files = _list_dir_in_container(path)
                for f in files:
                    data = _read_file_from_container(f)
                    if data is not None:
                        info = tarfile.TarInfo(name=f)
                        info.size = len(data)
                        tar.addfile(info, BytesIO(data))
            else:
                data = _read_file_from_container(path)
                if data is not None:
                    info = tarfile.TarInfo(name=path)
                    info.size = len(data)
                    tar.addfile(info, BytesIO(data))

    buf.seek(0)
    return buf, filename


def restore_backup(file_bytes: bytes) -> dict[str, str]:
    results: dict[str, str] = {}
    buf = BytesIO(file_bytes)

    try:
        with tarfile.open(fileobj=buf, mode="r:gz") as tar:
            members = tar.getmembers()
            if not members:
                return {"error": "Empty archive"}

            for member in members:
                if member.isdir():
                    continue
                if member.issym() or member.islnk():
                    results[member.name] = "skipped (symlink)"
                    continue
                if member.name.startswith("/") or ".." in member.name:
                    results[member.name] = "skipped (unsafe path)"
                    continue

                f = tar.extractfile(member)
                if f is None:
                    continue

                content = f.read()
                dest = f"{settings.dms_config_mount_path}/{member.name}"

                mkdir_result = docker_exec(
                    settings.dms_container_name,
                    ["mkdir", "-p", str(Path(dest).parent).replace("\\", "/")],
                    timeout=5,
                )

                write_result = docker_exec(
                    settings.dms_container_name,
                    ["tee", dest],
                    timeout=10,
                    stdin=content.decode("utf-8", errors="replace"),
                )

                if write_result.ok:
                    results[member.name] = "restored"
                else:
                    results[member.name] = f"failed: {write_result.output}"

    except tarfile.TarError as e:
        return {"error": f"Invalid archive: {e}"}

    return results

"""Mail queue management via postqueue/postsuper inside the DMS container."""
from __future__ import annotations

import re

from app.core.config import get_settings
from app.services.docker_cli import docker_exec

settings = get_settings()


def _exec(args: list[str], timeout: float = 15) -> tuple[bool, str]:
    result = docker_exec(settings.dms_container_name, args, timeout=timeout)
    return result.ok, result.stdout.strip()


def get_queue() -> dict:
    ok, out = _exec(["mailq"])
    if not ok:
        return {"ok": False, "count": 0, "entries": [], "raw": out}
    lines = out.strip().splitlines()
    if not lines or (len(lines) == 1 and "empty" in lines[0].lower()):
        return {"ok": True, "count": 0, "entries": [], "raw": ""}

    entries: list[dict] = []
    current: dict | None = None
    for line in lines:
        if line.startswith("--") or line.startswith("Mail"):
            continue
        if line and line[0] not in (" ", "\t"):
            m = re.match(
                r"^([0-9A-Fa-f]+[*!]?)\s+(\d+)\s+"
                r"(\w{3}\s+\w{3}\s+\d+\s+\d+:\d+:\d+)\s+(.+)$",
                line,
            )
            if m:
                qid = m.group(1).rstrip("*!")
                active = m.group(1).endswith("*")
                hold = m.group(1).endswith("!")
                current = {
                    "queue_id": qid,
                    "size": int(m.group(2)),
                    "date": m.group(3).strip(),
                    "sender": m.group(4).strip(),
                    "recipients": [],
                    "active": active,
                    "hold": hold,
                    "reason": "",
                }
                entries.append(current)
        elif current is not None and line.strip():
            stripped = line.strip()
            if stripped.startswith("(") and stripped.endswith(")"):
                current["reason"] = stripped[1:-1]
            else:
                current["recipients"].append(stripped)

    return {"ok": True, "count": len(entries), "entries": entries, "raw": ""}


def flush_queue() -> dict:
    ok, out = _exec(["postqueue", "-f"])
    return {"ok": ok, "message": out or "queue flushed"}


def delete_message(queue_id: str) -> dict:
    if not re.match(r"^[0-9A-Fa-f]+$", queue_id):
        return {"ok": False, "message": "invalid queue id"}
    ok, out = _exec(["postsuper", "-d", queue_id])
    return {"ok": ok, "message": out or "deleted"}


def delete_all() -> dict:
    ok, out = _exec(["postsuper", "-d", "ALL"])
    return {"ok": ok, "message": out or "all messages deleted"}


def hold_message(queue_id: str) -> dict:
    if not re.match(r"^[0-9A-Fa-f]+$", queue_id):
        return {"ok": False, "message": "invalid queue id"}
    ok, out = _exec(["postsuper", "-h", queue_id])
    return {"ok": ok, "message": out or "held"}


def release_message(queue_id: str) -> dict:
    if not re.match(r"^[0-9A-Fa-f]+$", queue_id):
        return {"ok": False, "message": "invalid queue id"}
    ok, out = _exec(["postsuper", "-H", queue_id])
    return {"ok": ok, "message": out or "released"}

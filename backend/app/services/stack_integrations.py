import json
import re
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass, replace

from app.core.config import get_settings
from app.services import dms, docker_cli
from app.services.docker_cli import (
    CommandResult,
    ContainerInfo,
    InspectResult,
    docker_exec,
    inspect_container,
)

settings = get_settings()

# supervisord program names inside the DMS container
_SUPERVISOR_PROGRAMS = {"rspamd": "rspamd", "redis": "rspamd-valkey", "clamav": "clamav"}
_CLAMD_SOCKET = "/var/run/clamav/clamd.ctl"
_CLAMD_CONNECT_TIMEOUT = 3
_CLAMD_TIMEOUT = 8


@dataclass(frozen=True)
class _ServiceContext:
    """Where a service runs. ``dms`` is only set if it runs inside the DMS container."""

    container: str
    inspected: InspectResult
    dms_inspected: InspectResult
    internal: bool
    dms: ContainerInfo | None

    @property
    def state(self) -> dict:
        return _container_state(self.container, self.inspected)

    @property
    def major(self) -> int | None:
        version = dms.version_of(self.dms)
        return version.major if version else None


def _container_state(container: str, inspected: InspectResult) -> dict:
    status = inspected.info.status if inspected.info else ""
    return {
        "container": container,
        "status": "running" if status == "running" else "down",
        "message": status or inspected.message,
    }


def _service_context(container: str) -> _ServiceContext:
    inspected = inspect_container(container)
    dms_inspected = inspect_container(settings.dms_container_name)
    dms_info = dms_inspected.info
    internal = dms.is_internal(container, inspected.info, dms_info)
    return _ServiceContext(
        container,
        inspected,
        dms_inspected,
        internal,
        (dms_info or inspected.info) if internal else None,
    )


class StackIntegrationService:
    @staticmethod
    def _run(cmd: list[str], timeout: int = 15) -> tuple[bool, str]:
        result = docker_cli.run(cmd, timeout=timeout)
        return result.ok, result.output or "ok"

    @staticmethod
    def _failed(ctx: _ServiceContext, message: str, enabled: Callable[[ContainerInfo], bool]) -> dict:
        """Result for a service that does not answer: "disabled" if DMS is configured without it."""
        if ctx.internal and ctx.dms is not None and not enabled(ctx.dms):
            return {**ctx.state, "status": "disabled", "message": "disabled in the docker-mailserver configuration"}
        lines = message.strip().splitlines()
        return {**ctx.state, "status": "degraded", "message": lines[0] if lines else "no answer"}

    # ── Redis / Valkey ───────────────────────────────────────────────────────

    def _redis_info(self) -> dict:
        ctx = _service_context(settings.redis_container_name)
        if ctx.state["status"] != "running":
            return ctx.state
        # Only DMS < 17 and dedicated Redis containers ship redis-cli. With an
        # unknown DMS version the fallback below finds whichever CLI exists.
        clis = ["redis-cli", "valkey-cli"]
        if ctx.internal and (ctx.major is None or ctx.major >= 17):
            clis.reverse()
        for cli in clis:
            result = docker_exec(ctx.container, [cli, "INFO", "server"])
            if not result.program_missing:
                break
        info = dict(re.findall(r"^(\w+):(\S+)", result.stdout, re.MULTILINE)) if result.ok else {}
        version = info.get("valkey_version") or info.get("redis_version")
        if not version:
            # redis-cli exits with 0 for protocol errors such as NOAUTH
            return self._failed(ctx, result.output, dms.valkey_enabled)
        is_valkey = "valkey_version" in info or info.get("server_name") == "valkey"
        product = "Valkey" if is_valkey else "Redis"
        return {**ctx.state, "message": f"{product} {version}", "version": version, "product": product}

    # ── ClamAV ───────────────────────────────────────────────────────────────

    @staticmethod
    def _clamd_command(container: str, command: str) -> CommandResult:
        result = docker_exec(
            container,
            ["nc", "-U", "-w", str(_CLAMD_CONNECT_TIMEOUT), _CLAMD_SOCKET],
            timeout=_CLAMD_TIMEOUT,
            stdin=f"z{command}\0",
        )
        return replace(result, stdout=result.stdout.replace("\0", "").strip())

    def _clamd_via_socket(self, container: str) -> tuple[bool, bool, str]:
        """Return (program missing, clamd answered, message)."""
        ping = self._clamd_command(container, "PING")
        if ping.program_missing:
            return True, False, ping.output
        if ping.stdout != "PONG":
            return False, False, ping.output or "clamd did not answer PING"
        version = self._clamd_command(container, "VERSION")
        return False, True, version.stdout if version.ok and version.stdout else "clamd: PONG"

    @staticmethod
    def _clamd_via_clamdscan(container: str) -> tuple[bool, bool, str]:
        # `clamdscan --version` succeeds without a daemon, so ping clamd first.
        ping = docker_exec(container, ["clamdscan", "--ping", "1"])
        if ping.program_missing:
            return True, False, ping.output
        if not ping.ok or "PONG" not in ping.stdout:
            return False, False, ping.output or "clamd did not answer PING"
        version = docker_exec(container, ["clamdscan", "--version"])
        return False, True, version.output if version.ok and version.output else "clamd: PONG"

    def _clamav_info(self) -> dict:
        ctx = _service_context(settings.clamav_container_name)
        if ctx.state["status"] != "running":
            return ctx.state
        if ctx.internal:
            probes = [self._clamd_via_socket, self._clamd_via_clamdscan]
            if ctx.major is not None and ctx.major < 17:
                probes.reverse()
            for probe in probes:
                missing, ok, message = probe(ctx.container)
                if not missing:
                    break
        else:
            # Dedicated container: unchanged, clamscan only if clamdscan is not installed.
            for program in ("clamdscan", "clamscan"):
                result = docker_exec(ctx.container, [program, "--version"])
                if not result.program_missing:
                    break
            ok, message = result.ok, result.output
        if not ok:
            return self._failed(ctx, message, dms.clamav_enabled)
        status = {**ctx.state, "message": message.splitlines()[0] if message else "clamav version fetched"}
        match = re.search(r"ClamAV\s+([\d.]+)", message, re.IGNORECASE)
        if match:
            status["version"] = match.group(1)
        return status

    # ── Rspamd / mailserver ──────────────────────────────────────────────────

    def _rspamd_info(self) -> dict:
        ctx = _service_context(settings.rspamd_container_name)
        state = ctx.state
        if state["status"] != "running":
            return state
        request = urllib.request.Request(settings.rspamd_controller_url)
        if settings.rspamd_controller_password:
            request.add_header("Password", settings.rspamd_controller_password)
        try:
            with urllib.request.urlopen(request, timeout=8) as response:
                data = json.loads(response.read().decode())
            scanned = data.get("scanned", "n/a") if isinstance(data, dict) else "n/a"
            result = {
                **state,
                "status": "running",
                "message": f"rspamd controller reachable, scanned={scanned}",
                "dashboard_url": "/rspamd-ui/",
            }
            if isinstance(data, dict) and data.get("version"):
                result["version"] = str(data["version"])
            return result
        except (urllib.error.URLError, json.JSONDecodeError, TimeoutError) as exc:
            result = self._failed(ctx, f"controller unavailable: {exc}", dms.rspamd_enabled)
            if result["status"] != "disabled":
                result["dashboard_url"] = "/rspamd-ui/"
            return result

    def _mailserver_info(self) -> dict:
        container = settings.dms_container_name
        inspected = inspect_container(container)
        state = _container_state(container, inspected)
        if state["status"] == "running":
            version = dms.version_of(inspected.info)
            state["version"] = version.raw if version else "unknown"
        return state

    def get_status(self) -> dict:
        return {
            "rspamd": self._rspamd_info(),
            "redis": self._redis_info(),
            "clamav": self._clamav_info(),
        }

    def get_mailserver_status(self) -> dict:
        return self._mailserver_info()

    def restart(self, service: str) -> dict:
        mapping = {
            "rspamd": settings.rspamd_container_name,
            "redis": settings.redis_container_name,
            "clamav": settings.clamav_container_name,
            "mailserver": settings.dms_container_name,
        }
        if service not in mapping:
            return {"ok": False, "message": "Unknown service"}
        container = mapping[service]
        if service in _SUPERVISOR_PROGRAMS:
            ctx = _service_context(container)
            if ctx.internal:
                return self._restart_program(service, ctx.major)
            # Without both IDs we cannot rule out that this is the DMS container
            # under another name, unless the DMS container does not exist at all.
            if ctx.inspected.info is None:
                message = f"Cannot inspect container {container}: {ctx.inspected.message}"
                return {"ok": False, "message": message, "service": service}
            if ctx.dms_inspected.info is None and not ctx.dms_inspected.not_found:
                message = f"Cannot inspect container {settings.dms_container_name}: {ctx.dms_inspected.message}"
                return {"ok": False, "message": message, "service": service}
        ok, out = self._run(["docker", "restart", container], timeout=60)
        return {"ok": ok, "message": out, "service": service}

    @staticmethod
    def _restart_program(service: str, major: int | None) -> dict:
        """Restart one supervisord program inside DMS. Never restarts the container itself."""
        program = _SUPERVISOR_PROGRAMS[service]
        if service == "redis" and major is not None and major < 17:
            program = "rspamd-redis"
        container = settings.dms_container_name

        def failed(message: str) -> dict:
            return {"ok": False, "message": message, "service": service}

        status = docker_exec(container, ["supervisorctl", "status", program])
        if status.returncode == 4 or "no such process" in status.stdout.lower():
            return failed(f"Unknown supervisor program in {container}: {program}")
        if status.returncode not in (0, 3):  # 3 = known program that is not running
            return failed(status.output)
        result = docker_exec(container, ["supervisorctl", "restart", program], timeout=90)
        errors = [
            line for line in result.stdout.splitlines()
            # restarting a stopped program reports "ERROR (not running)" for its stop half
            if "ERROR" in line and "(not running)" not in line
        ]
        if errors:
            return failed("; ".join(errors))
        return {"ok": result.ok, "message": result.output or "ok", "service": service}

    def get_supervisorctl_status(self) -> dict:
        """Return parsed output of ``supervisorctl status`` from the mail-server container."""
        ok, out = self._run(["docker", "exec", settings.dms_container_name, "supervisorctl", "status"])
        processes = []
        for line in out.splitlines():
            line = line.strip()
            if not line:
                continue
            parts = line.split()
            if len(parts) < 2:
                continue
            name = parts[0]
            status = parts[1]
            pid = None
            uptime = None
            # parse "pid 123, uptime 0:01:00"
            if "pid" in line:
                m = re.search(r"pid\s+(\d+)", line)
                if m:
                    pid = int(m.group(1))
                m2 = re.search(r"uptime\s+([\d:]+)", line)
                if m2:
                    uptime = m2.group(1)
            processes.append({"name": name, "status": status, "pid": pid, "uptime": uptime})
        return {"ok": ok, "processes": processes, "raw": out if not ok else ""}

    def get_mailq(self) -> dict:
        """Return mail queue information from the mail-server container."""
        ok, out = self._run(["docker", "exec", settings.dms_container_name, "mailq"])
        if not ok:
            return {"ok": False, "count": 0, "entries": [], "raw": out}
        lines = out.strip().splitlines()
        # "Mail queue is empty" means no queued mail
        if not lines or (len(lines) == 1 and "empty" in lines[0].lower()):
            return {"ok": True, "count": 0, "entries": [], "raw": out}
        # Count queue entries: lines starting with a queue-id (hex chars, no whitespace at start)
        entries = []
        count = 0
        for line in lines:
            # Queue ID line: starts with alphanumeric (not whitespace, not a separator)
            if line and line[0] not in (' ', '\t', '-', '\\') and not line.startswith("Mail"):
                m = re.match(r'^(\S+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+\S+)\s+(.+)$', line)
                if m:
                    count += 1
                    entries.append({
                        "queue_id": m.group(1),
                        "size": int(m.group(2)),
                        "date": m.group(3).strip(),
                        "sender": m.group(4).strip(),
                    })
        return {"ok": True, "count": count, "entries": entries, "raw": out}

    def get_doveadm_who(self) -> dict:
        """Return active IMAP/POP3 sessions from doveadm who."""
        ok, out = self._run(["docker", "exec", settings.dms_container_name, "doveadm", "who"])
        if not ok:
            return {"ok": False, "connections": [], "raw": out}
        connections = []
        lines = out.strip().splitlines()
        # Skip header line
        for line in lines[1:]:
            parts = line.split()
            if len(parts) >= 4:
                connections.append({
                    "username": parts[0],
                    "service": parts[1],
                    "pid": parts[2],
                    "ip": parts[3],
                    "secured": len(parts) > 4 and parts[4].lower() == "secured",
                })
        return {"ok": True, "connections": connections, "count": len(connections)}

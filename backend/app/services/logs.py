import logging
import subprocess
from pathlib import Path

from app.core.config import get_settings
from app.services.docker_cli import docker_exec

logger = logging.getLogger(__name__)
settings = get_settings()

_DMS_LOG_FILES: dict[str, str] = {
    "fail2ban": "/var/log/mail/fail2ban.log",
    "rspamd": "/var/log/mail/rspamd.log",
    "clamav": "/var/log/mail/clamav.log",
    "freshclam": "/var/log/mail/freshclam.log",
}


def tail_file(path: Path, lines: int = 200, search: str | None = None) -> list[str]:
    if not path.exists():
        return []
    content = path.read_text(errors="ignore").splitlines()
    if search:
        content = [line for line in content if search.lower() in line.lower()]
    return content[-lines:]


def _tail_container_file(path: str, lines: int = 200, search: str | None = None) -> list[str]:
    result = docker_exec(settings.dms_container_name, ["tail", "-n", str(lines), path], timeout=15)
    if not result.ok:
        return []
    content = result.stdout.splitlines()
    if search:
        content = [line for line in content if search.lower() in line.lower()]
    return content[-lines:]


def docker_logs(container: str, lines: int = 200, search: str | None = None) -> list[str]:
    try:
        result = subprocess.run(
            ["docker", "logs", "--tail", str(lines), container],
            capture_output=True,
            text=True,
            timeout=15,
        )
        combined = (result.stdout + result.stderr).splitlines()
        if search:
            combined = [line for line in combined if search.lower() in line.lower()]
        return combined[-lines:]
    except Exception as exc:
        logger.debug("docker_logs failed for container %r: %s", container, exc)
        return []


def get_logs(log_type: str, lines: int = 200, search: str | None = None) -> list[str]:
    if log_type == "mailserver":
        result = docker_logs(settings.dms_container_name, lines, search)
        if result:
            return result
        return tail_file(Path(settings.mail_log_path) / "mail.log", lines, search)
    if log_type in _DMS_LOG_FILES:
        return _tail_container_file(_DMS_LOG_FILES[log_type], lines, search)
    if log_type == "imapsync":
        log_dir = Path(settings.imapsync_log_path)
        if not log_dir.exists():
            return []
        log_files = sorted(log_dir.glob("job-*.log"), key=lambda p: p.stat().st_mtime)
        all_lines: list[str] = []
        for lf in log_files:
            header = f"=== {lf.name} ==="
            file_lines = tail_file(lf, lines, search)
            if file_lines:
                all_lines.append(header)
                all_lines.extend(file_lines)
        if search:
            all_lines = [line for line in all_lines if search.lower() in line.lower() or line.startswith("===")]
        return all_lines[-lines:]
    mapping = {
        "webui": Path(settings.webui_log_path) / "app.log",
    }
    if log_type not in mapping:
        return []
    return tail_file(mapping[log_type], lines, search)


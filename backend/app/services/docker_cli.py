"""Thin wrappers around the docker CLI. Commands are always argument lists, never shell strings."""
from __future__ import annotations

import json
import logging
import subprocess
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)

VERSION_LABEL = "org.opencontainers.image.version"

# The only environment variables ever read from a container. The complete env
# list contains secrets, so the filtering happens inside `docker inspect` itself
# and the other variables never reach this process.
_ENV_ALLOWLIST = (
    "DMS_RELEASE",
    "ENABLE_CLAMAV",
    "ENABLE_RSPAMD",
    "ENABLE_RSPAMD_REDIS",
    "ENABLE_RSPAMD_VALKEY",
)

_INSPECT_FORMAT = (
    "id {{json .Id}}\n"
    "status {{json .State.Status}}\n"
    "image {{json .Config.Image}}\n"
    '{{with .Config.Labels}}label {{json (index . "' + VERSION_LABEL + '")}}\n{{end}}'
    '{{range .Config.Env}}{{if eq (index (split . "=") 0) '
    + " ".join(f'"{name}"' for name in _ENV_ALLOWLIST)
    + "}}env {{json .}}\n{{end}}{{end}}"
)


@dataclass(frozen=True)
class CommandResult:
    returncode: int | None
    stdout: str = ""
    stderr: str = ""
    error: str = ""  # set when the command could not be run to completion

    @property
    def ok(self) -> bool:
        return self.returncode == 0

    @property
    def output(self) -> str:
        """stdout on success, otherwise the most useful error text."""
        if self.ok:
            return self.stdout.strip()
        return (self.error or self.stderr.strip() or self.stdout.strip() or "failed").strip()

    @property
    def program_missing(self) -> bool:
        """True if `docker exec` could not find the program (as opposed to the program failing)."""
        return self.returncode == 127 or (
            self.returncode == 126 and "executable file not found" in (self.stderr + self.stdout)
        )


@dataclass(frozen=True)
class ContainerInfo:
    id: str
    status: str
    image: str = ""
    version_label: str = ""
    env: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class InspectResult:
    info: ContainerInfo | None
    message: str = ""

    @property
    def not_found(self) -> bool:
        message = self.message.lower()
        return self.info is None and ("no such container" in message or "no such object" in message)


def run(cmd: list[str], timeout: float = 15, stdin: str | None = None) -> CommandResult:
    kwargs: dict = {"capture_output": True, "text": True, "errors": "replace", "timeout": timeout}
    if stdin is not None:
        kwargs["input"] = stdin
    try:
        result = subprocess.run(cmd, **kwargs)
    except subprocess.TimeoutExpired:
        return CommandResult(None, error=f"timed out after {timeout:g}s")
    except OSError as exc:
        return CommandResult(None, error=f"Failed to run {cmd[0]}: {exc}")
    return CommandResult(result.returncode, result.stdout or "", result.stderr or "")


def docker_exec(
    container: str, args: list[str], timeout: float = 15, stdin: str | None = None
) -> CommandResult:
    interactive = ["-i"] if stdin is not None else []
    return run(["docker", "exec", *interactive, container, *args], timeout=timeout, stdin=stdin)


def inspect_container(name: str, timeout: float = 15) -> InspectResult:
    """Inspect a container. Deliberately uncached so an upgraded container is seen immediately."""
    result = run(
        ["docker", "inspect", "--type", "container", "--format", _INSPECT_FORMAT, name],
        timeout=timeout,
    )
    if not result.ok:
        return InspectResult(None, result.output)
    values: dict[str, str] = {}
    env: dict[str, str] = {}
    for line in result.stdout.splitlines():
        kind, _, raw = line.partition(" ")
        try:
            value = json.loads(raw)
        except ValueError:
            continue
        if not isinstance(value, str):
            continue
        if kind == "env":
            key, _, env_value = value.partition("=")
            if key in _ENV_ALLOWLIST:
                env[key] = env_value
        else:
            values[kind] = value
    if not values.get("id"):
        return InspectResult(None, "unexpected docker inspect output")
    return InspectResult(
        ContainerInfo(
            id=values["id"],
            status=values.get("status", ""),
            image=values.get("image", ""),
            version_label=values.get("label", ""),
            env=env,
        )
    )

import json
import subprocess
from unittest.mock import patch

import pytest

from app.core.config import get_settings

MISSING = (127, "", 'OCI runtime exec failed: exec failed: exec: "x": executable file not found in $PATH')


class FakeDocker:
    """Stand-in for ``subprocess.run``: knows some containers and records every command."""

    def __init__(self):
        self.containers: dict[str, dict] = {}
        self.programs: dict[str, object] = {}  # "program arg …" prefix -> result or callable
        self.existing_files: set[str] = set()
        self.cp_error = None
        self.calls: list[list[str]] = []
        self.inputs: list[str | None] = []

    def add(self, name, cid=None, *, image="", env=None, label="", status="running"):
        self.containers[name] = {
            "id": cid or f"id-{name}", "image": image, "env": env or [], "label": label, "status": status,
        }

    def run(self, cmd, **kwargs):
        assert isinstance(cmd, list) and not kwargs.get("shell"), "only argument lists, never a shell"
        assert kwargs.get("timeout"), f"no timeout set: {cmd}"
        self.calls.append(cmd)
        self.inputs.append(kwargs.get("input"))
        result = self._dispatch(cmd, kwargs)
        if isinstance(result, BaseException):
            raise result
        return subprocess.CompletedProcess(cmd, *result)

    def _dispatch(self, cmd, kwargs):
        if cmd[1] == "inspect":
            container = self.containers.get(cmd[-1])
            if container is None:
                return (1, "", f"Error response from daemon: No such container: {cmd[-1]}")
            if isinstance(container, tuple):
                return container
            lines = [f"{k} {json.dumps(container[k])}" for k in ("id", "status", "image", "label")]
            lines += [f"env {json.dumps(item)}" for item in container["env"]]
            return (0, "\n".join(lines) + "\n", "")
        if cmd[1] == "cp":
            if self.cp_error:
                return (1, "", self.cp_error)
            if cmd[2].split(":", 1)[1] in self.existing_files:
                return (0, "", "")
            return (1, "", "Error response from daemon: Could not find the file /x in container y")
        if cmd[1] == "restart":
            return (0, cmd[-1], "")
        if cmd[1] == "exec":
            args = cmd[3:] if cmd[2] != "-i" else cmd[4:]
            line = " ".join(args)
            for prefix in sorted(self.programs, key=len, reverse=True):
                if line.startswith(prefix):
                    result = self.programs[prefix]
                    return result(args, kwargs.get("input")) if callable(result) else result
            return MISSING
        raise AssertionError(f"unexpected command: {cmd}")

    def executed(self) -> list[str]:
        """Programs run through `docker exec`, with arguments."""
        return [" ".join(c[4:] if c[2] == "-i" else c[3:]) for c in self.calls if c[1] == "exec"]

    def restarts(self) -> list[list[str]]:
        return [c for c in self.calls if c[1] == "restart"]


@pytest.fixture
def docker():
    fake = FakeDocker()
    with patch("subprocess.run", side_effect=fake.run):
        yield fake


@pytest.fixture
def cfg(monkeypatch):
    settings = get_settings()

    def configure(**values):
        for key, value in values.items():
            monkeypatch.setattr(settings, key, value)

    return configure


@pytest.fixture
def separate(docker, cfg):
    cfg(
        dms_container_name="mail-server", rspamd_container_name="mail-rspamd",
        redis_container_name="mail-redis", clamav_container_name="mail-clamav",
    )
    # ENABLE_CLAMAV=0 is normal here: the service runs in its own container
    docker.add("mail-server", env=["DMS_RELEASE=v16.0.1", "ENABLE_CLAMAV=0"])
    for name in ("mail-rspamd", "mail-redis", "mail-clamav"):
        docker.add(name)
    return docker


@pytest.fixture
def internal(docker, cfg):
    cfg(**{f"{s}_container_name": "mail-server" for s in ("dms", "rspamd", "redis", "clamav")})

    def setup(release="v17.0.0", **env):
        values = {"ENABLE_CLAMAV": "1", "ENABLE_RSPAMD": "1", **env}
        if release:
            values["DMS_RELEASE"] = release
        docker.add("mail-server", env=[f"{k}={v}" for k, v in values.items()])
        return docker

    return setup

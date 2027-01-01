"""Facts about the docker-mailserver container: its version and which services run inside it."""
from __future__ import annotations

import re
from dataclasses import dataclass

from app.core.config import get_settings
from app.services.docker_cli import ContainerInfo, inspect_container

settings = get_settings()

_VERSION_RE = re.compile(r"v?(\d{1,3})(?:\.(\d{1,5}))?(?:\.(\d{1,5}))?(?:[-+][0-9A-Za-z.+-]+)?")
_TRUTHY = {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class DmsVersion:
    major: int
    minor: int
    patch: int
    raw: str


def parse_version(value: str | None) -> DmsVersion | None:
    """Parse ``v17.0.0``, ``17``, ``17.1.0-rc1``, …; anything else (``latest``, ``edge``) is None."""
    raw = (value or "").strip()
    match = _VERSION_RE.fullmatch(raw)
    if not match:
        return None
    major, minor, patch = (int(part or 0) for part in match.groups())
    return DmsVersion(major, minor, patch, raw)


def image_tag(reference: str) -> str:
    """Tag of an image reference, or "" when it has none (e.g. a digest-only reference)."""
    name = reference.split("@", 1)[0].rsplit("/", 1)[-1]
    if name.startswith("sha256:"):
        return ""
    return name.partition(":")[2]


def version_of(info: ContainerInfo | None) -> DmsVersion | None:
    if info is None:
        return None
    for candidate in (info.env.get("DMS_RELEASE"), info.version_label, image_tag(info.image)):
        version = parse_version(candidate)
        if version:
            return version
    return None


def detect_version() -> DmsVersion | None:
    """Version of the running DMS container, or None if unknown. Never raises, never cached."""
    return version_of(inspect_container(settings.dms_container_name).info)


def is_internal(
    service_container: str,
    service: ContainerInfo | None,
    dms: ContainerInfo | None,
) -> bool:
    """Whether a service runs inside the DMS container: same container ID, else same name."""
    # Same name first: the two IDs may differ if the container is recreated between both inspects.
    if service_container.strip().lstrip("/") == settings.dms_container_name.strip().lstrip("/"):
        return True
    return service is not None and dms is not None and service.id == dms.id


def _enabled(value: str) -> bool:
    return value.strip().strip("\"'").lower() in _TRUTHY


def _rspamd_default(version: DmsVersion | None) -> str:
    """Rspamd, and Valkey along with it, is on by default since DMS v18."""
    return "1" if version is not None and version.major >= 18 else "0"


def clamav_enabled(info: ContainerInfo) -> bool:
    return _enabled(info.env.get("ENABLE_CLAMAV", "0"))


def rspamd_enabled(info: ContainerInfo) -> bool:
    return _enabled(info.env.get("ENABLE_RSPAMD", "").strip() or _rspamd_default(version_of(info)))


def valkey_enabled(info: ContainerInfo) -> bool:
    """DMS v17 uses ENABLE_RSPAMD_VALKEY, older releases ENABLE_RSPAMD_REDIS.

    When unset, DMS defaults it to the value of ENABLE_RSPAMD.
    """
    version = version_of(info)
    names = ["ENABLE_RSPAMD_VALKEY", "ENABLE_RSPAMD_REDIS"]
    if version is not None:
        names = names[:1] if version.major >= 17 else names[1:]
    for name in (*names, "ENABLE_RSPAMD"):
        if info.env.get(name, "").strip():
            return _enabled(info.env[name])
    return _enabled(_rspamd_default(version))

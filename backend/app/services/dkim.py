"""Service for generating DKIM keys via the container running rspamd."""
import base64
import logging
import re
import shlex
import subprocess
from dataclasses import dataclass
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519 as ed25519_types

from app.core.config import get_settings
from app.services import dms
from app.services.docker_cli import docker_exec, inspect_container

logger = logging.getLogger(__name__)
settings = get_settings()

# Matches quoted TXT record segments in rspamadm dkim_keygen output
_QUOTED_RE = re.compile(r'"([^"]*)"')

_LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
_DOMAIN_RE = re.compile(rf"{_LABEL}(?:\.{_LABEL})+")
_SELECTOR_RE = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9])?")

_OWNER = "_rspamd:_rspamd"
_MODE = "0640"


class DkimError(Exception):
    pass


def _extract_dns_record_from_file(key_path: Path) -> str | None:
    """Read a PEM private key and return the DKIM DNS TXT record value (``v=DKIM1; …``)."""
    try:
        private_key = serialization.load_pem_private_key(key_path.read_bytes(), password=None)
        public_der = private_key.public_key().public_bytes(
            encoding=serialization.Encoding.DER,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        p_value = base64.b64encode(public_der).decode()
        k_type = "ed25519" if isinstance(private_key, ed25519_types.Ed25519PrivateKey) else "rsa"
        return f"v=DKIM1; k={k_type}; p={p_value}"
    except Exception as exc:
        logger.warning("Could not extract public key from %s: %s", key_path, exc)
        return None


def validate_names(domain: str, selector: str) -> tuple[str, str]:
    """Return the normalised (domain, selector) or raise DkimError.

    Both become part of a file path, so only plain host names are accepted.
    """
    domain = domain.lower()
    if len(domain) > 253 or not _DOMAIN_RE.fullmatch(domain):
        raise DkimError("Invalid domain name")
    if not _SELECTOR_RE.fullmatch(selector):
        raise DkimError("Invalid DKIM selector: only letters, digits, '-' and '_' are allowed")
    return domain, selector


@dataclass(frozen=True)
class _Layout:
    container: str
    directory: str
    key_path: str
    internal_v17: bool


def _layout(domain: str, selector: str) -> _Layout:
    container = settings.rspamd_container_name
    service_info = inspect_container(container).info
    dms_info = inspect_container(settings.dms_container_name).info
    if dms.is_internal(container, service_info, dms_info):
        version = dms.version_of(dms_info or service_info)
        if version is not None and version.major >= 17:
            directory = f"{settings.dms_config_mount_path.rstrip('/')}/rspamd/dkim"
            return _Layout(
                settings.dms_container_name, directory, f"{directory}/{domain}-{selector}.private", True
            )
    directory = settings.rspamd_dkim_path
    return _Layout(container, directory, f"{directory}/{domain}.{selector}.key", False)


class DkimService:
    @staticmethod
    def _parse_dns_record(output: str) -> str:
        """Concatenate all quoted string segments from dkim_keygen output into
        a single DNS TXT record value (e.g. ``v=DKIM1; k=rsa; p=…``)."""
        parts = _QUOTED_RE.findall(output)
        if not parts:
            raise DkimError("Could not parse DNS record from rspamadm output")
        return "".join(parts)

    @staticmethod
    def _exec(layout: _Layout, args: list[str]) -> str:
        result = docker_exec(layout.container, args, timeout=30)
        if not result.ok:
            raise DkimError(f"{args[0]} failed: {result.output}")
        return result.stdout.strip() or result.stderr.strip()

    @staticmethod
    def _ensure_absent(layout: _Layout) -> None:
        """Raise if the key file exists or if that cannot be determined.

        Uses ``docker cp`` because rspamd images do not necessarily contain
        ``test`` or a shell. The file content is discarded, never read.
        """
        try:
            result = subprocess.run(
                ["docker", "cp", f"{layout.container}:{layout.key_path}", "-"],
                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                text=True, errors="replace", timeout=30,
            )
        except subprocess.TimeoutExpired as exc:
            raise DkimError("Timed out while checking for an existing DKIM key") from exc
        except OSError as exc:
            raise DkimError(f"Failed to run docker: {exc}") from exc
        if result.returncode == 0:
            raise DkimError(
                f"A DKIM key already exists at {layout.key_path} and will not be overwritten. "
                "Use a different selector."
            )
        error = result.stderr.strip()
        # Wording differs between docker versions; a bare "No such container" must not match.
        if not re.search(r"could not find the file|no such file|no such container:path", error, re.IGNORECASE):
            raise DkimError(f"Could not check for an existing DKIM key: {error or 'docker cp failed'}")

    @staticmethod
    def _keygen_args(domain: str, selector: str, key_path: str, bits: int) -> list[str]:
        return ["rspamadm", "dkim_keygen", "-d", domain, "-s", selector, "-k", key_path, "-b", str(int(bits))]

    def generate(self, domain: str, selector: str = "dkim", bits: int = 2048) -> str:
        """Generate a DKIM key pair and return the DNS TXT record value.

        The private key is written inside the rspamd container to
        ``{rspamd_dkim_path}/{domain}.{selector}.key``, or, if rspamd runs inside
        DMS >= 17, to ``/tmp/docker-mailserver/rspamd/dkim/{domain}-{selector}.private``.
        An existing key is never overwritten.
        """
        domain, selector = validate_names(domain, selector)
        layout = _layout(domain, selector)
        self._ensure_absent(layout)
        if layout.internal_v17:
            record = self._generate_internal(layout, domain, selector, bits)
            self._update_signing_conf(domain, selector, layout.key_path)
            self._restart_rspamd(layout.container)
            return record
        output = self._exec(layout, self._keygen_args(domain, selector, layout.key_path, bits))
        return self._parse_dns_record(output)

    def _generate_internal(self, layout: _Layout, domain: str, selector: str, bits: int) -> str:
        self._exec(layout, ["mkdir", "-p", layout.directory])
        # Create the key in a private (0700) directory and publish it with `ln`,
        # which fails atomically if the target has appeared in the meantime.
        prefix = f"{layout.directory}/.webui-dkim."
        tmp_dir = self._exec(layout, ["mktemp", "-d", f"{prefix}XXXXXXXX"])
        if not re.fullmatch(re.escape(prefix) + r"[A-Za-z0-9]{8}", tmp_dir):
            raise DkimError("Unexpected mktemp output")
        tmp_key = f"{tmp_dir}/key"
        try:
            output = self._exec(layout, self._keygen_args(domain, selector, tmp_key, bits))
            record = self._parse_dns_record(output)
            self._exec(layout, ["chown", _OWNER, tmp_key])
            self._exec(layout, ["chmod", _MODE, tmp_key])
            self._exec(layout, ["ln", "-T", tmp_key, layout.key_path])
        finally:
            cleanup = docker_exec(layout.container, ["rm", "-rf", "--", tmp_dir], timeout=30)
            if not cleanup.ok:
                logger.warning("Could not remove temporary directory %s in %s", tmp_dir, layout.container)
        return record

    @staticmethod
    def _restart_rspamd(container: str) -> None:
        """Restart rspamd inside the DMS container so it picks up the new key."""
        result = docker_exec(container, ["supervisorctl", "restart", "rspamd"], timeout=30)
        if result.ok:
            logger.info("Restarted rspamd in %s", container)
        else:
            logger.warning("Failed to restart rspamd in %s: %s", container, result.output)

    def delete(self, domain: str, selector: str = "dkim") -> None:
        """Delete the DKIM key files from the container and remove from signing conf."""
        domain, selector = validate_names(domain, selector)
        layout = _layout(domain, selector)
        docker_exec(layout.container, ["rm", "-f", "--", layout.key_path], timeout=10)
        logger.info("Removed DKIM key file %s from %s", layout.key_path, layout.container)
        if layout.internal_v17:
            self._remove_from_signing_conf(domain)
            self._restart_rspamd(layout.container)

    @staticmethod
    def _remove_from_signing_conf(domain: str) -> None:
        conf_path = Path(settings.dms_config_mount_path) / "rspamd" / "override.d" / "dkim_signing.conf"
        if not conf_path.is_file():
            return
        content = conf_path.read_text()
        cleaned = re.sub(
            rf'\s*{re.escape(domain)}\s*\{{[^}}]*\}}',
            '', content,
        )
        conf_path.write_text(cleaned)
        logger.info("Removed %s from dkim_signing.conf", domain)

    @staticmethod
    def _update_signing_conf(domain: str, selector: str, key_path: str) -> None:
        """Update rspamd dkim_signing.conf to use the newly generated key."""
        conf_path = Path(settings.dms_config_mount_path) / "rspamd" / "override.d" / "dkim_signing.conf"

        domains: dict[str, tuple[str, str]] = {}
        preamble = (
            "enabled = true;\n"
            "sign_authenticated = true;\n"
            "sign_local = false;\n"
            "try_fallback = false;\n"
            'use_domain = "header";\n'
            "use_redis = false;\n"
            "use_esld = true;\n"
            "allow_username_mismatch = true;\n"
            "check_pubkey = true;\n"
        )

        if conf_path.is_file():
            content = conf_path.read_text()
            for m in re.finditer(
                r'(\S+)\s*\{\s*path\s*=\s*"([^"]+)";\s*selector\s*=\s*"([^"]+)";\s*\}',
                content,
            ):
                domains[m.group(1)] = (m.group(2), m.group(3))
            pre = re.match(r"(.*?)(?=domain\s*\{)", content, re.DOTALL)
            if pre and pre.group(1).strip():
                preamble = pre.group(1)
        else:
            conf_path.parent.mkdir(parents=True, exist_ok=True)

        domains[domain] = (key_path, selector)

        entries = []
        for d, (p, s) in sorted(domains.items()):
            entries.append(f'    {d} {{\n        path = "{p}";\n        selector = "{s}";\n    }}')

        conf_path.write_text(
            preamble.rstrip() + "\n\ndomain {\n" + "\n".join(entries) + "\n}\n"
        )
        logger.info("Updated dkim_signing.conf for %s (selector=%s)", domain, selector)

    @staticmethod
    def _parse_dkim_filename(name: str) -> tuple[str, str, Path | None] | None:
        """Extract ``(domain, selector, None)`` from a DKIM key filename.

        Recognised patterns:

        * ``rsa-{bits}-{selector}-{domain}.private.txt`` — DMS setup tool
        * ``{domain}-{selector}.private`` — webui / DMS v17
        * ``{domain}.{selector}.key`` — standalone rspamd
        """
        m = re.match(r"rsa-\d+-(.+)\.private\.txt$", name)
        if m:
            parts = m.group(1).split("-", 1)
            if len(parts) == 2 and "." in parts[1]:
                return parts[1], parts[0], None
            return None

        if name.endswith(".private"):
            stem = name.removesuffix(".private")
            parts = stem.rsplit("-", 1)
            if len(parts) == 2 and "." in parts[0]:
                return parts[0], parts[1], None

        if name.endswith(".key"):
            stem = name.removesuffix(".key")
            parts = stem.rsplit(".", 1)
            if len(parts) == 2:
                return parts[0], parts[1], None

        return None

    def scan_filesystem(self) -> list[dict[str, str]]:
        """Scan the mounted config volume for pre-existing DKIM private keys.

        Returns a list of dicts with ``domain``, ``selector``, and ``dns_record``.
        """
        discovered: list[dict[str, str]] = []
        seen: set[tuple[str, str]] = set()
        config_root = Path(settings.dms_config_mount_path)

        scan_dirs = [
            config_root / "rspamd" / "dkim",
            Path(settings.rspamd_dkim_path),
        ]

        for dkim_dir in scan_dirs:
            if not dkim_dir.is_dir():
                continue
            for key_file in dkim_dir.iterdir():
                if not key_file.is_file():
                    continue
                parsed = self._parse_dkim_filename(key_file.name)
                if not parsed:
                    continue
                domain, selector, _ = parsed
                domain = domain.lower()
                if (domain, selector) in seen:
                    continue
                seen.add((domain, selector))
                # Prefer the sidecar .public.dns.txt written by DMS setup tool
                dns_txt_path = key_file.with_name(
                    key_file.name.replace(".private.txt", ".public.dns.txt")
                        .replace(".private", ".public.dns.txt")
                        .replace(".key", ".dns.txt")
                )
                dns_record = None
                if dns_txt_path.is_file() and dns_txt_path != key_file:
                    try:
                        dns_record = dns_txt_path.read_text().strip()
                    except OSError:
                        pass
                if not dns_record:
                    dns_record = _extract_dns_record_from_file(key_file)
                if dns_record:
                    discovered.append({"domain": domain, "selector": selector, "dns_record": dns_record})

        # OpenDKIM legacy: opendkim/keys/{domain}/{selector}.private
        # Skip domains that already have an rspamd key (rspamd takes precedence).
        rspamd_domains = {d["domain"] for d in discovered}
        opendkim_dir = config_root / "opendkim" / "keys"
        if opendkim_dir.is_dir():
            for domain_dir in opendkim_dir.iterdir():
                if not domain_dir.is_dir():
                    continue
                domain = domain_dir.name.lower()
                if domain in rspamd_domains:
                    continue
                for key_file in domain_dir.iterdir():
                    if not key_file.is_file() or not key_file.name.endswith(".private"):
                        continue
                    selector = key_file.name.removesuffix(".private")
                    if (domain, selector) in seen:
                        continue
                    seen.add((domain, selector))
                    dns_record = _extract_dns_record_from_file(key_file)
                    if dns_record:
                        discovered.append({"domain": domain, "selector": selector, "dns_record": dns_record})

        return discovered

    @staticmethod
    def read_signing_conf() -> dict[str, dict[str, str]]:
        """Read dkim_signing.conf and return active selectors per domain."""
        conf_path = Path(settings.dms_config_mount_path) / "rspamd" / "override.d" / "dkim_signing.conf"
        result: dict[str, dict[str, str]] = {}
        if not conf_path.is_file():
            return result
        content = conf_path.read_text()
        for m in re.finditer(
            r'(\S+)\s*\{\s*path\s*=\s*"([^"]+)";\s*selector\s*=\s*"([^"]+)";\s*\}',
            content,
        ):
            result[m.group(1)] = {"selector": m.group(3), "path": m.group(2)}
        return result

    def keygen_command(self, domain: str, selector: str, bits: int = 2048) -> str:
        """Shell command a user can run by hand, matching the current layout."""
        domain, selector = validate_names(domain, selector)
        layout = _layout(domain, selector)
        commands = [self._keygen_args(domain, selector, layout.key_path, bits)]
        if layout.internal_v17:
            commands = [
                ["test", "!", "-e", layout.key_path],
                ["mkdir", "-p", layout.directory],
                *commands,
                ["chown", _OWNER, layout.key_path],
                ["chmod", _MODE, layout.key_path],
            ]
        return " && ".join(shlex.join(["docker", "exec", layout.container, *args]) for args in commands)

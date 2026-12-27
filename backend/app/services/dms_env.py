"""Service for reading and writing the docker-mailserver mailserver.env file."""
import os
import re

from app.services.dms import DmsVersion

# Regex that matches a valid KEY=value line (ignores comments and blanks)
_LINE_RE = re.compile(r'^([A-Za-z_][A-Za-z0-9_]*)=(.*)$')

# Canonical list of known DMS settings shown in the UI.
# "type" is "bool" (stored as "0"/"1") or "text" (free-form string).
# "options" is an optional list of allowed values rendered as a <select>.
DMS_ENV_SETTINGS: list[dict] = [
    # ── Identity ─────────────────────────────────────────────────────────────
    {"key": "OVERRIDE_HOSTNAME",   "type": "text",   "default": "",            "group": "Identity",  "label": "Override Hostname"},
    {"key": "POSTMASTER_ADDRESS",  "type": "text",   "default": "",            "group": "Identity",  "label": "Postmaster Address"},
    # ── Security ─────────────────────────────────────────────────────────────
    {"key": "SSL_TYPE",            "type": "select", "default": "",            "group": "Security",  "label": "SSL Type",
     "options": ["", "letsencrypt", "manual", "self-signed", "custom", "off"]},
    {"key": "ENABLE_FAIL2BAN",     "type": "bool",   "default": "0",           "group": "Security",  "label": "Enable Fail2Ban"},
    {"key": "SPOOF_PROTECTION",    "type": "bool",   "default": "0",           "group": "Security",  "label": "Spoof Protection"},
    # ── Services ─────────────────────────────────────────────────────────────
    {"key": "ENABLE_RSPAMD",       "type": "bool",   "default": "0",           "group": "Services",  "label": "Enable Rspamd"},
    {"key": "ENABLE_CLAMAV",       "type": "bool",   "default": "0",           "group": "Services",  "label": "Enable ClamAV"},
    {"key": "ENABLE_AMAVIS",       "type": "bool",   "default": "0",           "group": "Services",  "label": "Enable Amavis"},
    {"key": "ENABLE_QUOTAS",       "type": "bool",   "default": "1",           "group": "Services",  "label": "Enable Quotas"},
    {"key": "ENABLE_IMAP",         "type": "bool",   "default": "1",           "group": "Services",  "label": "Enable IMAP"},
    {"key": "ENABLE_POP3",         "type": "bool",   "default": "0",           "group": "Services",  "label": "Enable POP3"},
    # ── Network ──────────────────────────────────────────────────────────────
    {"key": "ENABLE_POSTSCREEN",   "type": "bool",   "default": "0",           "group": "Network",   "label": "Enable Postscreen"},
    {"key": "ENABLE_IPV6",         "type": "bool",   "default": "0",           "group": "Network",   "label": "Enable IPv6"},
    # ── Relay ────────────────────────────────────────────────────────────────
    {"key": "DEFAULT_RELAY_HOST",  "type": "text",   "default": "",            "group": "Relay",     "label": "Default Relay Host"},
    {"key": "RELAY_HOST",          "type": "text",   "default": "",            "group": "Relay",     "label": "Relay Host"},
    {"key": "RELAY_PORT",          "type": "text",   "default": "25",          "group": "Relay",     "label": "Relay Port"},
    {"key": "RELAY_USER",          "type": "text",   "default": "",            "group": "Relay",     "label": "Relay User"},
    {"key": "RELAY_PASSWORD",      "type": "text",   "default": "",            "group": "Relay",     "label": "Relay Password"},
    # ── Greylisting ─────────────────────────────────────────────────────────
    {"key": "RSPAMD_GREYLISTING",  "type": "bool",   "default": "0",           "group": "Services",  "label": "Rspamd Greylisting"},
    # ── System ───────────────────────────────────────────────────────────────
    {"key": "LOG_LEVEL",           "type": "select", "default": "info",        "group": "System",    "label": "Log Level",
     "options": ["trace", "debug", "info", "warn", "error"]},
    {"key": "ONE_DIR",             "type": "bool",   "default": "1",           "group": "System",    "label": "One Directory Layout"},
]

# Settings that only exist since DMS v18.
_V18_SETTINGS: list[dict] = [
    {"key": "ENABLE_OPENDKIM",     "type": "bool",   "default": "0",           "group": "Services",  "label": "Enable OpenDKIM"},
    {"key": "ENABLE_OPENDMARC",    "type": "bool",   "default": "0",           "group": "Services",  "label": "Enable OpenDMARC"},
    {"key": "ENABLE_POLICYD_SPF",  "type": "bool",   "default": "0",           "group": "Services",  "label": "Enable policyd-spf"},
    {"key": "RSPAMD_DMARC_REPORTS", "type": "bool",  "default": "0",           "group": "Services",  "label": "Send DMARC Reports (Rspamd)"},
    {"key": "ENABLE_SHARED_MAILBOXES", "type": "bool", "default": "0",         "group": "Services",  "label": "Enable Shared Mailboxes"},
    {"key": "DMS_TLS_LEVEL",       "type": "select", "default": "modern",      "group": "Security",  "label": "TLS Level",
     "options": ["modern", "intermediate", "hyper-modern"]},
    {"key": "DMS_TRUSTED_NETWORKS", "type": "text",  "default": "none",        "group": "Network",   "label": "Trusted Networks"},
]
# Before v18, Amavis was the default anti-spam service. Since v18 it is Rspamd.
_LEGACY_DEFAULTS = {"ENABLE_AMAVIS": "1"}
_V18_DEFAULTS = {"ENABLE_RSPAMD": "1", "ENABLE_AMAVIS": "0"}
# Variables DMS v18 no longer reads -> their replacement ("" if there is none).
_V18_REMOVED = {"PERMIT_DOCKER": "DMS_TRUSTED_NETWORKS", "TLS_LEVEL": "DMS_TLS_LEVEL", "NETWORK_INTERFACE": ""}

# Set of all known keys for validation
_KNOWN_KEYS: set[str] = {s["key"] for s in DMS_ENV_SETTINGS + _V18_SETTINGS}


def settings_for(version: DmsVersion | None) -> list[dict]:
    """Settings and defaults of this DMS version. An unknown version gets the ones of v17."""
    v18 = version is not None and version.major >= 18
    defaults = _V18_DEFAULTS if v18 else _LEGACY_DEFAULTS
    schema = DMS_ENV_SETTINGS + (_V18_SETTINGS if v18 else [])
    return [{**s, "default": defaults.get(s["key"], s["default"])} for s in schema]


def outdated(values: dict[str, str], version: DmsVersion | None) -> list[dict]:
    """Variables in the file that this DMS version ignores, with the name to use instead."""
    if version is None or version.major < 18:
        return []
    return [{"key": k, "use": use} for k, use in _V18_REMOVED.items() if values.get(k, "").strip("\"' ")]


def read_mailserver_env(path: str) -> dict[str, str]:
    """Parse *path* as a KEY=value env file and return values for known DMS settings.

    Unknown/comment lines are ignored.  If the file does not exist an empty
    dict is returned so the UI can fall back to the schema defaults.
    """
    result: dict[str, str] = {}
    try:
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                m = _LINE_RE.match(line)
                if m:
                    result[m.group(1)] = m.group(2)
    except FileNotFoundError:
        pass
    return result


def write_mailserver_env(path: str, updates: dict[str, str]) -> None:
    """Merge *updates* into an existing mailserver.env file (creating it if needed).

    Existing comments and unrelated keys are preserved.  Only *known* keys
    (those listed in DMS_ENV_SETTINGS) are written to prevent injection of
    arbitrary content.
    """
    # Restrict to known keys; strip newlines from values to prevent file corruption
    updates = {k: v.replace("\n", "").replace("\r", "") for k, v in updates.items() if k in _KNOWN_KEYS}

    lines: list[str] = []
    try:
        with open(path, encoding="utf-8") as fh:
            lines = fh.readlines()
    except FileNotFoundError:
        pass

    written: set[str] = set()
    new_lines: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            new_lines.append(line)
            continue
        m = _LINE_RE.match(stripped)
        if m and m.group(1) in updates:
            key = m.group(1)
            new_lines.append(f"{key}={updates[key]}\n")
            written.add(key)
        else:
            new_lines.append(line)

    # Append keys not already present in the file
    for key, value in updates.items():
        if key not in written:
            new_lines.append(f"{key}={value}\n")

    parent = os.path.dirname(os.path.abspath(path))
    os.makedirs(parent, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.writelines(new_lines)

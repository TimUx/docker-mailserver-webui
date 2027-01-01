"""Runs the WebUI services against a real docker-mailserver container.

    python tests/compat.py 18.1.3     (from backend/, needs Docker; creates and removes its own container)
"""
import os
import subprocess
import sys
import time
import uuid
from pathlib import Path

VERSION = sys.argv[1]
MAJOR = int(VERSION.split(".")[0])
NAME = f"dms-compat-{uuid.uuid4().hex[:8]}"
USER, OTHER, ALIAS = "user@example.test", "other@example.test", "info@example.test"
os.environ.update({f"{s}_CONTAINER_NAME": NAME for s in ("DMS", "RSPAMD", "REDIS", "CLAMAV")})
os.environ.update(
    SECRET_KEY="compat", DATABASE_URL="sqlite://",
    RSPAMD_CONTROLLER_URL="http://127.0.0.1:9/stat",  # nothing listens there
)
sys.path.insert(0, str(Path(__file__).parents[1]))

from app.services import dms  # noqa: E402
from app.services.dkim import DkimError, DkimService  # noqa: E402
from app.services.dms_setup import DMSSetupService  # noqa: E402
from app.services.stack_integrations import StackIntegrationService  # noqa: E402

failed = 0


def check(name, test):
    """Print whether *test* returns something true; an exception is a failure, too."""
    global failed
    try:
        ok, detail = bool(test()), ""
    except Exception as exc:
        ok, detail = False, f": {type(exc).__name__}: {exc}"
    failed += not ok
    print("ok    " if ok else "FAILED", name + detail, flush=True)


def until(test, seconds=60):
    """Wait until *test* returns something true."""
    end = time.monotonic() + seconds
    while True:
        try:
            if value := test():
                return value
        except Exception:
            if time.monotonic() > end:
                raise
        if time.monotonic() > end:
            return None
        time.sleep(1)


def docker(*args, **kwargs):
    return subprocess.run(["docker", *args], capture_output=True, text=True, timeout=120, **kwargs)


setup, stack, dkim = DMSSetupService(), StackIntegrationService(), DkimService()


def accounts():
    return {a["email"]: a for a in setup.list_accounts()}


def processes():
    return {p["name"]: p["status"] for p in stack.get_supervisorctl_status()["processes"]}


def key_exists_error():
    try:
        dkim.generate("example.test", "test")
    except DkimError as exc:
        return "already exists" in str(exc)


# v18 must run with its own default. Older versions have Rspamd switched off by default.
rspamd = [] if MAJOR >= 18 else ["-e", "ENABLE_RSPAMD=1", "-e", "ENABLE_AMAVIS=0", "-e", "ENABLE_OPENDKIM=0",
                                 "-e", "ENABLE_OPENDMARC=0", "-e", "ENABLE_POLICYD_SPF=0"]
try:
    started = docker(
        "run", "-d", "--name", NAME, "--hostname", "mail.example.test", *rspamd,
        f"ghcr.io/docker-mailserver/docker-mailserver:{VERSION}",
    )
    if started.returncode:
        sys.exit(started.stderr)

    # DMS waits for the first account before it starts its services.
    check("create the first account", lambda: until(lambda: setup.add_account(USER, "Pass-1234") is not None))
    check("services running", lambda: until(lambda: {processes()[p] for p in ("postfix", "dovecot", "rspamd")} == {"RUNNING"}, 120))
    check("version detected", lambda: dms.detect_version().raw == f"v{VERSION}")

    check("no aliases", lambda: setup.list_aliases() == [])
    setup.add_account(OTHER, "Pass-1234")
    check("list accounts", lambda: set(accounts()) == {USER, OTHER})
    check("change password", lambda: setup.update_password(USER, "Pass-5678") is not None)
    check("set quota", lambda: setup.set_quota(USER, "10M") is not None)
    check("quota shown", lambda: until(lambda: accounts()[USER]["quota_limit"] == "10M"))
    check("add alias", lambda: setup.add_alias(ALIAS, USER) is not None and any(ALIAS in a for a in setup.list_aliases()))
    check("delete the last alias", lambda: setup.del_alias(ALIAS, USER) is not None and setup.list_aliases() == [])
    check("delete account", lambda: setup.del_account(OTHER) is not None and set(accounts()) == {USER})

    # Before the DKIM key: DMS notices a new key and reloads Rspamd, which kills it while it starts.
    check("restart Rspamd", lambda: stack.restart("rspamd")["ok"])
    check("DKIM key", lambda: dkim.generate("example.test", "test").startswith("v=DKIM1"))
    check("DKIM key is not overwritten", key_exists_error)

    check("Redis / Valkey", lambda: until(lambda: stack._redis_info().get("product") == ("Valkey" if MAJOR >= 17 else "Redis")))
    check("ClamAV is off", lambda: stack._clamav_info()["status"] == "disabled")
    check("Rspamd counts as on", lambda: stack._rspamd_info()["status"] == "degraded")
    check("restart Redis / Valkey", lambda: stack.restart("redis")["ok"])
    check("unreachable Redis / Valkey counts as on", lambda: docker("exec", NAME, "supervisorctl", "stop", "rspamd-valkey" if MAJOR >= 17 else "rspamd-redis").returncode == 0
          and stack._redis_info()["status"] == "degraded")

    docker("exec", NAME, "postconf", "-e", "defer_transports=smtp")
    docker("exec", NAME, "postfix", "reload")
    docker("exec", "-i", NAME, "sendmail", "-f", USER, "someone@example.net", input="Subject: compat\n\nHello\n")
    check("mail queue", lambda: until(lambda: stack.get_mailq()["entries"]))

    session = subprocess.Popen(["docker", "exec", "-i", NAME, "doveadm", "exec", "imap", "-u", USER],
                               stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    check("sessions", lambda: stack.get_doveadm_who()["ok"])
    session.kill()
finally:
    if failed:
        print(docker("logs", "--tail", "40", NAME).stdout)
    docker("rm", "-fv", NAME)
sys.exit(bool(failed))

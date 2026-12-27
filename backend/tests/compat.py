"""Runs the panel's own services against a real docker-mailserver container.

    python tests/compat.py 18.1.1     (from backend/, needs Docker; creates and removes its own container)
"""
import os
import subprocess
import sys
import time
import uuid

VERSION = sys.argv[1]
NAME = f"dms-compat-{uuid.uuid4().hex[:8]}"
os.environ.update(
    DMS_CONTAINER_NAME=NAME, RSPAMD_CONTAINER_NAME=NAME, REDIS_CONTAINER_NAME=NAME, CLAMAV_CONTAINER_NAME=NAME,
    SECRET_KEY="compat", ADMIN_PASSWORD="compat",
)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.services import dms, dovecot_master, email_restrict, fail2ban, logs, mail_queue, mail_stats, relay  # noqa: E402
from app.services.dkim import DkimService  # noqa: E402
from app.services.dms_setup import DMSSetupService  # noqa: E402
from app.services.stack_integrations import StackIntegrationService  # noqa: E402

failed = 0


def check(name, test):
    """Print whether *test* returns something true."""
    global failed
    try:
        value = test()
    except Exception as exc:  # noqa: BLE001 - every failure must be reported
        value, name = None, f"{name}: {type(exc).__name__}: {exc}"
    failed += not value
    print("ok    " if value else "FAILED", name, flush=True)


def until(test, seconds):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        try:
            if value := test():
                return value
        except Exception:  # noqa: BLE001, S110 - not ready yet
            pass
        time.sleep(2)
    return None


def sh(*args, **kwargs):
    return subprocess.run(args, capture_output=True, text=True, timeout=120, **kwargs)


USER, OTHER = "user@example.test", "other@example.test"
setup, stack = DMSSetupService(), StackIntegrationService()
try:
    started = sh(
        "docker", "run", "-d", "--name", NAME, "--hostname", "mail.example.test", "--cap-add", "NET_ADMIN",
        "-e", "ENABLE_RSPAMD=1", "-e", "ENABLE_AMAVIS=0", "-e", "ENABLE_OPENDKIM=0", "-e", "ENABLE_OPENDMARC=0",
        "-e", "ENABLE_POLICYD_SPF=0", "-e", "ENABLE_FAIL2BAN=1", "-e", "LOG_LEVEL=info",
        f"ghcr.io/docker-mailserver/docker-mailserver:{VERSION}",
    )
    if started.returncode:
        sys.exit(started.stderr)

    # DMS waits for the first account before it starts its services.
    check("create the first account", lambda: until(lambda: setup.add_account(USER, "Pass-1234") is not None, 60))
    ready = until(lambda: any(
        p["name"].startswith("postfix") and p["status"] == "RUNNING" for p in stack.get_supervisorctl_status()["processes"]
    ), 180)
    check("services running", lambda: ready)
    check("version detected", lambda: dms.detect_version().raw.lstrip("v") == VERSION)

    setup.add_account(OTHER, "Pass-1234")
    check("list accounts", lambda: {a["email"] for a in setup.list_accounts()} == {USER, OTHER})
    check("change password", lambda: setup.update_password(USER, "Pass-5678") is not None)
    setup.set_quota(USER, "10M")
    check("quota shown", lambda: until(lambda: {a["email"]: a for a in setup.list_accounts()}[USER]["quota_limit"] == "10M", 40))
    setup.add_alias("info@example.test", USER)
    check("list aliases", lambda: any("info@example.test" in a for a in setup.list_aliases()))
    check("delete alias", lambda: setup.del_alias("info@example.test", USER) is not None and not any("info@" in a for a in setup.list_aliases()))

    check("add relay", lambda: relay.add_relay("example.test", "smtp.example.net", 587)["ok"])
    check("add relay password", lambda: relay.add_relay_auth("example.test", "u", "p")["ok"])
    check("list relays", lambda: relay.list_relays() == [
        {"domain": "example.test", "host": "smtp.example.net", "port": 587, "username": "u", "has_password": True}])
    check("delete relay", lambda: relay.delete_relay("example.test")["ok"] and relay.list_relays() == [])

    for direction in ("send", "receive"):
        check(f"restrict {direction}", lambda d=direction: email_restrict.add_restriction(OTHER, d)["ok"]
              and email_restrict.list_restrictions()[f"{d}_restricted"] == [OTHER])
        check(f"unrestrict {direction}", lambda d=direction: email_restrict.remove_restriction(OTHER, d)["ok"]
              and email_restrict.list_restrictions()[f"{d}_restricted"] == [])

    check("no master users", lambda: dovecot_master.list_master_users() == [])
    dovecot_master.add_master_user("boss", "Pass-1234")
    check("list master users", lambda: dovecot_master.list_master_users() == ["boss"])
    check("change master password", lambda: dovecot_master.update_master_user("boss", "Pass-5678") == "ok")
    check("delete master user", lambda: dovecot_master.delete_master_user("boss") == "ok" and dovecot_master.list_master_users() == [])

    check("fail2ban jails", lambda: until(fail2ban.get_all_jails, 30))
    jail = (fail2ban.get_status()["jails"] or ["postfix"])[0]
    check("ban", lambda: fail2ban.ban_ip(jail, "192.0.2.7")["ok"] and "192.0.2.7" in fail2ban.get_jail_status(jail)["banned_ips"])
    check("unban", lambda: fail2ban.unban_ip(jail, "192.0.2.7")["ok"] and not fail2ban.get_jail_status(jail)["banned_ips"])
    check("fail2ban log", lambda: fail2ban.get_log()["log"])

    check("DKIM key", lambda: DkimService().generate("example.test", "test").startswith("v=DKIM1"))
    check("Valkey", lambda: until(lambda: stack._redis_info().get("version"), 30))
    check("restart Rspamd", lambda: stack.restart("rspamd")["ok"])
    check("rspamd log", lambda: until(lambda: logs.get_logs("rspamd"), 30))

    mail = f"Subject: compat\nFrom: {OTHER}\nTo: {USER}\n\nHello\n"
    sh("docker", "exec", "-i", NAME, "sendmail", "-f", OTHER, USER, input=mail)
    check("mail statistics", lambda: until(lambda: mail_stats.get_mail_stats()["daily"], 60))
    sh("docker", "exec", NAME, "postconf", "-e", "defer_transports=smtp")
    sh("docker", "exec", NAME, "postfix", "reload")
    sh("docker", "exec", "-i", NAME, "sendmail", "-f", OTHER, "someone@example.net", input=mail)
    queued = until(lambda: mail_queue.get_queue()["entries"], 60)
    check("mail queue", lambda: queued)
    check("delete queued mail", lambda: mail_queue.delete_message(queued[0]["queue_id"])["ok"] and queued[0]["queue_id"] not in [e["queue_id"] for e in mail_queue.get_queue()["entries"]])

    session = subprocess.Popen(["docker", "exec", "-i", NAME, "doveadm", "exec", "imap", "-u", USER], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL)
    check("sessions command", lambda: stack.get_doveadm_who()["ok"])
    session.kill()
    check("delete account", lambda: setup.del_account(OTHER) is not None and [a["email"] for a in setup.list_accounts()] == [USER])
finally:
    if failed:
        print(sh("docker", "logs", "--tail", "60", NAME).stdout)
    sh("docker", "rm", "-fv", NAME)
sys.exit(bool(failed))

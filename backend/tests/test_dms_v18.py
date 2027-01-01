"""Differences between docker-mailserver versions. tests/compat.py checks them against real containers."""
import subprocess

import pytest

from app.api.settings import get_dms_env
from app.services.dms import parse_version, rspamd_enabled, valkey_enabled
from app.services.dms_env import outdated, read_mailserver_env, settings_for, write_mailserver_env
from app.services.dms_setup import DMSSetupError, DMSSetupService
from app.services.docker_cli import ContainerInfo
from app.services.stack_integrations import StackIntegrationService

LEGACY = ("ENABLE_AMAVIS", "ENABLE_OPENDKIM", "ENABLE_OPENDMARC", "ENABLE_POLICYD_SPF")


def defaults(version):
    return {s["key"]: s["default"] for s in settings_for(parse_version(version))}


@pytest.mark.parametrize("release, env, rspamd, valkey", [
    ("v18.1.3", {}, True, True),
    ("v18.1.3", {"ENABLE_RSPAMD": ""}, True, True),
    ("v18.1.3", {"ENABLE_RSPAMD": "0"}, False, False),
    ("v18.1.3", {"ENABLE_RSPAMD_VALKEY": "0"}, True, False),
    ("v17.0.0", {}, False, False),
    ("v17.0.0", {"ENABLE_RSPAMD": "1"}, True, True),
    ("edge", {}, False, False),
])
def test_rspamd_and_valkey_are_on_by_default_since_v18(release, env, rspamd, valkey):
    info = ContainerInfo("id", "running", env={"DMS_RELEASE": release, **env})
    assert (rspamd_enabled(info), valkey_enabled(info)) == (rspamd, valkey)


def test_antispam_defaults_follow_the_version():
    for version in ("v16.0.1", "v17.0.0", "edge"):
        old = defaults(version)
        assert old["ENABLE_RSPAMD"] == "0" and {old[k] for k in LEGACY} == {"1"}
        assert "DMS_TLS_LEVEL" not in old
    new = defaults("v18.1.3")
    assert new["ENABLE_RSPAMD"] == "1" and {new[k] for k in LEGACY} == {"0"}
    assert new["DMS_TLS_LEVEL"] == "modern"


def test_outdated_variables():
    values = {"PERMIT_DOCKER": "network", "TLS_LEVEL": '""', "NETWORK_INTERFACE": "eth0"}
    assert outdated(values, parse_version("v17.0.0")) == outdated(values, None) == []
    assert outdated(values, parse_version("v18.0.0")) == [
        {"key": "PERMIT_DOCKER", "use": "DMS_TRUSTED_NETWORKS"}, {"key": "NETWORK_INTERFACE", "use": ""},
    ]


def test_settings_endpoint(internal, cfg, tmp_path):
    path = tmp_path / "mailserver.env"
    path.write_text("# comment\nTLS_LEVEL=intermediate\n")
    cfg(mailserver_env_path=str(path))
    internal("v18.1.3")
    result = get_dms_env(_=None)
    assert result["outdated"] == [{"key": "TLS_LEVEL", "use": "DMS_TLS_LEVEL"}]
    assert "DMS_TLS_LEVEL" in {s["key"] for s in result["schema"]}

    write_mailserver_env(str(path), {"DMS_TLS_LEVEL": "intermediate", "UNKNOWN": "x"})
    assert read_mailserver_env(str(path)) == {"TLS_LEVEL": "intermediate", "DMS_TLS_LEVEL": "intermediate"}


@pytest.mark.parametrize("reason", ["does not exist", "is empty, nothing to list"])
def test_no_aliases(docker, reason):
    docker.programs["setup alias list"] = (1, "", f"ERROR listalias: '/tmp/docker-mailserver/postfix-virtual.cf' {reason}")
    with_check(docker)
    assert DMSSetupService().list_aliases() == []


def test_other_alias_errors_are_reported(docker):
    docker.programs["setup alias list"] = (1, "", "Error response from daemon: container is not running")
    with_check(docker)
    with pytest.raises(DMSSetupError, match="not running"):
        DMSSetupService().list_aliases()


def with_check(docker):
    """DMSSetupService uses subprocess.run(check=True), which FakeDocker does not emulate."""
    original = docker.run

    def run(cmd, **kwargs):
        result = original(cmd, **kwargs)
        if kwargs.get("check"):
            result.check_returncode()
        return result

    subprocess.run.side_effect = run


@pytest.mark.parametrize("release, program", [
    ("v16.0.1", "rspamd-redis"), ("v17.0.0", "rspamd-valkey"), ("v18.1.3", "rspamd-valkey"), ("edge", "rspamd-valkey"),
])
def test_restart_redis(internal, release, program):
    docker = internal(release)
    docker.programs["supervisorctl"] = (0, f"{program}: started", "")
    assert StackIntegrationService().restart("redis")["ok"]
    assert docker.executed() == [f"supervisorctl status {program}", f"supervisorctl restart {program}"]


def test_mail_queue(docker):
    docker.programs["mailq"] = (0, """\
-Queue ID-  --Size-- ----Arrival Time---- -Sender/Recipient-------
B74387A40F0*     310 Fri Jan  1 23:01:05  user@example.test
                                                          (deferred transport)
                                         someone@example.net

C74387A40F1     1310 Sat Dec 12 03:01:05  MAILER-DAEMON
                                         other@example.net

-- 2 Kbytes in 2 Requests.
""", "")
    queue = StackIntegrationService().get_mailq()
    assert queue["count"] == 2
    assert queue["entries"][0] == {
        "queue_id": "B74387A40F0*", "size": 310, "date": "Fri Jan  1 23:01:05", "sender": "user@example.test",
    }

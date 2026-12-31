import io
import subprocess
import urllib.error
from unittest.mock import patch

import pytest

from app.api import monitoring
from app.services import dms
from app.services.docker_cli import ContainerInfo
from app.services.stack_integrations import StackIntegrationService

from .conftest import MISSING

REDIS = (0, "# Server\r\nredis_version:7.4.1\r\nredis_mode:standalone\r\n", "")
VALKEY = (0, "# Server\nredis_version:7.2.4\nserver_name:valkey\nvalkey_version:8.1.1\n", "")
REFUSED = (1, "", "Could not connect to Redis at 127.0.0.1:6379: Connection refused")
VERSION = "ClamAV 1.4.3/28197/Mon Sep  1 09:00:00 2026"
CLAMDSCAN = {"clamdscan --ping": (0, "PONG\n", ""), "clamdscan --version": (0, VERSION, "")}
NC = "nc -U -w 3 /var/run/clamav/clamd.ctl"


def clamd(args, stdin):
    return (0, {"zPING\0": "PONG\0", "zVERSION\0": VERSION + "\0"}[stdin], "")


service = StackIntegrationService()


def programs(docker):
    return [line.split()[0] for line in docker.executed()]


class TestInternalDetection:
    def info(self, cid):
        return ContainerInfo(cid, "running")

    def test_by_id(self, cfg):
        cfg(dms_container_name="mail-server")
        assert dms.is_internal("alias", self.info("a"), self.info("a"))
        assert not dms.is_internal("alias", self.info("a"), self.info("b"))

    def test_name_fallback(self, cfg):
        cfg(dms_container_name="mail-server")
        assert dms.is_internal("mail-server", None, None)
        assert dms.is_internal("/mail-server", self.info("a"), None)
        assert not dms.is_internal("mail-redis", self.info("a"), None)

    def test_same_name_wins_while_the_container_is_recreated(self, cfg):
        cfg(dms_container_name="mail-server")
        assert dms.is_internal("mail-server", self.info("old"), self.info("new"))


class TestRedis:
    def test_container_down(self, separate):
        separate.add("mail-redis", status="exited")
        assert service._redis_info()["status"] == "down"
        assert separate.executed() == []

    @pytest.mark.parametrize("available, result, product, version, used", [
        ("redis-cli", REDIS, "Redis", "7.4.1", ["redis-cli"]),
        ("valkey-cli", VALKEY, "Valkey", "8.1.1", ["redis-cli", "valkey-cli"]),
    ])
    def test_separate(self, separate, available, result, product, version, used):
        separate.programs[available] = result
        info = service._redis_info()
        assert (info["status"], info["product"], info["version"]) == ("running", product, version)
        assert programs(separate) == used

    @pytest.mark.parametrize("release, available, used", [
        ("v17.0.0", "valkey-cli", ["valkey-cli"]),
        ("17.1.0-rc1", "valkey-cli", ["valkey-cli"]),
        ("v17.0.0", "redis-cli", ["valkey-cli", "redis-cli"]),
        ("v16.0.1", "redis-cli", ["redis-cli"]),
        ("v16.0.1", "valkey-cli", ["redis-cli", "valkey-cli"]),
        (None, "valkey-cli", ["valkey-cli"]),
        (None, "redis-cli", ["valkey-cli", "redis-cli"]),
        ("edge", "valkey-cli", ["valkey-cli"]),
    ])
    def test_internal(self, internal, release, available, used):
        docker = internal(release)
        docker.programs[available] = VALKEY if available == "valkey-cli" else REDIS
        info = service._redis_info()
        assert info["status"] == "running"
        assert info["version"] == ("8.1.1" if available == "valkey-cli" else "7.4.1")
        assert programs(docker) == used

    def test_internal_detected_by_id_behind_another_name(self, separate):
        separate.add("mail-server", "same", env=["DMS_RELEASE=v17.0.0"])
        separate.add("mail-redis", "same", env=["DMS_RELEASE=v17.0.0"])
        separate.programs["valkey-cli"] = VALKEY
        assert service._redis_info()["product"] == "Valkey"
        assert programs(separate) == ["valkey-cli"]

    @pytest.mark.parametrize("failure", [
        REFUSED, (0, "NOAUTH Authentication required.", ""), subprocess.TimeoutExpired("docker", 15),
    ])
    def test_service_error_is_not_masked_by_the_fallback(self, internal, failure):
        docker = internal()
        docker.programs = {"valkey-cli": failure, "redis-cli": REDIS}
        info = service._redis_info()
        assert info["status"] == "degraded"
        assert "version" not in info
        assert programs(docker) == ["valkey-cli"]

    def test_separate_service_error(self, separate):
        separate.programs = {"redis-cli": REFUSED, "valkey-cli": VALKEY}
        info = service._redis_info()
        assert info["status"] == "degraded" and "refused" in info["message"]
        assert programs(separate) == ["redis-cli"]

    def test_no_cli_at_all(self, internal):
        internal()
        assert service._redis_info()["status"] == "degraded"

    @pytest.mark.parametrize("release, env, status", [
        ("v17.0.0", {"ENABLE_RSPAMD_VALKEY": "0"}, "disabled"),
        ("v17.0.0", {"ENABLE_RSPAMD": "0"}, "disabled"),
        ("v17.0.0", {"ENABLE_RSPAMD_VALKEY": "1", "ENABLE_RSPAMD": "0"}, "degraded"),
        ("v17.0.0", {"ENABLE_RSPAMD_VALKEY": ""}, "degraded"),  # defaults to ENABLE_RSPAMD=1
        ("v16.0.1", {"ENABLE_RSPAMD_REDIS": "0"}, "disabled"),
        (None, {"ENABLE_RSPAMD_VALKEY": "0"}, "disabled"),
    ])
    def test_disabled(self, internal, release, env, status):
        internal(release, **env).programs = {"valkey-cli": REFUSED, "redis-cli": REFUSED}
        assert service._redis_info()["status"] == status

    def test_separate_is_never_disabled(self, separate):
        separate.add("mail-server", env=["DMS_RELEASE=v16.0.1", "ENABLE_RSPAMD_REDIS=0"])
        separate.programs["redis-cli"] = REFUSED
        assert service._redis_info()["status"] == "degraded"


class TestRspamd:
    @pytest.fixture
    def controller(self):
        with patch("urllib.request.urlopen", side_effect=urllib.error.URLError("Connection refused")) as urlopen:
            yield urlopen

    def test_running(self, internal, controller):
        internal()
        controller.side_effect = [io.BytesIO(b'{"version": "3.13.0", "scanned": 5}')]
        info = service._rspamd_info()
        assert (info["status"], info["version"], info["dashboard_url"]) == ("running", "3.13.0", "/rspamd-ui/")

    @pytest.mark.parametrize("env, status", [
        ({"ENABLE_RSPAMD": "0"}, "disabled"),
        ({"ENABLE_RSPAMD": ""}, "disabled"),  # DMS defaults to 0
        ({"ENABLE_RSPAMD": "1"}, "degraded"),
    ])
    def test_controller_unavailable(self, internal, controller, env, status):
        internal(**env)
        info = service._rspamd_info()
        assert info["status"] == status
        # no link to a web UI that is switched off
        assert ("dashboard_url" in info) == (status == "degraded")

    def test_separate_is_never_disabled(self, separate, controller):
        separate.add("mail-server", env=["DMS_RELEASE=v16.0.1", "ENABLE_RSPAMD=0"])
        info = service._rspamd_info()
        assert info["status"] == "degraded" and "refused" in info["message"]

    def test_container_down(self, separate, controller):
        separate.add("mail-rspamd", status="exited")
        assert service._rspamd_info()["status"] == "down"
        controller.assert_not_called()


class TestClamav:
    def test_container_down(self, separate):
        del separate.containers["mail-clamav"]
        info = service._clamav_info()
        assert info["status"] == "down" and "No such container" in info["message"]
        assert separate.executed() == []

    def test_separate(self, separate):
        separate.programs.update(CLAMDSCAN)
        info = service._clamav_info()
        assert (info["status"], info["version"]) == ("running", "1.4.3")
        assert separate.executed() == ["clamdscan --version"]

    def test_separate_without_clamdscan(self, separate):
        separate.programs["clamscan --version"] = (0, VERSION, "")
        assert service._clamav_info()["status"] == "running"

    def test_separate_service_error(self, separate):
        separate.programs = {"clamdscan": (2, "", "ERROR: broken"), "clamscan": (0, VERSION, "")}
        info = service._clamav_info()
        assert info["status"] == "degraded" and info["message"] == "ERROR: broken"
        assert separate.executed() == ["clamdscan --version"]

    @pytest.mark.parametrize("release", ["v17.0.0", None])
    def test_internal_socket(self, internal, release):
        docker = internal(release)
        docker.programs = {NC: clamd, **CLAMDSCAN}
        info = service._clamav_info()
        assert (info["status"], info["version"], info["message"]) == ("running", "1.4.3", VERSION)
        assert docker.executed() == [NC, NC]
        assert [i for i in docker.inputs if i] == ["zPING\0", "zVERSION\0"]

    @pytest.mark.parametrize("release", ["v17.0.0", None])
    def test_internal_fallback_to_clamdscan(self, internal, release):
        docker = internal(release)
        docker.programs = CLAMDSCAN
        assert service._clamav_info()["version"] == "1.4.3"
        assert programs(docker) == ["nc", "clamdscan", "clamdscan"]

    def test_internal_v16_clamdscan(self, internal):
        docker = internal("v16.0.1")
        docker.programs = {NC: clamd, **CLAMDSCAN}
        assert service._clamav_info()["status"] == "running"
        assert programs(docker) == ["clamdscan", "clamdscan"]

    def test_internal_v16_fallback_to_socket(self, internal):
        docker = internal("v16.0.1")
        docker.programs = {NC: clamd}
        assert service._clamav_info()["version"] == "1.4.3"
        assert programs(docker) == ["clamdscan", "nc", "nc"]

    def test_internal_v16_clamdscan_version_is_no_proof(self, internal):
        docker = internal("v16.0.1")
        docker.programs = {**CLAMDSCAN, "clamdscan --ping": (21, "", "Could not connect to clamd"), NC: clamd}
        assert service._clamav_info()["status"] == "degraded"

    @pytest.mark.parametrize("answer", [
        (0, "", ""),
        (0, "\0", ""),
        (0, "UNKNOWN COMMAND\0", ""),
        (1, "", "nc: unix connect failed: No such file or directory"),
        subprocess.TimeoutExpired("docker", 8),
    ])
    def test_internal_only_pong_is_running(self, internal, answer):
        docker = internal()
        docker.programs = {NC: answer, **CLAMDSCAN, "clamscan --version": (0, VERSION, "")}
        info = service._clamav_info()
        assert info["status"] == "degraded"
        assert "version" not in info and "\0" not in info["message"]
        assert programs(docker) == ["nc"]

    def test_internal_pong_without_version(self, internal):
        internal().programs[NC] = lambda _, stdin: (0, "PONG\0" if "PING" in stdin else "", "")
        info = service._clamav_info()
        assert info["status"] == "running" and "version" not in info

    def test_nothing_installed(self, internal):
        internal()
        assert service._clamav_info()["status"] == "degraded"

    @pytest.mark.parametrize("value", ["0", ""])
    def test_disabled(self, internal, value):
        internal(ENABLE_CLAMAV=value).programs[NC] = (1, "", "nc: unix connect failed")
        assert service._clamav_info()["status"] == "disabled"

    def test_separate_is_never_disabled(self, separate):
        separate.programs["clamdscan"] = (2, "", "ERROR")
        assert service._clamav_info()["status"] == "degraded"


class TestRestart:
    @pytest.mark.parametrize("name, program", [
        ("rspamd", "rspamd"), ("redis", "rspamd-valkey"), ("clamav", "clamav"),
    ])
    @pytest.mark.parametrize("status", [
        (0, "x RUNNING pid 1, uptime 0:01:00", ""), (3, "x STOPPED", ""),
    ])
    def test_internal(self, internal, name, program, status):
        docker = internal()
        docker.programs = {
            f"supervisorctl status {program}": status,
            f"supervisorctl restart {program}": (0, f"{program}: ERROR (not running)\n{program}: started", ""),
        }
        assert service.restart(name)["ok"]
        assert ["docker", "exec", "mail-server", "supervisorctl", "restart", program] in docker.calls
        assert docker.restarts() == []

    @pytest.mark.parametrize("name", ["rspamd", "redis", "clamav"])
    @pytest.mark.parametrize("failure", [
        {"supervisorctl status": (4, "x: ERROR (no such process)", "")},
        {"supervisorctl status": (1, "", "unix:///run/supervisor.sock no such file")},
        {"supervisorctl status": subprocess.TimeoutExpired("docker", 15)},
        {},  # no supervisorctl
        {"supervisorctl status": (0, "", ""), "supervisorctl restart": (1, "x: ERROR (spawn error)", "")},
        {"supervisorctl status": (0, "", ""), "supervisorctl restart": (0, "x: ERROR (no such process)", "")},
        {"supervisorctl status": (0, "", ""), "supervisorctl restart": subprocess.TimeoutExpired("docker", 90)},
    ])
    def test_internal_failure_never_restarts_the_container(self, internal, name, failure):
        docker = internal()
        docker.programs = failure
        result = service.restart(name)
        assert not result["ok"] and result["message"]
        assert docker.restarts() == []

    def test_unknown_program_is_not_restarted(self, internal):
        docker = internal()
        docker.programs = {"supervisorctl status": (4, "", "")}
        assert "Unknown supervisor program" in service.restart("redis")["message"]
        assert not any("restart" in line for line in docker.executed())

    def test_internal_by_id(self, separate):
        separate.add("mail-server", "same")
        separate.add("mail-redis", "same")
        separate.programs = {"supervisorctl": (0, "ok", "")}
        assert service.restart("redis")["ok"]
        assert separate.restarts() == []

    @pytest.mark.parametrize("name", ["rspamd", "redis", "clamav"])
    def test_internal_when_inspect_fails(self, internal, name):
        docker = internal()
        docker.containers["mail-server"] = (1, "", "permission denied")
        service.restart(name)
        assert docker.restarts() == []

    @pytest.mark.parametrize("name, container", [
        ("rspamd", "mail-rspamd"), ("redis", "mail-redis"), ("clamav", "mail-clamav"),
        ("mailserver", "mail-server"),
    ])
    def test_separate(self, separate, name, container):
        assert service.restart(name)["ok"]
        assert separate.restarts() == [["docker", "restart", container]]
        assert separate.executed() == []

    def test_separate_works_without_dms_container(self, separate):
        del separate.containers["mail-server"]
        assert service.restart("redis")["ok"]

    @pytest.mark.parametrize("broken", ["mail-server", "mail-redis"])
    def test_undetermined_layout_is_refused(self, separate, broken):
        separate.containers[broken] = (1, "", "Cannot connect to the Docker daemon")
        assert not service.restart("redis")["ok"]
        assert separate.restarts() == []

    def test_internal_mailserver(self, internal):
        docker = internal()
        assert service.restart("mailserver")["ok"]
        assert docker.restarts() == [["docker", "restart", "mail-server"]]

    def test_unknown_service(self, separate):
        assert not service.restart("postfix")["ok"]
        assert separate.calls == []


def test_dashboard_does_not_count_disabled_services_as_degraded():
    statuses = {"rspamd": {"status": "running"}, "redis": {"status": "running"}, "clamav": {"status": "disabled"}}

    class Db:
        def __getattr__(self, _):
            return lambda *a, **k: self

        def count(self):
            return 0

        def first(self):
            return None

    with (
        patch.object(monitoring.stack, "get_status", return_value=statuses),
        patch.object(monitoring.stack, "get_mailserver_status", return_value={}),
        patch.object(monitoring.stack, "get_mailq", return_value={}),
        patch.object(monitoring.service, "list_accounts", return_value=[]),
        patch.object(monitoring.service, "list_aliases", return_value=[]),
    ):
        data = monitoring.dashboard(db=Db(), _=None)
    assert data["system_health"] == "ok"
    assert (data["security_services_running"], data["security_services_total"]) == (2, 2)


def test_missing_marker_is_recognised_on_stdout(separate):
    """docker exec prints the OCI error on stdout in some versions."""
    separate.programs["redis-cli"] = (127, MISSING[2], "")
    separate.programs["valkey-cli"] = VALKEY
    assert service._redis_info()["status"] == "running"

from app.services.dms import parse_version, valkey_enabled
from app.services.dms_env import outdated, read_mailserver_env, settings_for, write_mailserver_env
from app.services.docker_cli import ContainerInfo


def defaults(version):
    return {s["key"]: s["default"] for s in settings_for(parse_version(version))}


def test_antispam_defaults_follow_the_version():
    old, new = defaults("17.0.0"), defaults("v18.1.1")
    assert (old["ENABLE_RSPAMD"], old["ENABLE_AMAVIS"]) == ("0", "1")
    assert (new["ENABLE_RSPAMD"], new["ENABLE_AMAVIS"]) == ("1", "0")
    assert "DMS_TLS_LEVEL" in new and "DMS_TLS_LEVEL" not in old
    assert defaults("latest") == old


def test_outdated_variables_only_since_v18():
    values = {"PERMIT_DOCKER": "network", "TLS_LEVEL": "", "NETWORK_INTERFACE": "eth0"}
    assert outdated(values, parse_version("17.0.0")) == []
    assert outdated(values, None) == []
    assert outdated(values, parse_version("18.1.1")) == [
        {"key": "PERMIT_DOCKER", "use": "DMS_TRUSTED_NETWORKS"},
        {"key": "NETWORK_INTERFACE", "use": ""},
    ]


def test_v18_settings_can_be_saved(tmp_path):
    path = tmp_path / "mailserver.env"
    path.write_text("# comment\nENABLE_CLAMAV=1\n")
    write_mailserver_env(str(path), {"DMS_TLS_LEVEL": "intermediate", "UNKNOWN": "x"})
    assert path.read_text().startswith("# comment\n")
    assert read_mailserver_env(str(path)) == {"ENABLE_CLAMAV": "1", "DMS_TLS_LEVEL": "intermediate"}


def test_valkey_is_on_by_default_since_v18():
    def info(tag, **env):
        return ContainerInfo("id", "running", f"mailserver:{tag}", env=env)

    assert valkey_enabled(info("18.1.1"))
    assert not valkey_enabled(info("18.1.1", ENABLE_RSPAMD="0"))
    assert not valkey_enabled(info("17.0.0"))


def test_no_aliases_or_master_users_left_is_not_an_error(docker):
    from app.services import dovecot_master
    from app.services.dms_setup import DMSSetupService

    docker.add("mail-server")
    docker.programs["setup alias list"] = (1, "", "ERROR listalias: 'postfix-virtual.cf' is empty, nothing to list")
    docker.programs["setup dovecot-master list"] = (1, "", "ERROR: 'dovecot-masters.cf' is empty, nothing to list")
    assert DMSSetupService().list_aliases() == []
    assert dovecot_master.list_master_users() == []

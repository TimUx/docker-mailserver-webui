import re

import pytest

from app.api import dns_wizard
from app.services.dkim import DkimError, DkimService

service = DkimService()
KEYGEN = (0, 'dkim._domainkey IN TXT ( "v=DKIM1; k=rsa; "\n "p=ABC" ) ;', "")
RECORD = "v=DKIM1; k=rsa; p=ABC"
DIR = "/tmp/docker-mailserver/rspamd/dkim"
KEY = f"{DIR}/example.com-dkim.private"
TMP = f"{DIR}/.webui-dkim.abcd1234"


def v17(docker, **overrides):
    docker.programs = {
        "mkdir": (0, "", ""), "mktemp": (0, TMP + "\n", ""), "rspamadm": KEYGEN,
        "chown": (0, "", ""), "chmod": (0, "", ""), "ln": (0, "", ""), "rm": (0, "", ""), **overrides,
    }
    return docker


def test_separate_is_unchanged(separate):
    separate.programs["rspamadm"] = KEYGEN
    assert service.generate("example.com") == RECORD
    assert [c for c in separate.calls if c[1] == "exec"] == [[
        "docker", "exec", "mail-rspamd", "rspamadm", "dkim_keygen", "-d", "example.com", "-s", "dkim",
        "-k", "/var/lib/rspamd/dkim/example.com.dkim.key", "-b", "2048",
    ]]


def test_internal_v16_keeps_a_configured_path(internal, cfg):
    docker = internal("v16.0.1")
    cfg(rspamd_dkim_path="/tmp/docker-mailserver/my-keys")
    docker.programs["rspamadm"] = KEYGEN
    service.generate("example.com")
    assert "/tmp/docker-mailserver/my-keys/example.com.dkim.key" in docker.executed()[0]


@pytest.mark.parametrize("release", ["v16.0.1", "v18.1.3", "edge"])
def test_internal_key_is_stored_in_the_config_volume(internal, release):
    docker = v17(internal(release))
    assert service.generate("example.com") == RECORD
    assert f"ln -T {TMP}/key {KEY}" in docker.executed()


def test_internal_v17(internal):
    docker = v17(internal())
    assert service.generate("Example.com", "dkim", 4096) == RECORD
    assert docker.executed() == [
        f"mkdir -p {DIR}",
        f"mktemp -d {DIR}/.webui-dkim.XXXXXXXX",
        f"rspamadm dkim_keygen -d example.com -s dkim -k {TMP}/key -b 4096",
        f"chown _rspamd:_rspamd {TMP}/key",
        f"chmod 0640 {TMP}/key",
        f"ln -T {TMP}/key {KEY}",
        f"rm -rf -- {TMP}",
    ]


@pytest.mark.parametrize("layout, path", [
    ("separate", "/var/lib/rspamd/dkim/example.com.dkim.key"), ("internal", KEY),
])
def test_existing_key_is_never_overwritten(request, layout, path):
    fixture = request.getfixturevalue(layout)
    docker = fixture() if layout == "internal" else fixture
    v17(docker).existing_files.add(path)
    with pytest.raises(DkimError, match="already exists"):
        service.generate("example.com")
    assert docker.executed() == []


def test_key_that_appears_meanwhile_is_kept_and_temp_dir_removed(internal):
    docker = v17(internal(), ln=(1, "", "ln: failed to create hard link: File exists"))
    with pytest.raises(DkimError, match="File exists"):
        service.generate("example.com")
    assert docker.executed()[-1] == f"rm -rf -- {TMP}"


@pytest.mark.parametrize("error", ["No such container: mail-server", "permission denied"])
def test_unverifiable_existence_is_an_error(internal, error):
    docker = v17(internal())
    docker.cp_error = error
    with pytest.raises(DkimError, match="Could not check"):
        service.generate("example.com")
    assert docker.executed() == []


def test_unexpected_temp_dir_is_never_removed(internal):
    docker = v17(internal(), mktemp=(0, "/", ""))
    with pytest.raises(DkimError):
        service.generate("example.com")
    assert not any(line.startswith("rm") for line in docker.executed())


@pytest.mark.parametrize("domain, selector", [
    ("../etc", "dkim"), ("example.com/../../x", "dkim"), ("example..com", "dkim"), ("", "dkim"),
    ("-d.example.com", "dkim"), ("example.com\n", "dkim"), ("exa mple.com", "dkim"), ("localhost", "dkim"),
    ("a" * 64 + ".com", "dkim"), ("a." * 130 + "com", "dkim"), ("$(id).com", "dkim"), ("example.com\0", "dkim"),
    ("example.com", ""), ("example.com", "../x"), ("example.com", "a/b"), ("example.com", "a.b"),
    ("example.com", "-x"), ("example.com", "dkim\n"), ("example.com", "a;b"), ("example.com", "a" * 64),
])
def test_invalid_names(docker, domain, selector):
    with pytest.raises(DkimError, match="Invalid"):
        service.generate(domain, selector)
    with pytest.raises(DkimError, match="Invalid"):
        service.keygen_command(domain, selector)
    assert docker.calls == []


def test_hint_separate(separate):
    assert service.keygen_command("example.com", "dkim") == (
        "docker exec mail-rspamd rspamadm dkim_keygen -d example.com -s dkim "
        "-k /var/lib/rspamd/dkim/example.com.dkim.key -b 2048"
    )


def test_hint_internal_v17(internal):
    internal()
    command = service.keygen_command("example.com", "dkim")
    assert command.split(" && ")[0] == f"docker exec mail-server test '!' -e {KEY}"
    assert f"-k {KEY} -b 2048" in command
    assert command.endswith(f"docker exec mail-server chmod 0640 {KEY}")
    assert "/var/lib/rspamd" not in command


def test_wizard_shows_the_hint_and_omits_it_for_invalid_domains(internal):
    internal()

    class Db:
        def __getattr__(self, _):
            return lambda *a, **k: self

        def first(self):
            return None

    result = dns_wizard.dns_wizard("example.com", db=Db(), _=None)
    assert any(KEY in r["value"] for r in result["records"])
    result = dns_wizard.dns_wizard("a;b", db=Db(), _=None)
    assert result["dkim_command"] == ""
    assert not any(re.search("docker exec", r["value"]) for r in result["records"])


def test_key_that_could_not_be_stored_is_an_error(separate):
    """rspamadm exits with 0 and prints a DNS record in this case."""
    separate.programs["rspamadm"] = (0, KEYGEN[1], "cannot save privkey to file: /x, No such file or directory")
    with pytest.raises(DkimError, match="cannot save privkey"):
        service.generate("example.com")

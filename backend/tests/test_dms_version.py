import json

import pytest

from app.services import dms
from app.services.docker_cli import _INSPECT_FORMAT, inspect_container
from app.services.stack_integrations import StackIntegrationService

DIGEST = "ghcr.io/docker-mailserver/docker-mailserver@sha256:" + "1" * 64


@pytest.mark.parametrize("value, expected", [
    ("v17.0.0", (17, 0, 0)), ("17.0.0", (17, 0, 0)), ("17", (17, 0, 0)),
    ("17.1", (17, 1, 0)), ("17.1.0-rc1", (17, 1, 0)), (" v16.0.1\n", (16, 0, 1)),
])
def test_parse(value, expected):
    version = dms.parse_version(value)
    assert (version.major, version.minor, version.patch) == expected


@pytest.mark.parametrize("value", [
    None, "", "latest", "edge", "v", "17.x", "sha256:" + "1" * 64, "1" * 64, "abc17.0.0", "17.0.0 foo",
])
def test_parse_unknown(value):
    assert dms.parse_version(value) is None


@pytest.mark.parametrize("image, tag", [
    ("ghcr.io/o/dms:17.0.0", "17.0.0"), ("localhost:5000/dms", ""), ("localhost:5000/dms:17", "17"),
    (DIGEST, ""), ("dms:17.0.0@sha256:" + "a" * 64, "17.0.0"), ("sha256:" + "1" * 64, ""), ("", ""),
])
def test_image_tag(image, tag):
    assert dms.image_tag(image) == tag


@pytest.mark.parametrize("env, label, image, expected", [
    (["DMS_RELEASE=v17.0.0"], "v16.0.1", "dms:15.0.0", "v17.0.0"),
    ([], "v16.0.1", "dms:15.0.0", "v16.0.1"),
    ([], "", "dms:15.0.0", "15.0.0"),
    (["DMS_RELEASE=edge"], "edge", "dms:15.0.0", "15.0.0"),
    (["DMS_RELEASE=v16.0.1"], "", DIGEST, "v16.0.1"),
    (["DMS_RELEASE=edge"], "", "dms:latest", None),
    ([], "", DIGEST, None),
])
def test_source_order(docker, cfg, env, label, image, expected):
    cfg(dms_container_name="mail-server")
    docker.add("mail-server", env=env, label=label, image=image)
    version = dms.detect_version()
    assert (version.raw if version else None) == expected
    assert StackIntegrationService().get_mailserver_status()["version"] == (expected or "unknown")


def test_missing_container_is_unknown(docker, cfg):
    cfg(dms_container_name="mail-server")
    assert dms.detect_version() is None


def test_docker_unavailable_is_unknown(docker, cfg, monkeypatch):
    monkeypatch.setattr(docker, "_dispatch", lambda *_: FileNotFoundError("docker"))
    assert dms.detect_version() is None


def test_garbage_output_is_unknown(docker, cfg):
    cfg(dms_container_name="mail-server")
    docker.containers["mail-server"] = (0, "what\nid {broken\n", "")
    assert dms.detect_version() is None


def test_upgrade_is_seen_immediately(docker, cfg):
    cfg(dms_container_name="mail-server")
    docker.add("mail-server", "old", env=["DMS_RELEASE=v16.0.1"])
    assert dms.detect_version().major == 16
    docker.add("mail-server", "new", env=["DMS_RELEASE=v17.0.0"])
    assert dms.detect_version().major == 17


def test_other_env_values_are_neither_requested_nor_kept(docker, cfg, caplog):
    cfg(dms_container_name="mail-server")
    docker.add("mail-server", env=["DMS_RELEASE=v17.0.0", "RELAY_PASSWORD=hunter2"])
    assert "json .Config.Env" not in _INSPECT_FORMAT
    assert "hunter2" not in repr(inspect_container("mail-server"))
    assert "hunter2" not in json.dumps(StackIntegrationService().get_mailserver_status())
    assert "hunter2" not in caplog.text

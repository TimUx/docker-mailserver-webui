import logging

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.base import Base
from app.models.setting import Setting
from app.services import settings as settings_service


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine, tables=[Setting.__table__])
    with Session(engine) as session:
        session.add_all([
            Setting(key="dms_container_name", value="mail-server"),
            Setting(key="redis_container_name", value="mail-redis"),
            Setting(key="clamav_container_name", value=""),
            Setting(key="rspamd_controller_password", value="hunter2"),
        ])
        session.commit()
        yield session


def test_warns_about_missing_container_only(db, docker, caplog):
    docker.add("mail-server")
    before = settings_service.read_all_settings(db)
    with caplog.at_level(logging.WARNING):
        settings_service.warn_about_missing_containers(db)
    assert len(caplog.records) == 1
    assert "redis_container_name" in caplog.text and "mail-redis" in caplog.text
    assert "hunter2" not in caplog.text
    assert settings_service.read_all_settings(db) == before


def test_docker_unavailable_does_not_report_missing_containers(db, docker, caplog, monkeypatch):
    message = "failed to connect: dial unix /var/run/docker.sock: connect: no such file or directory"
    monkeypatch.setattr(docker, "_dispatch", lambda *_: (1, "", message))
    with caplog.at_level(logging.WARNING):
        settings_service.warn_about_missing_containers(db)
    assert len(caplog.records) == 1
    assert "no such container exists" not in caplog.text


def test_db_still_overrides_env_and_failures_do_not_log_values(db, cfg, caplog, monkeypatch):
    settings = get_settings()
    cfg(redis_container_name="from-env", rspamd_controller_password="")
    settings_service.load_settings_from_db(db)
    assert settings.redis_container_name == "mail-redis"

    def fail(key, value):
        raise ValueError(value)

    monkeypatch.setattr(settings_service, "_cast", fail)
    with caplog.at_level(logging.WARNING):
        settings_service.load_settings_from_db(db)
        settings_service.apply_settings_to_db(db, {"rspamd_controller_password": "hunter3"})
    assert "rspamd_controller_password" in caplog.text
    assert "hunter" not in caplog.text

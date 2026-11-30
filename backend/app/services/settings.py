import logging
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.setting import Setting
from app.services.docker_cli import inspect_container

logger = logging.getLogger(__name__)

EDITABLE_SETTINGS: list[str] = [
    "dms_container_name",
    "dms_setup_path",
    "rspamd_container_name",
    "redis_container_name",
    "clamav_container_name",
    "rspamd_controller_url",
    "rspamd_controller_password",
    "rspamd_web_host",
    "mail_log_path",
    "imapsync_log_path",
    "webui_log_path",
    "scheduler_timezone",
    "cors_origins",
    "admin_email",
    "cookie_secure",
    "access_token_minutes",
    "mailserver_env_path",
]

_CONTAINER_SETTINGS = [key for key in EDITABLE_SETTINGS if key.endswith("_container_name")]

# Settings whose DB value must be cast to bool
_BOOL_SETTINGS = {"cookie_secure"}
# Settings whose DB value must be cast to int
_INT_SETTINGS = {"access_token_minutes"}


def _cast(key: str, value: str) -> object:
    if key in _BOOL_SETTINGS:
        return value.lower() in ("1", "true", "yes")
    if key in _INT_SETTINGS:
        try:
            return int(value)
        except ValueError:
            return value
    return value


def seed_settings(db: Session) -> None:
    """Populate DB settings from env-var defaults if not already present."""
    env = get_settings()
    for key in EDITABLE_SETTINGS:
        if not db.query(Setting).filter(Setting.key == key).first():
            db.add(Setting(key=key, value=str(getattr(env, key, ""))))
    db.commit()


def load_settings_from_db(db: Session) -> None:
    """Override the cached Settings singleton with values stored in DB."""
    env = get_settings()
    rows = db.query(Setting).filter(Setting.key.in_(EDITABLE_SETTINGS)).all()
    for row in rows:
        try:
            setattr(env, row.key, _cast(row.key, row.value))
        except Exception as exc:
            logger.warning("Failed to apply DB setting %r: %s", row.key, type(exc).__name__)


def warn_about_missing_containers(db: Session) -> None:
    """Log a warning for every stored container name that does not exist.

    DB values win over environment variables, so a stale name in the DB makes a
    changed environment variable look like it has no effect. Nothing is modified.
    """
    rows = db.query(Setting).filter(Setting.key.in_(_CONTAINER_SETTINGS)).all()
    for row in rows:
        if not row.value.strip():
            continue
        result = inspect_container(row.value, timeout=5)
        if result.not_found:
            logger.warning(
                "Stored setting %s=%r overrides the environment, but no such container exists. "
                "Change it under Settings -> Application Settings.",
                row.key, row.value,
            )
        elif result.info is None:
            logger.warning("Could not check the stored container names: %s", result.message)
            return


def apply_settings_to_db(db: Session, updates: dict[str, str]) -> None:
    """Persist a dict of {key: value} to DB and update the live Settings object."""
    env = get_settings()
    for key, value in updates.items():
        if key not in EDITABLE_SETTINGS:
            continue
        row = db.query(Setting).filter(Setting.key == key).first()
        if row:
            row.value = value
        else:
            db.add(Setting(key=key, value=value))
        try:
            setattr(env, key, _cast(key, value))
        except Exception as exc:
            logger.warning("Failed to apply live setting %r: %s", key, type(exc).__name__)
    db.commit()


def read_all_settings(db: Session) -> dict[str, str]:
    """Return all editable settings as a {key: str-value} dict."""
    rows = db.query(Setting).filter(Setting.key.in_(EDITABLE_SETTINGS)).all()
    return {row.key: row.value for row in rows}

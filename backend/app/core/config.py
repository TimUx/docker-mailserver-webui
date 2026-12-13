import logging
import secrets
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

_logger = logging.getLogger(__name__)

_INSECURE_SECRET_KEY = "change-me-super-secret"
_INSECURE_ADMIN_PASSWORD = "ChangeMe123!"


class Settings(BaseSettings):
    app_name: str = "DMS WebUI"
    api_v1_prefix: str = "/api"
    database_url: str = "sqlite:///./data/webui.db"
    secret_key: str = _INSECURE_SECRET_KEY
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60
    csrf_cookie_name: str = "dms_csrf"
    session_cookie_name: str = "dms_session"
    encryption_key: str = ""

    dms_container_name: str = "mail-server"
    dms_setup_path: str = "setup"
    rspamd_container_name: str = "mail-rspamd"
    rspamd_dkim_path: str = "/var/lib/rspamd/dkim"
    redis_container_name: str = "mail-redis"
    clamav_container_name: str = "mail-clamav"
    rspamd_controller_url: str = "http://mail-rspamd:11334/stat"
    rspamd_controller_password: str = ""
    rspamd_web_host: str = "mail-rspamd:11334"

    stack_base_path: str = "/srv/apps/mailserver"
    dms_config_mount_path: str = "/tmp/docker-mailserver"
    dms_mail_data_path: str = "/var/mail"
    dms_mail_state_path: str = "/var/mail-state"
    mailserver_env_path: str = "/config/mailserver.env"

    imapsync_log_path: str = "/var/log/imapsync"
    imapsync_container_name: str = "mail-imapsync"
    webui_log_path: str = "/var/log/webui"
    mail_log_path: str = "/var/log/mail"

    cookie_secure: bool = False

    scheduler_timezone: str = "UTC"
    cors_origins: str = "http://localhost:5173,http://localhost:8080"
    admin_email: str = "admin@example.com"
    admin_password: str = _INSECURE_ADMIN_PASSWORD

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


def _validate_settings(s: Settings) -> Settings:
    if s.secret_key == _INSECURE_SECRET_KEY:
        generated = secrets.token_urlsafe(48)
        _logger.critical(
            "SECRET_KEY is using the default insecure value! "
            "Auto-generating a random key for this session. "
            "Set SECRET_KEY in your environment for persistent sessions. "
            "Example: SECRET_KEY=%s",
            generated,
        )
        s.secret_key = generated
    if s.admin_password == _INSECURE_ADMIN_PASSWORD:
        _logger.warning(
            "ADMIN_PASSWORD is using the default value 'ChangeMe123!'. "
            "Change it immediately via ADMIN_PASSWORD environment variable."
        )
    return s


@lru_cache
def get_settings() -> Settings:
    return _validate_settings(Settings())

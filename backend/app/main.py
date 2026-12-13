from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.api import auth, backup, dkim, dms, dns_wizard, dovecot_master, email_restrict, fail2ban, imapsync, integrations, mail_profile, mail_queue, mail_stats, monitoring, relay, rspamd as rspamd_router_module, settings as settings_router_module
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.models.user import User
from app.models.alias_note import AliasNote  # noqa: F401 – ensure table is created
from app.models.dkim_key import DkimKey  # noqa: F401 – ensure table is created
from app.models.imapsync_job import ImapSyncJob  # noqa: F401 – ensure table is created
from app.models.managed_domain import ManagedDomain  # noqa: F401 – ensure table is created
from app.services.dkim import DkimService
from app.services.runtime import get_imapsync_service
from app.services.security import hash_password, verify_password
from app.services.settings import load_settings_from_db, seed_settings, warn_about_missing_containers

logger = logging.getLogger(__name__)
settings = get_settings()


def _import_existing_dkim_keys(db) -> None:
    """Scan the filesystem for pre-existing DKIM keys and import any missing from the DB."""
    try:
        discovered = DkimService().scan_filesystem()
    except Exception as exc:
        logger.warning("DKIM filesystem scan failed: %s", exc)
        return
    imported = 0
    for item in discovered:
        exists = db.query(DkimKey).filter(
            DkimKey.domain == item["domain"], DkimKey.selector == item["selector"]
        ).first()
        if not exists:
            db.add(DkimKey(domain=item["domain"], selector=item["selector"], dns_record=item["dns_record"]))
            imported += 1
    if imported:
        db.commit()
        logger.info("Imported %d pre-existing DKIM key(s) from filesystem", imported)


def _run_migrations() -> None:
    """Apply any schema changes that create_all() cannot handle (existing tables).

    Add new entries here whenever a column is added to an existing model so that
    deployments upgrading from an older version get the column automatically.
    """
    inspector = inspect(engine)
    if "imapsync_jobs" in inspector.get_table_names():
        existing_columns = {col["name"] for col in inspector.get_columns("imapsync_jobs")}
        if "mirror" not in existing_columns:
            # Default 0 (False): existing jobs were created without mirror mode, so
            # treating them as non-mirror preserves their original behaviour.
            with engine.connect() as conn:
                conn.execute(text("ALTER TABLE imapsync_jobs ADD COLUMN mirror BOOLEAN NOT NULL DEFAULT 0"))
                conn.commit()
    if "users" in inspector.get_table_names():
        existing_columns = {col["name"] for col in inspector.get_columns("users")}
        with engine.connect() as conn:
            if "totp_secret" not in existing_columns:
                conn.execute(text("ALTER TABLE users ADD COLUMN totp_secret VARCHAR(64)"))
            if "totp_enabled" not in existing_columns:
                conn.execute(text("ALTER TABLE users ADD COLUMN totp_enabled BOOLEAN NOT NULL DEFAULT 0"))
            conn.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    _run_migrations()
    db = SessionLocal()
    try:
        admin_user = db.query(User).filter(User.email == settings.admin_email).first()
        if admin_user is None:
            # If exactly one admin exists with a different email this is an
            # email-change scenario – migrate that user instead of creating a
            # duplicate so the operator's existing sessions/data are preserved.
            existing_admin_count = db.query(User).filter(User.is_admin.is_(True)).count()
            if existing_admin_count == 1:
                admin_user = db.query(User).filter(User.is_admin.is_(True)).first()
                admin_user.email = settings.admin_email
                admin_user.hashed_password = hash_password(settings.admin_password)
                db.commit()
                logger.info("Migrated admin user email to %s", settings.admin_email)
            else:
                db.add(User(email=settings.admin_email, hashed_password=hash_password(settings.admin_password), is_admin=True))
                db.commit()
                logger.info("Created admin user %s", settings.admin_email)
        else:
            # Admin email already matches; sync the password if it changed in
            # the environment so that updating ADMIN_PASSWORD takes effect on
            # the next container restart without requiring a DB wipe.
            if not verify_password(settings.admin_password, admin_user.hashed_password):
                admin_user.hashed_password = hash_password(settings.admin_password)
                db.commit()
                logger.info("Updated admin password for %s", settings.admin_email)
        _import_existing_dkim_keys(db)
        # Seed DB settings from env vars on first run, then load DB values into runtime
        seed_settings(db)
        load_settings_from_db(db)
        warn_about_missing_containers(db)
        get_imapsync_service().bootstrap(db)
    finally:
        db.close()
    if not settings.cookie_secure:
        logger.warning("COOKIE_SECURE is False – session cookies are not Secure-flagged. Set COOKIE_SECURE=true when serving over HTTPS.")
    yield
    get_imapsync_service().stop()


app = FastAPI(title=settings.app_name, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix=settings.api_v1_prefix)
app.include_router(backup.router, prefix=settings.api_v1_prefix)
app.include_router(dkim.router, prefix=settings.api_v1_prefix)
app.include_router(dms.router, prefix=settings.api_v1_prefix)
app.include_router(dns_wizard.router, prefix=settings.api_v1_prefix)
app.include_router(dovecot_master.router, prefix=settings.api_v1_prefix)
app.include_router(email_restrict.router, prefix=settings.api_v1_prefix)
app.include_router(fail2ban.router, prefix=settings.api_v1_prefix)
app.include_router(imapsync.router, prefix=settings.api_v1_prefix)
app.include_router(integrations.router, prefix=settings.api_v1_prefix)
app.include_router(mail_profile.router, prefix=settings.api_v1_prefix)
app.include_router(mail_queue.router, prefix=settings.api_v1_prefix)
app.include_router(mail_stats.router, prefix=settings.api_v1_prefix)
app.include_router(monitoring.router, prefix=settings.api_v1_prefix)
app.include_router(relay.router, prefix=settings.api_v1_prefix)
app.include_router(rspamd_router_module.router, prefix=settings.api_v1_prefix)
app.include_router(settings_router_module.router, prefix=settings.api_v1_prefix)


@app.get("/health")
def health():
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        return {"status": "degraded", "db": "unreachable"}
    finally:
        db.close()
    return {"status": "ok", "db": "connected"}



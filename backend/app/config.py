from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Optional


def _normalize_database_url(raw: str | None) -> str | None:
    if not raw:
        return None
    url = raw.strip()
    if not url:
        return None
    # Render/Heroku sometimes provide postgres:// instead of postgresql://
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    return url


def _split_csv(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class AppConfig:
    environment: str
    is_production: bool
    database_url: Optional[str]
    is_postgres: bool
    sqlite_db_path: Path
    backup_dir: Path
    upload_dir: Path
    secret_key: str
    owner_email: Optional[str]
    owner_username: str
    owner_password_hash: Optional[str]
    allow_initial_setup: bool
    session_ttl_hours: int
    cookie_name: str
    cookie_domain: Optional[str]
    frontend_url: Optional[str]
    cors_origins: tuple[str, ...]
    login_max_attempts: int
    login_window_seconds: int
    s3_endpoint_url: Optional[str]
    s3_region: str
    s3_bucket: Optional[str]
    s3_access_key_id: Optional[str]
    s3_secret_access_key: Optional[str]
    s3_prefix: str

    @property
    def s3_configured(self) -> bool:
        return bool(self.s3_bucket and self.s3_access_key_id and self.s3_secret_access_key)


_DEV_EPHEMERAL_SECRET = os.urandom(32).hex()


def get_config() -> AppConfig:
    base_dir = Path(__file__).resolve().parent.parent
    env = os.environ.get("ENVIRONMENT", "development").strip().lower()
    is_prod = env in ("production", "prod")

    database_url = _normalize_database_url(os.environ.get("DATABASE_URL"))
    is_pg = bool(database_url and database_url.startswith("postgresql://"))

    sqlite_env = os.environ.get("TRACKER_DB_PATH")
    sqlite_path = Path(sqlite_env) if sqlite_env else (base_dir / "data" / "tracker.db")

    backup_env = os.environ.get("TRACKER_BACKUP_DIR")
    backup_dir = Path(backup_env) if backup_env else (base_dir / "backups")

    upload_env = os.environ.get("TRACKER_UPLOAD_DIR")
    upload_dir = Path(upload_env) if upload_env else (base_dir / "uploads")

    secret_key = (os.environ.get("SECRET_KEY") or "").strip()
    if is_prod:
        if len(secret_key) < 32 or "change-me" in secret_key.lower() or "replace" in secret_key.lower():
            raise RuntimeError(
                "SECRET_KEY must be set to a strong random string (>= 32 chars) in production."
            )
    elif not secret_key:
        secret_key = _DEV_EPHEMERAL_SECRET

    owner_email_raw = (os.environ.get("OWNER_EMAIL") or "").strip().lower()
    owner_email = owner_email_raw or None
    owner_username = (os.environ.get("OWNER_USERNAME") or "Aman").strip() or "Aman"
    owner_hash_raw = (os.environ.get("OWNER_PASSWORD_HASH") or "").strip()
    owner_password_hash = owner_hash_raw or None

    allow_setup_env = os.environ.get("ALLOW_INITIAL_SETUP", "false" if is_prod else "true").strip().lower()
    allow_initial_setup = allow_setup_env in ("1", "true", "yes")

    try:
        ttl_hours = max(1, min(720, int(os.environ.get("SESSION_TTL_HOURS", "168"))))
    except ValueError:
        ttl_hours = 168

    frontend_url = (os.environ.get("FRONTEND_URL") or "").strip().rstrip("/") or None
    cors_list = _split_csv(os.environ.get("CORS_ORIGINS"))
    if frontend_url and frontend_url not in cors_list:
        cors_list.append(frontend_url)
    if not is_prod:
        for dev_origin in (
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
        ):
            if dev_origin not in cors_list:
                cors_list.append(dev_origin)

    cookie_domain = (os.environ.get("COOKIE_DOMAIN") or "").strip() or None

    return AppConfig(
        environment=env,
        is_production=is_prod,
        database_url=database_url,
        is_postgres=is_pg,
        sqlite_db_path=sqlite_path,
        backup_dir=backup_dir,
        upload_dir=upload_dir,
        secret_key=secret_key,
        owner_email=owner_email,
        owner_username=owner_username,
        owner_password_hash=owner_password_hash,
        allow_initial_setup=allow_initial_setup,
        session_ttl_hours=ttl_hours,
        cookie_name=(os.environ.get("SESSION_COOKIE_NAME") or "tracker_session").strip() or "tracker_session",
        cookie_domain=cookie_domain,
        frontend_url=frontend_url,
        cors_origins=tuple(cors_list),
        login_max_attempts=max(3, int(os.environ.get("LOGIN_MAX_ATTEMPTS", "5"))),
        login_window_seconds=max(60, int(os.environ.get("LOGIN_WINDOW_SECONDS", "900"))),
        s3_endpoint_url=(os.environ.get("S3_ENDPOINT_URL") or "").strip() or None,
        s3_region=(os.environ.get("S3_REGION") or "auto").strip() or "auto",
        s3_bucket=(os.environ.get("S3_BUCKET") or "").strip() or None,
        s3_access_key_id=(os.environ.get("S3_ACCESS_KEY_ID") or "").strip() or None,
        s3_secret_access_key=(os.environ.get("S3_SECRET_ACCESS_KEY") or "").strip() or None,
        s3_prefix=(os.environ.get("S3_PREFIX") or "tracker-uploads").strip().strip("/"),
    )


def validate_production_config(cfg: AppConfig) -> None:
    if not cfg.is_production:
        return
    if not cfg.is_postgres:
        raise RuntimeError(
            "Production deployment requires a PostgreSQL DATABASE_URL (postgresql://...)."
        )
    if not cfg.cors_origins:
        raise RuntimeError(
            "Production deployment requires FRONTEND_URL or CORS_ORIGINS to be set."
        )

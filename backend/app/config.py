from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional


def _normalize_database_url(raw: str | None) -> str | None:
    if not raw:
        return None
    url = raw.strip()
    if not url:
        return None
    # Cloud providers sometimes pass postgres:// instead of postgresql://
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
    frontend_url: Optional[str]
    cors_origins: tuple[str, ...]
    s3_endpoint_url: Optional[str]
    s3_region: str
    s3_bucket: Optional[str]
    s3_access_key_id: Optional[str]
    s3_secret_access_key: Optional[str]
    s3_prefix: str

    @property
    def s3_configured(self) -> bool:
        return bool(self.s3_bucket and self.s3_access_key_id and self.s3_secret_access_key)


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

    return AppConfig(
        environment=env,
        is_production=is_prod,
        database_url=database_url,
        is_postgres=is_pg,
        sqlite_db_path=sqlite_path,
        backup_dir=backup_dir,
        upload_dir=upload_dir,
        frontend_url=frontend_url,
        cors_origins=tuple(cors_list),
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

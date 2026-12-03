from __future__ import annotations

import hashlib
import secrets
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from .config import get_config
from .database import DBConnection, get_upload_dir
from .time_utils import utc_now_iso

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_MIME_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
    "text/plain": ".txt",
    "text/markdown": ".md",
}


def _s3_client():
    import boto3

    cfg = get_config()
    kwargs: dict[str, Any] = {
        "aws_access_key_id": cfg.s3_access_key_id,
        "aws_secret_access_key": cfg.s3_secret_access_key,
        "region_name": cfg.s3_region,
    }
    if cfg.s3_endpoint_url:
        kwargs["endpoint_url"] = cfg.s3_endpoint_url
    return boto3.client("s3", **kwargs)


def validate_upload(filename: str, content_type: str, data: bytes) -> tuple[str, str]:
    clean_ct = (content_type or "").split(";")[0].strip().lower()
    if clean_ct not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Allowed: PNG, JPEG, WEBP, PDF, TXT, MD.",
        )
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds maximum allowed size of {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
        )
    safe_name = Path(filename or "upload").name[:180]
    return safe_name, clean_ct


def upload_owner_file(
    conn: DBConnection,
    filename: str,
    content_type: str,
    data: bytes,
    category: str = "attachment",
    notes: str = "",
) -> dict[str, Any]:
    cfg = get_config()
    safe_name, clean_ct = validate_upload(filename, content_type, data)
    ext = ALLOWED_MIME_TYPES[clean_ct]
    sha256 = hashlib.sha256(data).hexdigest()
    stored_key = f"{cfg.s3_prefix}/{secrets.token_hex(16)}{ext}"
    now_iso = utc_now_iso()

    if cfg.s3_configured:
        client = _s3_client()
        client.put_object(
            Bucket=cfg.s3_bucket,
            Key=stored_key,
            Body=data,
            ContentType=clean_ct,
        )
        provider = "s3"
    else:
        if cfg.is_production:
            raise HTTPException(
                status_code=503,
                detail=(
                    "Persistent cloud object storage (S3/R2) is not configured. "
                    "Set S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY."
                ),
            )
        upload_dir = get_upload_dir()
        dest = (upload_dir / stored_key).resolve()
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        provider = "local"

    row = conn.execute(
        """
        INSERT INTO uploaded_files (
            original_filename, stored_key, content_type, size_bytes,
            sha256, category, storage_provider, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *
        """,
        (
            safe_name,
            stored_key,
            clean_ct,
            len(data),
            sha256,
            category.strip() or "attachment",
            provider,
            notes.strip(),
            now_iso,
        ),
    ).fetchone()
    return dict(row)


def list_owner_files(conn: DBConnection) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT * FROM uploaded_files ORDER BY created_at DESC"
    ).fetchall()
    return [dict(r) for r in rows]


def download_owner_file(conn: DBConnection, file_id: int) -> tuple[dict[str, Any], bytes]:
    row = conn.execute(
        "SELECT * FROM uploaded_files WHERE id = ?",
        (file_id,),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="File not found")

    cfg = get_config()
    if row["storage_provider"] == "s3":
        if not cfg.s3_configured:
            raise HTTPException(status_code=503, detail="Object storage credentials not configured")
        client = _s3_client()
        obj = client.get_object(Bucket=cfg.s3_bucket, Key=row["stored_key"])
        data = obj["Body"].read()
    else:
        path = (get_upload_dir() / row["stored_key"]).resolve()
        if not path.exists():
            raise HTTPException(status_code=404, detail="Stored file data is missing")
        data = path.read_bytes()

    if hashlib.sha256(data).hexdigest() != row["sha256"]:
        raise HTTPException(status_code=500, detail="File integrity verification failed")

    return dict(row), data


def delete_owner_file(conn: DBConnection, file_id: int) -> None:
    row = conn.execute(
        "SELECT * FROM uploaded_files WHERE id = ?",
        (file_id,),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="File not found")

    cfg = get_config()
    if row["storage_provider"] == "s3" and cfg.s3_configured:
        client = _s3_client()
        client.delete_object(Bucket=cfg.s3_bucket, Key=row["stored_key"])
    elif row["storage_provider"] == "local":
        path = (get_upload_dir() / row["stored_key"]).resolve()
        if path.exists():
            path.unlink(missing_ok=True)

    conn.execute("DELETE FROM uploaded_files WHERE id = ?", (file_id,))

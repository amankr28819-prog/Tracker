from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import timedelta
from typing import Any, Optional

from fastapi import Depends, HTTPException, Request, Response, status

from .config import AppConfig, get_config
from .database import DBConnection, db_session
from .time_utils import parse_iso, utc_now, utc_now_iso

_SCRYPT_N = 16384
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_DKLEN = 32


def hash_password(password: str) -> str:
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_SCRYPT_DKLEN,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    dig_b64 = base64.b64encode(digest).decode("ascii")
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${salt_b64}${dig_b64}"


def verify_password(password: str, encoded_hash: str) -> bool:
    if not encoded_hash or not password:
        return False
    parts = encoded_hash.split("$")
    try:
        if parts[0] == "scrypt" and len(parts) == 6:
            n = int(parts[1])
            r = int(parts[2])
            p = int(parts[3])
            salt = base64.b64decode(parts[4].encode("ascii"))
            expected = base64.b64decode(parts[5].encode("ascii"))
            derived = hashlib.scrypt(
                password.encode("utf-8"),
                salt=salt,
                n=n,
                r=r,
                p=p,
                dklen=len(expected),
            )
            return hmac.compare_digest(derived, expected)
        if parts[0] == "pbkdf2_sha256" and len(parts) == 4:
            iterations = int(parts[1])
            salt = base64.b64decode(parts[2].encode("ascii"))
            expected = base64.b64decode(parts[3].encode("ascii"))
            derived = hashlib.pbkdf2_hmac(
                "sha256",
                password.encode("utf-8"),
                salt,
                iterations,
                dklen=len(expected),
            )
            return hmac.compare_digest(derived, expected)
    except Exception:
        return False
    return False


def _hash_session_token(raw_token: str, secret_key: str) -> str:
    return hmac.new(
        secret_key.encode("utf-8"),
        raw_token.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return "unknown"


def get_owner_row(conn: DBConnection) -> Optional[Any]:
    return conn.execute("SELECT * FROM owner_accounts WHERE id = 1").fetchone()


def has_owner_configured(conn: DBConnection) -> bool:
    return get_owner_row(conn) is not None


def check_login_rate_limit(conn: DBConnection, ip_address: str, cfg: AppConfig) -> None:
    row = conn.execute(
        "SELECT * FROM login_attempts WHERE ip_address = ?",
        (ip_address,),
    ).fetchone()
    if not row:
        return

    now = utc_now()
    locked_until = row["locked_until"]
    if locked_until:
        lock_dt = parse_iso(locked_until)
        if lock_dt > now:
            retry_after = max(1, int((lock_dt - now).total_seconds()))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed login attempts. Try again in {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )


def record_failed_login(conn: DBConnection, ip_address: str, cfg: AppConfig) -> None:
    now = utc_now()
    now_iso = now.isoformat()
    row = conn.execute(
        "SELECT * FROM login_attempts WHERE ip_address = ?",
        (ip_address,),
    ).fetchone()

    if not row:
        conn.execute(
            """
            INSERT INTO login_attempts (ip_address, failed_count, window_start, locked_until)
            VALUES (?, 1, ?, NULL)
            """,
            (ip_address, now_iso),
        )
        return

    window_start = parse_iso(row["window_start"])
    if (now - window_start).total_seconds() > cfg.login_window_seconds:
        conn.execute(
            """
            UPDATE login_attempts
            SET failed_count = 1, window_start = ?, locked_until = NULL
            WHERE ip_address = ?
            """,
            (now_iso, ip_address),
        )
        return

    new_count = int(row["failed_count"]) + 1
    locked_until = None
    if new_count >= cfg.login_max_attempts:
        locked_until = (now + timedelta(seconds=cfg.login_window_seconds)).isoformat()

    conn.execute(
        """
        UPDATE login_attempts
        SET failed_count = ?, locked_until = ?
        WHERE ip_address = ?
        """,
        (new_count, locked_until, ip_address),
    )


def clear_failed_logins(conn: DBConnection, ip_address: str) -> None:
    conn.execute("DELETE FROM login_attempts WHERE ip_address = ?", (ip_address,))


def create_owner_account_once(
    conn: DBConnection, email: str, username: str, password: str
) -> dict[str, Any]:
    """One-time owner provisioning. Fails if owner already exists."""
    if has_owner_configured(conn):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner account already exists. Public registration is disabled.",
        )

    clean_email = email.strip().lower()
    if "@" not in clean_email or len(clean_email) < 5:
        raise HTTPException(status_code=400, detail="Valid owner email is required.")
    try:
        pw_hash = hash_password(password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    clean_user = username.strip() or "Aman"
    now_iso = utc_now_iso()
    conn.execute(
        """
        INSERT INTO owner_accounts (id, email, username, password_hash, created_at, updated_at, last_login_at)
        VALUES (1, ?, ?, ?, ?, ?, NULL)
        """,
        (clean_email, clean_user, pw_hash, now_iso, now_iso),
    )
    conn.execute("UPDATE settings SET user_name = ? WHERE id = 1", (clean_user,))
    return {"id": 1, "email": clean_email, "username": clean_user}


def issue_session_cookie(
    response: Response, raw_token: str, cfg: AppConfig, request: Request
) -> None:
    is_https = (
        cfg.is_production
        or request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    )
    samesite_mode = "none" if (cfg.is_production or is_https) else "lax"
    kwargs: dict[str, Any] = {
        "key": cfg.cookie_name,
        "value": raw_token,
        "httponly": True,
        "secure": is_https,
        "samesite": samesite_mode,
        "max_age": cfg.session_ttl_hours * 3600,
        "path": "/",
    }
    if cfg.cookie_domain:
        kwargs["domain"] = cfg.cookie_domain
    response.set_cookie(**kwargs)


def clear_session_cookie(response: Response, cfg: AppConfig, request: Request) -> None:
    is_https = (
        cfg.is_production
        or request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    )
    samesite_mode = "none" if (cfg.is_production or is_https) else "lax"
    kwargs: dict[str, Any] = {
        "key": cfg.cookie_name,
        "path": "/",
        "httponly": True,
        "secure": is_https,
        "samesite": samesite_mode,
    }
    if cfg.cookie_domain:
        kwargs["domain"] = cfg.cookie_domain
    response.delete_cookie(**kwargs)


def authenticate_and_create_session(
    conn: DBConnection,
    identifier: str,
    password: str,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    cfg = get_config()
    ip_address = get_client_ip(request)
    check_login_rate_limit(conn, ip_address, cfg)

    owner = get_owner_row(conn)
    if not owner:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Owner account is not configured yet. Complete one-time owner setup first.",
        )

    ident = identifier.strip().lower()
    email_match = hmac.compare_digest(ident, owner["email"].strip().lower())
    user_match = hmac.compare_digest(ident, owner["username"].strip().lower())
    pw_valid = verify_password(password, owner["password_hash"])

    if not ((email_match or user_match) and pw_valid):
        record_failed_login(conn, ip_address, cfg)
        conn.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password.",
        )

    clear_failed_logins(conn, ip_address)

    now = utc_now()
    now_iso = now.isoformat()
    expires_at = (now + timedelta(hours=cfg.session_ttl_hours)).isoformat()
    raw_token = secrets.token_urlsafe(36)
    session_hash = _hash_session_token(raw_token, cfg.secret_key)
    csrf_token = secrets.token_urlsafe(24)
    user_agent = (request.headers.get("user-agent") or "")[:240]

    # Prune expired sessions opportunistically
    conn.execute("DELETE FROM auth_sessions WHERE expires_at <= ?", (now_iso,))
    conn.execute(
        """
        INSERT INTO auth_sessions (
            session_id_hash, owner_id, csrf_token, user_agent, ip_address,
            created_at, expires_at, last_seen_at, revoked_at
        ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, NULL)
        """,
        (session_hash, csrf_token, user_agent, ip_address, now_iso, expires_at, now_iso),
    )
    conn.execute(
        "UPDATE owner_accounts SET last_login_at = ? WHERE id = 1",
        (now_iso,),
    )

    issue_session_cookie(response, raw_token, cfg, request)

    return {
        "authenticated": True,
        "owner": {
            "id": int(owner["id"]),
            "email": owner["email"],
            "username": owner["username"],
        },
        "csrf_token": csrf_token,
        "expires_at": expires_at,
    }


def resolve_session_from_request(
    conn: DBConnection, request: Request
) -> Optional[dict[str, Any]]:
    cfg = get_config()
    raw_token = request.cookies.get(cfg.cookie_name)
    if not raw_token:
        return None

    session_hash = _hash_session_token(raw_token, cfg.secret_key)
    row = conn.execute(
        """
        SELECT s.*, o.email, o.username
        FROM auth_sessions s
        JOIN owner_accounts o ON o.id = s.owner_id
        WHERE s.session_id_hash = ?
        """,
        (session_hash,),
    ).fetchone()
    if not row:
        return None
    if row["revoked_at"] is not None:
        return None

    now = utc_now()
    if parse_iso(row["expires_at"]) <= now:
        conn.execute(
            "UPDATE auth_sessions SET revoked_at = ? WHERE id = ?",
            (now.isoformat(), row["id"]),
        )
        return None

    conn.execute(
        "UPDATE auth_sessions SET last_seen_at = ? WHERE id = ?",
        (now.isoformat(), row["id"]),
    )
    return dict(row)


def require_owner(request: Request, response: Response) -> dict[str, Any]:
    cfg = get_config()
    with db_session() as conn:
        sess = resolve_session_from_request(conn, request)
        if not sess:
            clear_session_cookie(response, cfg, request)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required. Please sign in.",
            )

        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            sent_csrf = request.headers.get("x-csrf-token") or ""
            if not sent_csrf or not hmac.compare_digest(sent_csrf, sess["csrf_token"]):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Invalid or missing CSRF token.",
                )

        return {
            "owner_id": int(sess["owner_id"]),
            "email": sess["email"],
            "username": sess["username"],
            "session_id": int(sess["id"]),
            "csrf_token": sess["csrf_token"],
            "expires_at": sess["expires_at"],
        }


def revoke_current_session(request: Request, response: Response) -> None:
    cfg = get_config()
    raw_token = request.cookies.get(cfg.cookie_name)
    if raw_token:
        session_hash = _hash_session_token(raw_token, cfg.secret_key)
        with db_session() as conn:
            conn.execute(
                "UPDATE auth_sessions SET revoked_at = ? WHERE session_id_hash = ?",
                (utc_now_iso(), session_hash),
            )
    clear_session_cookie(response, cfg, request)

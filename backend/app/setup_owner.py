"""One-time owner setup CLI for Tracker.

Generates a secure scrypt password hash for deployment env vars (`OWNER_EMAIL`,
`OWNER_PASSWORD_HASH`, `SECRET_KEY`) and optionally stores the single owner account
in the configured database (`DATABASE_URL` or local SQLite).
"""

from __future__ import annotations

import argparse
import getpass
import secrets

from .auth import create_owner_account_once, hash_password, has_owner_configured
from .database import db_session, init_db
from .time_utils import utc_now_iso


def main() -> None:
    parser = argparse.ArgumentParser(description="Configure Tracker single owner account.")
    parser.add_argument("--email", help="Owner login email")
    parser.add_argument("--username", default="Aman", help="Owner username/display name")
    parser.add_argument(
        "--hash-only",
        action="store_true",
        help="Only output hashed credentials and SECRET_KEY for Render/env setup without modifying DB.",
    )
    parser.add_argument(
        "--update-password",
        action="store_true",
        help="Update the password/email on the existing single owner (id=1).",
    )
    args = parser.parse_args()

    email = (args.email or input("Owner email: ")).strip().lower()
    if "@" not in email:
        raise SystemExit("Error: please enter a valid email address.")

    password = getpass.getpass("Owner password (min 8 chars): ")
    confirm = getpass.getpass("Confirm password: ")
    if password != confirm:
        raise SystemExit("Error: passwords do not match.")

    pw_hash = hash_password(password)
    secret_key = secrets.token_urlsafe(48)

    if not args.hash_only:
        init_db()
        with db_session() as conn:
            if has_owner_configured(conn):
                if not args.update_password:
                    raise SystemExit(
                        "Owner account already exists. Re-run with --update-password to rotate password, "
                        "or --hash-only to print deployment environment variables."
                    )
                conn.execute(
                    """
                    UPDATE owner_accounts
                    SET email = ?, username = ?, password_hash = ?, updated_at = ?
                    WHERE id = 1
                    """,
                    (email, args.username.strip() or "Aman", pw_hash, utc_now_iso()),
                )
                print("Updated existing single owner account (id=1) in database.")
            else:
                create_owner_account_once(conn, email, args.username, password)
                print("Created single owner account (id=1) in database.")

    print("\n--- Deployment Environment Variables (Render) ---")
    print(f"OWNER_EMAIL={email}")
    print(f"OWNER_USERNAME={args.username.strip() or 'Aman'}")
    print(f"OWNER_PASSWORD_HASH={pw_hash}")
    print(f"SECRET_KEY={secret_key}")
    print("ALLOW_INITIAL_SETUP=false")


if __name__ == "__main__":
    main()

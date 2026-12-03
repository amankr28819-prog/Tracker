"""Safe SQLite-to-PostgreSQL migration and verification utility for Tracker.

Preserves all existing SQLite study data and verifies row counts, total study
duration, coin calculation totals, journal entries, and historical daily records.

Usage:
    # Dry-run inspection of existing SQLite database:
    python -m app.migrate_sqlite_to_postgres --dry-run

    # Live migration into PostgreSQL:
    python -m app.migrate_sqlite_to_postgres --sqlite-path data/tracker.db --postgres-url "$DATABASE_URL"
"""

from __future__ import annotations

import argparse
import json
import os
import sqlite3
from pathlib import Path
from typing import Any

from .config import _normalize_database_url
from .database import (
    DEFAULT_DB_PATH,
    DBConnection,
    _build_indexes_sql,
    build_schema_sql,
)

MIGRATION_TABLES = [
    "owner_accounts",
    "settings",
    "semester_periods",
    "subjects",
    "revision_topics",
    "daily_summaries",
    "daily_tasks",
    "dsa_questions",
    "dsa_revision_history",
    "backlog_items",
    "timer_state",
    "study_sessions",
    "dl_course_progress",
    "manual_study_entries",
    "study_journal_entries",
    "coin_transactions",
    "uploaded_files",
    "backup_records",
    "schema_migrations",
]

SERIAL_ID_TABLES = [
    "semester_periods",
    "revision_topics",
    "daily_tasks",
    "dsa_questions",
    "dsa_revision_history",
    "backlog_items",
    "study_sessions",
    "dl_course_progress",
    "manual_study_entries",
    "study_journal_entries",
    "coin_transactions",
    "uploaded_files",
    "backup_records",
]


def inspect_sqlite_source(sqlite_path: Path) -> dict[str, Any]:
    if not sqlite_path.exists():
        raise FileNotFoundError(f"SQLite database not found: {sqlite_path}")

    conn = sqlite3.connect(str(sqlite_path))
    conn.row_factory = sqlite3.Row
    try:
        existing_tables = {
            r[0]
            for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()
        }
        counts: dict[str, int] = {}
        for t in MIGRATION_TABLES:
            if t in existing_tables:
                counts[t] = int(conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0])
            else:
                counts[t] = 0

        sess_sec = (
            int(
                conn.execute(
                    "SELECT COALESCE(SUM(duration_seconds), 0) FROM study_sessions"
                ).fetchone()[0]
            )
            if "study_sessions" in existing_tables
            else 0
        )
        manual_min = (
            int(
                conn.execute(
                    "SELECT COALESCE(SUM(duration_minutes), 0) FROM manual_study_entries"
                ).fetchone()[0]
            )
            if "manual_study_entries" in existing_tables
            else 0
        )
        total_eligible_minutes = (sess_sec // 60) + manual_min
        derived_coins = total_eligible_minutes // 60

        return {
            "sqlite_path": str(sqlite_path),
            "existing_tables": sorted(existing_tables),
            "table_counts": counts,
            "study_sessions_seconds": sess_sec,
            "manual_study_minutes": manual_min,
            "total_eligible_minutes": total_eligible_minutes,
            "derived_coins": derived_coins,
            "journal_entries": counts.get("study_journal_entries", 0),
            "daily_summaries": counts.get("daily_summaries", 0),
        }
    finally:
        conn.close()


def migrate_sqlite_to_postgres(
    sqlite_path: Path,
    postgres_url: str,
    overwrite: bool = False,
) -> dict[str, Any]:
    import psycopg
    from psycopg.rows import dict_row

    normalized_url = _normalize_database_url(postgres_url)
    if not normalized_url or not normalized_url.startswith("postgresql://"):
        raise ValueError("A valid postgresql:// DATABASE_URL is required for live migration.")

    source_summary = inspect_sqlite_source(sqlite_path)
    src_conn = sqlite3.connect(str(sqlite_path))
    src_conn.row_factory = sqlite3.Row

    pg_raw = psycopg.connect(normalized_url, row_factory=dict_row, autocommit=False)
    pg_conn = DBConnection(pg_raw, "postgres")

    try:
        pg_conn.executescript(build_schema_sql("postgres"))
        pg_conn.executescript(_build_indexes_sql())

        if overwrite:
            for t in reversed(MIGRATION_TABLES):
                pg_conn.execute(f"DELETE FROM {t}")

        src_tables = set(source_summary["existing_tables"])
        migrated_counts: dict[str, int] = {}

        for table in MIGRATION_TABLES:
            if table not in src_tables:
                migrated_counts[table] = int(
                    pg_conn.execute(f"SELECT COUNT(*) AS cnt FROM {table}").fetchone()["cnt"]
                )
                continue

            pg_cols = {
                r["column_name"]
                for r in pg_conn.execute(
                    """
                    SELECT column_name FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = ?
                    """,
                    (table,),
                ).fetchall()
            }
            rows = src_conn.execute(f"SELECT * FROM {table}").fetchall()
            if rows:
                common_cols = [c for c in rows[0].keys() if c in pg_cols]
                col_list = ", ".join(common_cols)
                placeholders = ", ".join("?" for _ in common_cols)
                sql = f"INSERT INTO {table} ({col_list}) VALUES ({placeholders}) ON CONFLICT DO NOTHING"
                for r in rows:
                    pg_conn.execute(sql, tuple(r[c] for c in common_cols))

            migrated_counts[table] = int(
                pg_conn.execute(f"SELECT COUNT(*) AS cnt FROM {table}").fetchone()["cnt"]
            )

        for table in SERIAL_ID_TABLES:
            pg_conn.execute(
                f"""
                SELECT setval(
                    pg_get_serial_sequence('{table}', 'id'),
                    COALESCE((SELECT MAX(id) FROM {table}), 1),
                    (SELECT MAX(id) IS NOT NULL FROM {table})
                )
                """
            )

        pg_sess_sec = int(
            pg_conn.execute(
                "SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions"
            ).fetchone()["sec"]
        )
        pg_manual_min = int(
            pg_conn.execute(
                "SELECT COALESCE(SUM(duration_minutes), 0) AS mins FROM manual_study_entries"
            ).fetchone()["mins"]
        )
        pg_eligible_min = (pg_sess_sec // 60) + pg_manual_min
        pg_coins = pg_eligible_min // 60

        verification = {
            "row_counts_match": all(
                migrated_counts[t] >= source_summary["table_counts"][t]
                for t in MIGRATION_TABLES
            ),
            "study_sessions_seconds_match": pg_sess_sec == source_summary["study_sessions_seconds"],
            "manual_study_minutes_match": pg_manual_min == source_summary["manual_study_minutes"],
            "coins_match": pg_coins == source_summary["derived_coins"],
            "journal_entries_match": (
                migrated_counts["study_journal_entries"]
                >= source_summary["journal_entries"]
            ),
            "daily_summaries_match": (
                migrated_counts["daily_summaries"]
                >= source_summary["daily_summaries"]
            ),
        }

        if not all(verification.values()):
            raise RuntimeError(f"Migration verification failed: {verification}")

        pg_conn.commit()
        return {
            "mode": "live",
            "status": "verified",
            "source": source_summary,
            "target_counts": migrated_counts,
            "target_study_sessions_seconds": pg_sess_sec,
            "target_manual_study_minutes": pg_manual_min,
            "target_derived_coins": pg_coins,
            "verification": verification,
        }
    except Exception:
        pg_conn.rollback()
        raise
    finally:
        src_conn.close()
        pg_conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate Tracker SQLite DB to PostgreSQL.")
    parser.add_argument(
        "--sqlite-path",
        default=str(os.environ.get("TRACKER_DB_PATH") or DEFAULT_DB_PATH),
        help="Path to existing SQLite tracker.db",
    )
    parser.add_argument(
        "--postgres-url",
        default=os.environ.get("DATABASE_URL") or "",
        help="Target PostgreSQL connection URL",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Clear destination study tables before importing SQLite rows",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Inspect source SQLite database and emit pre-migration verification summary without writing to PostgreSQL",
    )
    parser.add_argument(
        "--report-out",
        default="",
        help="Optional path to save JSON migration report",
    )
    args = parser.parse_args()

    sqlite_path = Path(args.sqlite_path)
    if args.dry_run:
        report = {
            "mode": "dry-run",
            "status": "ready",
            "source": inspect_sqlite_source(sqlite_path),
        }
    else:
        if not args.postgres_url:
            raise SystemExit("Error: pass --postgres-url or set DATABASE_URL (or use --dry-run).")
        report = migrate_sqlite_to_postgres(
            sqlite_path, args.postgres_url, overwrite=args.overwrite
        )

    output = json.dumps(report, indent=2)
    print(output)
    if args.report_out:
        Path(args.report_out).write_text(output, encoding="utf-8")


if __name__ == "__main__":
    main()

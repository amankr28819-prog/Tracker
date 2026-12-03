from __future__ import annotations

import os
import re
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Sequence

from .config import get_config, validate_production_config
from .time_utils import DEFAULT_START_DATE, DEFAULT_TIMEZONE, local_today_str, utc_now_iso

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "tracker.db"
DEFAULT_BACKUP_DIR = BASE_DIR / "backups"
DEFAULT_SEMESTER_START_DATE = "2027-01-08"

_INSERT_OR_IGNORE_RE = re.compile(r"^\s*INSERT\s+OR\s+IGNORE\s+INTO\b", re.IGNORECASE)


def get_db_path() -> Path:
    env_path = os.environ.get("TRACKER_DB_PATH")
    if env_path:
        return Path(env_path)
    return get_config().sqlite_db_path


def get_backup_dir() -> Path:
    env_dir = os.environ.get("TRACKER_BACKUP_DIR")
    if env_dir:
        return Path(env_dir)
    return get_config().backup_dir


def get_upload_dir() -> Path:
    env_dir = os.environ.get("TRACKER_UPLOAD_DIR")
    if env_dir:
        return Path(env_dir)
    return get_config().upload_dir


def translate_sql_for_postgres(sql: str, has_params: bool = True) -> str:
    """Translate SQLite-style `?` placeholders and `INSERT OR IGNORE` to PostgreSQL."""
    had_or_ignore = bool(_INSERT_OR_IGNORE_RE.match(sql))
    if had_or_ignore:
        sql = _INSERT_OR_IGNORE_RE.sub("INSERT INTO", sql, count=1)

    out: list[str] = []
    in_single = False
    i = 0
    n = len(sql)
    while i < n:
        ch = sql[i]
        if ch == "'":
            out.append(ch)
            if in_single and i + 1 < n and sql[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_single = not in_single
        elif not in_single and ch == "?":
            out.append("%s")
        elif ch == "%" and has_params:
            out.append("%%")
        else:
            out.append(ch)
        i += 1

    translated = "".join(out)
    if had_or_ignore and "on conflict" not in translated.lower():
        stripped = translated.rstrip()
        if stripped.endswith(";"):
            translated = f"{stripped[:-1]} ON CONFLICT DO NOTHING;"
        else:
            translated = f"{stripped} ON CONFLICT DO NOTHING"
    return translated


class DBConnection:
    """Thin database wrapper providing uniform API over sqlite3 and psycopg."""

    def __init__(self, raw_conn: Any, dialect: str) -> None:
        self.raw_conn = raw_conn
        self.dialect = dialect

    @property
    def is_postgres(self) -> bool:
        return self.dialect == "postgres"

    @property
    def is_sqlite(self) -> bool:
        return self.dialect == "sqlite"

    def execute(self, sql: str, params: Sequence[Any] = ()) -> Any:
        if self.is_postgres:
            has_params = bool(params)
            pg_sql = translate_sql_for_postgres(sql, has_params=has_params)
            return self.raw_conn.execute(pg_sql, tuple(params) if has_params else None)
        return self.raw_conn.execute(sql, params)

    def executescript(self, sql: str) -> None:
        if self.is_postgres:
            statements = [s.strip() for s in sql.split(";") if s.strip()]
            for stmt in statements:
                self.raw_conn.execute(stmt)
            return
        self.raw_conn.executescript(sql)

    def lock_timer_rows(self) -> None:
        """Prevent two devices/requests from mutating timers concurrently."""
        if self.is_postgres:
            self.raw_conn.execute("SELECT timer_key FROM timer_state FOR UPDATE")

    def commit(self) -> None:
        self.raw_conn.commit()

    def rollback(self) -> None:
        self.raw_conn.rollback()

    def close(self) -> None:
        self.raw_conn.close()


def get_connection() -> DBConnection:
    cfg = get_config()
    if cfg.is_postgres:
        import psycopg
        from psycopg.rows import dict_row

        raw = psycopg.connect(cfg.database_url, row_factory=dict_row, autocommit=False)
        return DBConnection(raw, "postgres")

    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    raw = sqlite3.connect(str(db_path), timeout=30.0, check_same_thread=False)
    raw.row_factory = sqlite3.Row
    raw.execute("PRAGMA foreign_keys = ON;")
    raw.execute("PRAGMA journal_mode = WAL;")
    return DBConnection(raw, "sqlite")


@contextmanager
def db_session() -> Iterator[DBConnection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


DEFAULT_SUBJECTS = [
    ("dsa", "Data Structures & Algorithms", "DSA", 150, 1, 1),
    ("deep_learning", "Deep Learning", "Deep Learning", 90, 1, 2),
    ("advanced_ml", "Advanced Machine Learning", "Advanced ML", 45, 1, 3),
    ("sql", "SQL", "SQL", 90, 1, 4),
    ("english", "English Speaking", "English", 30, 1, 5),
]

DEFAULT_TOPICS = [
    "Arrays",
    "Strings",
    "Binary Search",
    "Sorting",
    "Recursion",
    "Linked Lists",
    "Stack",
    "Queue",
    "Trees",
    "BST",
    "Graphs",
    "Dynamic Programming",
    "Greedy",
    "Heaps",
    "Hashing",
    "Sliding Window",
    "Two Pointers",
    "Backtracking",
]

DEFAULT_TIMERS = [
    ("dsa", "dsa", None, None, "DSA Study Timer"),
    ("dsa_q1", "dsa", "dsa_q1", None, "New DSA Question 1"),
    ("dsa_q2", "dsa", "dsa_q2", None, "New DSA Question 2"),
    ("dsa_q3", "dsa", "dsa_q3", None, "New DSA Question 3"),
    ("dsa_q4", "dsa", "dsa_q4", None, "New DSA Question 4"),
    ("dsa_revision", "dsa", "dsa_revision", None, "DSA Revision"),
    ("dl_s1", "deep_learning", "dl_s1", None, "Deep Learning Session 1"),
    ("dl_s2", "deep_learning", "dl_s2", None, "Deep Learning Session 2"),
    ("advanced_ml", "advanced_ml", "aml_s1", None, "Advanced ML Session"),
    ("sql_s1", "sql", "sql_s1", None, "SQL Session 1"),
    ("sql_s2", "sql", "sql_s2", None, "SQL Session 2"),
    ("english", "english", "eng_s1", None, "English Speaking Practice"),
]


def _ensure_column(conn: DBConnection, table: str, column: str, definition: str) -> None:
    if conn.is_postgres:
        row = conn.execute(
            """
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = ? AND column_name = ?
            """,
            (table, column),
        ).fetchone()
        if not row:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
        return

    cols = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def build_schema_sql(dialect: str) -> str:
    pk_auto = "SERIAL PRIMARY KEY" if dialect == "postgres" else "INTEGER PRIMARY KEY AUTOINCREMENT"
    bigint_type = "BIGINT" if dialect == "postgres" else "INTEGER"

    return f"""
        CREATE TABLE IF NOT EXISTS idempotency_keys (
            key TEXT PRIMARY KEY,
            endpoint TEXT NOT NULL,
            response_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            user_name TEXT NOT NULL DEFAULT 'Aman',
            semester_start_date TEXT DEFAULT '2027-01-08',
            start_date TEXT NOT NULL DEFAULT '2026-12-03',
            daily_target_minutes INTEGER NOT NULL DEFAULT 405,
            auto_sync_daily_target INTEGER NOT NULL DEFAULT 1,
            dsa_new_question_minutes INTEGER NOT NULL DEFAULT 25,
            dsa_revision_minutes INTEGER NOT NULL DEFAULT 50,
            streak_min_minutes INTEGER NOT NULL DEFAULT 60,
            weekly_consistency_min_minutes INTEGER NOT NULL DEFAULT 60,
            score_min_minutes INTEGER NOT NULL DEFAULT 60,
            timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
            theme TEXT NOT NULL DEFAULT 'dark',
            daily_reminder_enabled INTEGER NOT NULL DEFAULT 0,
            daily_reminder_time TEXT NOT NULL DEFAULT '20:00',
            sql_auto_disable_after_10_days INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS semester_periods (
            id {pk_auto},
            period_key TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS subjects (
            key TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            short_name TEXT NOT NULL,
            daily_target_minutes INTEGER NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS revision_topics (
            id {pk_auto},
            name TEXT NOT NULL UNIQUE,
            active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS daily_summaries (
            date TEXT PRIMARY KEY,
            revision_topic TEXT,
            daily_target_minutes INTEGER NOT NULL,
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS daily_tasks (
            id {pk_auto},
            date TEXT NOT NULL,
            task_key TEXT NOT NULL,
            subject_key TEXT NOT NULL,
            title TEXT NOT NULL,
            task_type TEXT NOT NULL,
            target_minutes INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            completion_mode TEXT,
            credited_seconds INTEGER NOT NULL DEFAULT 0,
            completed_at TEXT,
            notes TEXT NOT NULL DEFAULT '',
            sort_order INTEGER NOT NULL DEFAULT 0,
            UNIQUE(date, task_key)
        );

        CREATE TABLE IF NOT EXISTS dsa_questions (
            id {pk_auto},
            task_id INTEGER NOT NULL UNIQUE REFERENCES daily_tasks(id) ON DELETE CASCADE,
            date TEXT NOT NULL,
            is_revision INTEGER NOT NULL DEFAULT 0,
            topic TEXT NOT NULL DEFAULT '',
            question_name TEXT NOT NULL DEFAULT '',
            leetcode_number TEXT NOT NULL DEFAULT '',
            leetcode_url TEXT NOT NULL DEFAULT '',
            difficulty TEXT NOT NULL DEFAULT '',
            time_spent_minutes INTEGER NOT NULL DEFAULT 0,
            notes TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS dsa_revision_history (
            id {pk_auto},
            revision_date TEXT NOT NULL UNIQUE,
            topic TEXT NOT NULL,
            question_name TEXT NOT NULL DEFAULT '',
            leetcode_number TEXT NOT NULL DEFAULT '',
            leetcode_url TEXT NOT NULL DEFAULT '',
            difficulty TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS backlog_items (
            id {pk_auto},
            origin_task_id INTEGER NOT NULL UNIQUE REFERENCES daily_tasks(id) ON DELETE CASCADE,
            origin_date TEXT NOT NULL,
            subject_key TEXT NOT NULL,
            task_title TEXT NOT NULL,
            original_target_minutes INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            carry_forward_count INTEGER NOT NULL DEFAULT 0,
            completion_mode TEXT,
            credited_seconds INTEGER NOT NULL DEFAULT 0,
            resolved_date TEXT,
            resolved_at TEXT,
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS timer_state (
            timer_key TEXT PRIMARY KEY,
            subject_key TEXT NOT NULL,
            task_key TEXT,
            backlog_item_id INTEGER REFERENCES backlog_items(id) ON DELETE CASCADE,
            label TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'idle',
            started_at TEXT,
            accumulated_seconds INTEGER NOT NULL DEFAULT 0,
            active_date TEXT,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS study_sessions (
            id {pk_auto},
            subject_key TEXT NOT NULL,
            timer_key TEXT NOT NULL,
            task_id INTEGER REFERENCES daily_tasks(id) ON DELETE CASCADE,
            backlog_item_id INTEGER REFERENCES backlog_items(id) ON DELETE CASCADE,
            source TEXT NOT NULL DEFAULT 'stopwatch',
            study_date TEXT NOT NULL,
            started_at TEXT NOT NULL,
            ended_at TEXT NOT NULL,
            duration_seconds INTEGER NOT NULL,
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS dl_course_progress (
            id {pk_auto},
            video_number INTEGER NOT NULL,
            video_title TEXT NOT NULL DEFAULT '',
            completion_date TEXT NOT NULL,
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS manual_study_entries (
            id {pk_auto},
            study_date TEXT NOT NULL,
            subject_key TEXT NOT NULL,
            duration_minutes INTEGER NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS study_journal_entries (
            id {pk_auto},
            entry_date TEXT NOT NULL,
            studied_text TEXT NOT NULL DEFAULT '',
            understood_text TEXT NOT NULL DEFAULT '',
            difficult_text TEXT NOT NULL DEFAULT '',
            revise_text TEXT NOT NULL DEFAULT '',
            improve_text TEXT NOT NULL DEFAULT '',
            general_notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS coin_transactions (
            id {pk_auto},
            event_date TEXT NOT NULL,
            delta_coins INTEGER NOT NULL,
            balance_after INTEGER NOT NULL,
            delta_minutes INTEGER NOT NULL,
            eligible_minutes_after INTEGER NOT NULL,
            reason TEXT NOT NULL,
            reference_type TEXT NOT NULL DEFAULT '',
            reference_id TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS uploaded_files (
            id {pk_auto},
            original_filename TEXT NOT NULL,
            stored_key TEXT NOT NULL UNIQUE,
            content_type TEXT NOT NULL,
            size_bytes {bigint_type} NOT NULL,
            sha256 TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'attachment',
            storage_provider TEXT NOT NULL DEFAULT 'local',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS backup_records (
            id {pk_auto},
            filename TEXT NOT NULL UNIQUE,
            backup_type TEXT NOT NULL DEFAULT 'manual',
            size_bytes {bigint_type} NOT NULL DEFAULT 0,
            storage_provider TEXT NOT NULL DEFAULT 'local',
            checksum_sha256 TEXT NOT NULL DEFAULT '',
            payload_json TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS schema_migrations (
            key TEXT PRIMARY KEY,
            applied_at TEXT NOT NULL
        );
    """


def _build_indexes_sql() -> str:
    return """
        CREATE INDEX IF NOT EXISTS idx_daily_tasks_date ON daily_tasks(date);
        CREATE INDEX IF NOT EXISTS idx_study_sessions_date ON study_sessions(study_date);
        CREATE INDEX IF NOT EXISTS idx_study_sessions_task_id ON study_sessions(task_id);
        CREATE INDEX IF NOT EXISTS idx_study_sessions_backlog_id ON study_sessions(backlog_item_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_quick_task
            ON study_sessions(task_id) WHERE task_id IS NOT NULL AND source = 'quick';
        CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_quick_backlog
            ON study_sessions(backlog_item_id) WHERE backlog_item_id IS NOT NULL AND source = 'quick';
        CREATE INDEX IF NOT EXISTS idx_backlog_status ON backlog_items(status);
        CREATE INDEX IF NOT EXISTS idx_dsa_questions_date ON dsa_questions(date);
        CREATE INDEX IF NOT EXISTS idx_manual_study_date ON manual_study_entries(study_date);
        CREATE INDEX IF NOT EXISTS idx_journal_entry_date ON study_journal_entries(entry_date);
        CREATE INDEX IF NOT EXISTS idx_coin_tx_created ON coin_transactions(created_at);
    """


def init_db() -> None:
    cfg = get_config()
    validate_production_config(cfg)

    with db_session() as conn:
        conn.executescript(build_schema_sql(conn.dialect))

        # Safe non-destructive column migrations for existing databases
        _ensure_column(conn, "settings", "dsa_new_question_minutes", "INTEGER NOT NULL DEFAULT 25")
        _ensure_column(conn, "settings", "dsa_revision_minutes", "INTEGER NOT NULL DEFAULT 50")
        _ensure_column(conn, "settings", "weekly_consistency_min_minutes", "INTEGER NOT NULL DEFAULT 60")
        _ensure_column(conn, "settings", "score_min_minutes", "INTEGER NOT NULL DEFAULT 60")
        _ensure_column(conn, "daily_tasks", "completion_mode", "TEXT")
        _ensure_column(conn, "daily_tasks", "credited_seconds", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "dsa_questions", "leetcode_number", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "backlog_items", "carry_forward_count", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "backlog_items", "completion_mode", "TEXT")
        _ensure_column(conn, "backlog_items", "credited_seconds", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(
            conn,
            "timer_state",
            "backlog_item_id",
            "INTEGER REFERENCES backlog_items(id) ON DELETE CASCADE",
        )
        _ensure_column(
            conn,
            "study_sessions",
            "task_id",
            "INTEGER REFERENCES daily_tasks(id) ON DELETE CASCADE",
        )
        _ensure_column(
            conn,
            "study_sessions",
            "backlog_item_id",
            "INTEGER REFERENCES backlog_items(id) ON DELETE CASCADE",
        )
        _ensure_column(conn, "study_sessions", "source", "TEXT NOT NULL DEFAULT 'stopwatch'")
        _ensure_column(conn, "backup_records", "storage_provider", "TEXT NOT NULL DEFAULT 'local'")
        _ensure_column(conn, "backup_records", "checksum_sha256", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "backup_records", "payload_json", "TEXT")

        conn.executescript(_build_indexes_sql())

        seed_defaults(conn)
        _apply_data_migrations(conn)


def sync_semester_periods(conn: DBConnection, start_date: str, sem_start_date: str | None) -> None:
    now_iso = utc_now_iso()
    if sem_start_date:
        conn.execute(
            """
            INSERT INTO semester_periods (period_key, name, start_date, end_date, is_active, created_at, updated_at)
            VALUES ('holiday', 'Pre-Sem 4 Holiday Prep', ?, ?, 1, ?, ?)
            ON CONFLICT(period_key) DO UPDATE SET
                start_date = excluded.start_date,
                end_date = excluded.end_date,
                updated_at = excluded.updated_at
            """,
            (start_date, sem_start_date, now_iso, now_iso),
        )
        conn.execute(
            """
            INSERT INTO semester_periods (period_key, name, start_date, end_date, is_active, created_at, updated_at)
            VALUES ('semester4', 'Semester 4 Active', ?, NULL, 1, ?, ?)
            ON CONFLICT(period_key) DO UPDATE SET
                start_date = excluded.start_date,
                updated_at = excluded.updated_at
            """,
            (sem_start_date, now_iso, now_iso),
        )


def seed_defaults(conn: DBConnection) -> None:
    conn.execute(
        """
        INSERT INTO settings (
            id, user_name, semester_start_date, start_date, daily_target_minutes,
            auto_sync_daily_target, dsa_new_question_minutes, dsa_revision_minutes,
            streak_min_minutes, weekly_consistency_min_minutes, score_min_minutes,
            timezone, theme, daily_reminder_enabled, daily_reminder_time,
            sql_auto_disable_after_10_days
        ) VALUES (1, 'Aman', ?, ?, 405, 1, 25, 50, 60, 60, 60, ?, 'dark', 0, '20:00', 1)
        ON CONFLICT DO NOTHING
        """,
        (DEFAULT_SEMESTER_START_DATE, DEFAULT_START_DATE, DEFAULT_TIMEZONE),
    )

    conn.execute(
        "UPDATE settings SET semester_start_date = ? WHERE id = 1 AND semester_start_date IS NULL",
        (DEFAULT_SEMESTER_START_DATE,),
    )

    settings_row = conn.execute("SELECT start_date, semester_start_date FROM settings WHERE id = 1").fetchone()
    if settings_row:
        sync_semester_periods(conn, settings_row["start_date"], settings_row["semester_start_date"])

    for key, name, short_name, target, enabled, sort_order in DEFAULT_SUBJECTS:
        conn.execute(
            """
            INSERT INTO subjects (key, name, short_name, daily_target_minutes, enabled, sort_order)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT DO NOTHING
            """,
            (key, name, short_name, target, enabled, sort_order),
        )

    existing_topics = conn.execute("SELECT COUNT(*) AS cnt FROM revision_topics").fetchone()["cnt"]
    if existing_topics == 0:
        for idx, topic in enumerate(DEFAULT_TOPICS):
            conn.execute(
                "INSERT INTO revision_topics (name, active, sort_order) VALUES (?, 1, ?) ON CONFLICT DO NOTHING",
                (topic, idx),
            )

    now_iso = utc_now_iso()
    for timer_key, subject_key, task_key, backlog_item_id, label in DEFAULT_TIMERS:
        conn.execute(
            """
            INSERT INTO timer_state (
                timer_key, subject_key, task_key, backlog_item_id, label, status,
                started_at, accumulated_seconds, active_date, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'idle', NULL, 0, NULL, ?)
            ON CONFLICT DO NOTHING
            """,
            (timer_key, subject_key, task_key, backlog_item_id, label, now_iso),
        )


def _apply_data_migrations(conn: DBConnection) -> None:
    """Apply idempotent non-destructive upgrades for existing databases."""
    migration_key = "sql_90_total_405_v1"
    already_applied = conn.execute(
        "SELECT 1 FROM schema_migrations WHERE key = ?",
        (migration_key,),
    ).fetchone()
    if not already_applied:
        conn.execute(
            """
            UPDATE subjects
            SET daily_target_minutes = 90
            WHERE key = 'sql' AND daily_target_minutes = 45
            """
        )
        conn.execute(
            """
            UPDATE settings
            SET daily_target_minutes = 405
            WHERE id = 1 AND daily_target_minutes = 360
            """
        )

        settings_row = conn.execute(
            "SELECT timezone, auto_sync_daily_target, daily_target_minutes FROM settings WHERE id = 1"
        ).fetchone()
        tz_name = (settings_row["timezone"] if settings_row else None) or DEFAULT_TIMEZONE
        today_str = local_today_str(tz_name)

        sql_row = conn.execute(
            "SELECT daily_target_minutes FROM subjects WHERE key = 'sql'"
        ).fetchone()
        if sql_row and int(sql_row["daily_target_minutes"]) == 90:
            conn.execute(
                """
                UPDATE daily_tasks
                SET title = 'SQL — Session (90 minutes)', target_minutes = 90
                WHERE date = ? AND task_key = 'sql_s1' AND status = 'pending' AND target_minutes = 45
                """,
                (today_str,),
            )

        if settings_row and int(settings_row["auto_sync_daily_target"]) == 1:
            has_today_sql_task = conn.execute(
                "SELECT 1 FROM daily_tasks WHERE date = ? AND task_key = 'sql_s1'",
                (today_str,),
            ).fetchone()
            if has_today_sql_task:
                enabled_sum_row = conn.execute(
                    "SELECT COALESCE(SUM(daily_target_minutes), 0) AS total FROM subjects WHERE enabled = 1"
                ).fetchone()
                synced_total = int(enabled_sum_row["total"] if enabled_sum_row else 405)
                conn.execute(
                    """
                    UPDATE daily_summaries
                    SET daily_target_minutes = ?
                    WHERE date = ? AND daily_target_minutes = 360
                    """,
                    (synced_total, today_str),
                )

        conn.execute(
            "INSERT INTO schema_migrations (key, applied_at) VALUES (?, ?) ON CONFLICT DO NOTHING",
            (migration_key, utc_now_iso()),
        )

    sql_split_key = "sql_two_sessions_45_45_v1"
    split_applied = conn.execute(
        "SELECT 1 FROM schema_migrations WHERE key = ?",
        (sql_split_key,),
    ).fetchone()
    if not split_applied:
        settings_row = conn.execute(
            "SELECT timezone, semester_start_date, sql_auto_disable_after_10_days FROM settings WHERE id = 1"
        ).fetchone()
        tz_name = (settings_row["timezone"] if settings_row else None) or DEFAULT_TIMEZONE
        today_str = local_today_str(tz_name)
        now_iso = utc_now_iso()

        # Migrate any active/paused legacy 'sql' timer into 'sql_s1' before removing legacy key
        legacy_sql_timer = conn.execute(
            "SELECT * FROM timer_state WHERE timer_key = 'sql'"
        ).fetchone()
        if legacy_sql_timer:
            sql_s1_timer = conn.execute(
                "SELECT * FROM timer_state WHERE timer_key = 'sql_s1'"
            ).fetchone()
            if (
                sql_s1_timer
                and sql_s1_timer["status"] == "idle"
                and (
                    legacy_sql_timer["status"] != "idle"
                    or int(legacy_sql_timer["accumulated_seconds"] or 0) > 0
                )
            ):
                conn.execute(
                    """
                    UPDATE timer_state
                    SET status = ?, started_at = ?, accumulated_seconds = ?,
                        active_date = ?, updated_at = ?
                    WHERE timer_key = 'sql_s1'
                    """,
                    (
                        legacy_sql_timer["status"],
                        legacy_sql_timer["started_at"],
                        int(legacy_sql_timer["accumulated_seconds"] or 0),
                        legacy_sql_timer["active_date"],
                        legacy_sql_timer["updated_at"] or now_iso,
                    ),
                )
            conn.execute("DELETE FROM timer_state WHERE timer_key = 'sql'")

        # Safely split today's pending 90m sql_s1 task into two 45m sessions without altering history
        sql_subj = conn.execute(
            "SELECT daily_target_minutes, enabled FROM subjects WHERE key = 'sql'"
        ).fetchone()
        sql_target = int(sql_subj["daily_target_minutes"]) if sql_subj else 90
        sql_enabled = bool(sql_subj["enabled"]) if sql_subj else True
        sem_date = (settings_row["semester_start_date"] if settings_row else None) or DEFAULT_SEMESTER_START_DATE
        sql_auto_disable = bool(settings_row["sql_auto_disable_after_10_days"]) if settings_row else True
        sql_active_today = sql_enabled and (not sql_auto_disable or today_str <= sem_date)

        if sql_active_today:
            s1_min = sql_target // 2
            s2_min = sql_target - s1_min
            today_s1 = conn.execute(
                "SELECT id, status, target_minutes FROM daily_tasks WHERE date = ? AND task_key = 'sql_s1'",
                (today_str,),
            ).fetchone()
            if today_s1 and today_s1["status"] == "pending" and int(today_s1["target_minutes"]) == sql_target:
                conn.execute(
                    """
                    UPDATE daily_tasks
                    SET title = ?, target_minutes = ?, sort_order = 30
                    WHERE id = ?
                    """,
                    (f"SQL — Session 1 ({s1_min} minutes)", s1_min, today_s1["id"]),
                )
                today_s2 = conn.execute(
                    "SELECT 1 FROM daily_tasks WHERE date = ? AND task_key = 'sql_s2'",
                    (today_str,),
                ).fetchone()
                if not today_s2:
                    conn.execute(
                        """
                        INSERT INTO daily_tasks (
                            date, task_key, subject_key, title, task_type, target_minutes, status, notes, sort_order
                        ) VALUES (?, 'sql_s2', 'sql', ?, 'session', ?, 'pending', '', 31)
                        ON CONFLICT DO NOTHING
                        """,
                        (today_str, f"SQL — Session 2 ({s2_min} minutes)", s2_min),
                    )

        conn.execute(
            "INSERT INTO schema_migrations (key, applied_at) VALUES (?, ?) ON CONFLICT DO NOTHING",
            (sql_split_key, now_iso),
        )

    cleanup_key = "remove_auth_tables_v1"
    cleanup_applied = conn.execute(
        "SELECT 1 FROM schema_migrations WHERE key = ?",
        (cleanup_key,),
    ).fetchone()
    if not cleanup_applied:
        conn.execute("DROP TABLE IF EXISTS auth_sessions")
        conn.execute("DROP TABLE IF EXISTS login_attempts")
        conn.execute("DROP TABLE IF EXISTS owner_accounts")
        conn.execute(
            "INSERT INTO schema_migrations (key, applied_at) VALUES (?, ?) ON CONFLICT DO NOTHING",
            (cleanup_key, utc_now_iso()),
        )

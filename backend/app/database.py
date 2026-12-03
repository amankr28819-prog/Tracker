from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from .time_utils import DEFAULT_START_DATE, DEFAULT_TIMEZONE, local_today_str, utc_now_iso

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "tracker.db"
DEFAULT_BACKUP_DIR = BASE_DIR / "backups"
DEFAULT_SEMESTER_START_DATE = "2027-01-08"


def get_db_path() -> Path:
    env_path = os.environ.get("TRACKER_DB_PATH")
    if env_path:
        return Path(env_path)
    return DEFAULT_DB_PATH


def get_backup_dir() -> Path:
    env_dir = os.environ.get("TRACKER_BACKUP_DIR")
    if env_dir:
        return Path(env_dir)
    return DEFAULT_BACKUP_DIR


def get_connection() -> sqlite3.Connection:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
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
    ("sql", "sql", "sql_s1", None, "SQL Session"),
    ("english", "english", "eng_s1", None, "English Speaking Practice"),
]


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    cols = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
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

            CREATE TABLE IF NOT EXISTS subjects (
                key TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                short_name TEXT NOT NULL,
                daily_target_minutes INTEGER NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                sort_order INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS revision_topics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                video_number INTEGER NOT NULL,
                video_title TEXT NOT NULL DEFAULT '',
                completion_date TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS manual_study_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                study_date TEXT NOT NULL,
                subject_key TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS study_journal_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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

            CREATE TABLE IF NOT EXISTS backup_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL UNIQUE,
                backup_type TEXT NOT NULL DEFAULT 'manual',
                size_bytes INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            """
        )

        # Safe non-destructive migrations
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

        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                key TEXT PRIMARY KEY,
                applied_at TEXT NOT NULL
            );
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
            """
        )

        seed_defaults(conn)
        _apply_data_migrations(conn)


def seed_defaults(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        INSERT OR IGNORE INTO settings (
            id, user_name, semester_start_date, start_date, daily_target_minutes,
            auto_sync_daily_target, dsa_new_question_minutes, dsa_revision_minutes,
            streak_min_minutes, weekly_consistency_min_minutes, score_min_minutes,
            timezone, theme, daily_reminder_enabled, daily_reminder_time,
            sql_auto_disable_after_10_days
        ) VALUES (1, 'Aman', ?, ?, 405, 1, 25, 50, 60, 60, 60, ?, 'dark', 0, '20:00', 1)
        """,
        (DEFAULT_SEMESTER_START_DATE, DEFAULT_START_DATE, DEFAULT_TIMEZONE),
    )

    conn.execute(
        "UPDATE settings SET semester_start_date = ? WHERE id = 1 AND semester_start_date IS NULL",
        (DEFAULT_SEMESTER_START_DATE,),
    )

    for key, name, short_name, target, enabled, sort_order in DEFAULT_SUBJECTS:
        conn.execute(
            """
            INSERT OR IGNORE INTO subjects (key, name, short_name, daily_target_minutes, enabled, sort_order)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (key, name, short_name, target, enabled, sort_order),
        )

    existing_topics = conn.execute("SELECT COUNT(*) FROM revision_topics").fetchone()[0]
    if existing_topics == 0:
        for idx, topic in enumerate(DEFAULT_TOPICS):
            conn.execute(
                "INSERT OR IGNORE INTO revision_topics (name, active, sort_order) VALUES (?, 1, ?)",
                (topic, idx),
            )

    now_iso = utc_now_iso()
    for timer_key, subject_key, task_key, backlog_item_id, label in DEFAULT_TIMERS:
        conn.execute(
            """
            INSERT OR IGNORE INTO timer_state (
                timer_key, subject_key, task_key, backlog_item_id, label, status,
                started_at, accumulated_seconds, active_date, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'idle', NULL, 0, NULL, ?)
            """,
            (timer_key, subject_key, task_key, backlog_item_id, label, now_iso),
        )


def _apply_data_migrations(conn: sqlite3.Connection) -> None:
    """Apply idempotent non-destructive upgrades for existing databases."""
    migration_key = "sql_90_total_405_v1"
    already_applied = conn.execute(
        "SELECT 1 FROM schema_migrations WHERE key = ?",
        (migration_key,),
    ).fetchone()
    if already_applied:
        return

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
        "INSERT OR IGNORE INTO schema_migrations (key, applied_at) VALUES (?, ?)",
        (migration_key, utc_now_iso()),
    )

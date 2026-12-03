from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from .time_utils import DEFAULT_START_DATE, DEFAULT_TIMEZONE, utc_now_iso

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "tracker.db"


def get_db_path() -> Path:
    env_path = os.environ.get("TRACKER_DB_PATH")
    if env_path:
        return Path(env_path)
    return DEFAULT_DB_PATH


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
    ("sql", "SQL", "SQL", 45, 1, 4),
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
    "Binary Search Trees",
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
    ("dsa", "dsa", None, "DSA Study Timer"),
    ("dl_s1", "deep_learning", "dl_s1", "Deep Learning — Session 1"),
    ("dl_s2", "deep_learning", "dl_s2", "Deep Learning — Session 2"),
    ("advanced_ml", "advanced_ml", "aml_s1", "Advanced ML — Session"),
    ("sql", "sql", "sql_s1", "SQL — Session"),
    ("english", "english", "eng_s1", "English Speaking Practice"),
]


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                user_name TEXT NOT NULL DEFAULT 'Aman',
                semester_start_date TEXT,
                start_date TEXT NOT NULL DEFAULT '2026-12-03',
                daily_target_minutes INTEGER NOT NULL DEFAULT 360,
                auto_sync_daily_target INTEGER NOT NULL DEFAULT 1,
                streak_min_minutes INTEGER NOT NULL DEFAULT 60,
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
                leetcode_url TEXT NOT NULL DEFAULT '',
                difficulty TEXT NOT NULL DEFAULT '',
                time_spent_minutes INTEGER NOT NULL DEFAULT 0,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS backlog_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                origin_task_id INTEGER NOT NULL UNIQUE REFERENCES daily_tasks(id) ON DELETE CASCADE,
                origin_date TEXT NOT NULL,
                subject_key TEXT NOT NULL,
                task_title TEXT NOT NULL,
                original_target_minutes INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                resolved_date TEXT,
                resolved_at TEXT,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS timer_state (
                timer_key TEXT PRIMARY KEY,
                subject_key TEXT NOT NULL,
                task_key TEXT,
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

            CREATE INDEX IF NOT EXISTS idx_daily_tasks_date ON daily_tasks(date);
            CREATE INDEX IF NOT EXISTS idx_study_sessions_date ON study_sessions(study_date);
            CREATE INDEX IF NOT EXISTS idx_backlog_status ON backlog_items(status);
            CREATE INDEX IF NOT EXISTS idx_dsa_questions_date ON dsa_questions(date);
            """
        )

        seed_defaults(conn)


def seed_defaults(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        INSERT OR IGNORE INTO settings (
            id, user_name, semester_start_date, start_date, daily_target_minutes,
            auto_sync_daily_target, streak_min_minutes, timezone, theme,
            daily_reminder_enabled, daily_reminder_time, sql_auto_disable_after_10_days
        ) VALUES (1, 'Aman', NULL, ?, 360, 1, 60, ?, 'dark', 0, '20:00', 1)
        """,
        (DEFAULT_START_DATE, DEFAULT_TIMEZONE),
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
    for timer_key, subject_key, task_key, label in DEFAULT_TIMERS:
        conn.execute(
            """
            INSERT OR IGNORE INTO timer_state (
                timer_key, subject_key, task_key, label, status,
                started_at, accumulated_seconds, active_date, updated_at
            ) VALUES (?, ?, ?, ?, 'idle', NULL, 0, NULL, ?)
            """,
            (timer_key, subject_key, task_key, label, now_iso),
        )

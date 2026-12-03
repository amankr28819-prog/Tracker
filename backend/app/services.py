from __future__ import annotations

import csv
import io
import json
import random
from datetime import date, datetime, timedelta
from typing import Any

from .database import DBConnection
from .metrics import (
    compute_coin_summary,
    compute_consistency_and_streaks,
    compute_daily_scores,
    compute_personal_bests,
    ensure_daily_auto_backup,
    get_heatmap_payload,
    sync_coin_transactions,
)
from .time_utils import (
    DEFAULT_START_DATE,
    local_today_str,
    parse_iso,
    split_interval_by_local_date,
    utc_now,
    utc_now_iso,
)

MOTIVATIONAL_MESSAGES = [
    "Consistency compounds quietly. Focus on the block in front of you.",
    "One honest hour of deep work beats three hours of distracted scrolling.",
    "Small daily completions build unstoppable momentum before Semester 4.",
    "Stay patient with difficult problems; clarity arrives after struggle.",
    "Protect your focus window. Check off one session at a time.",
    "Discipline is simply keeping the promises you made to yourself this morning.",
    "Depth comes from deliberate practice, not rushing through checklists.",
]


def get_settings_row(conn: DBConnection) -> Any:
    return conn.execute("SELECT * FROM settings WHERE id = 1").fetchone()


def get_subjects_map(conn: DBConnection) -> dict[str, Any]:
    rows = conn.execute("SELECT * FROM subjects ORDER BY sort_order ASC").fetchall()
    return {row["key"]: row for row in rows}


def _record_coin_audit(
    conn: DBConnection,
    tz_name: str,
    event_date: str,
    reason: str,
    reference_type: str = "",
    reference_id: str | int = "",
) -> None:
    committed = get_study_breakdown(conn, include_active_timers=False, tz_name=tz_name)
    sync_coin_transactions(
        conn,
        committed["total_by_date"],
        event_date,
        reason,
        reference_type,
        str(reference_id),
    )


SUBJECT_DISPLAY_NAMES = {
    "dsa": "DSA",
    "deep_learning": "Deep Learning",
    "advanced_ml": "Advanced ML",
    "sql": "SQL",
    "english": "English",
    "other": "Other",
}


def is_sql_active_for_date(
    settings: Any,
    subjects: dict[str, Any],
    target_date_str: str,
) -> bool:
    sql_subj = subjects.get("sql")
    if not sql_subj or not bool(sql_subj["enabled"]):
        return False
    if not bool(settings["sql_auto_disable_after_10_days"]):
        return True
    sem_date_str = settings["semester_start_date"] or "2027-01-08"
    return target_date_str <= sem_date_str


def compute_effective_daily_target(
    settings: Any,
    subjects: dict[str, Any],
    target_date_str: str,
) -> int:
    if not bool(settings["auto_sync_daily_target"]):
        return int(settings["daily_target_minutes"])
    total = 0
    for key, subj in subjects.items():
        if key == "sql":
            if is_sql_active_for_date(settings, subjects, target_date_str):
                total += int(subj["daily_target_minutes"])
        elif bool(subj["enabled"]):
            total += int(subj["daily_target_minutes"])
    return max(total, 0)


def _flush_timer_rollover(conn: DBConnection, tz_name: str, today_str: str) -> None:
    """Ensure timers from previous days are flushed cleanly to study_sessions at midnight."""
    timers = conn.execute(
        "SELECT * FROM timer_state WHERE status IN ('running', 'paused')"
    ).fetchall()
    now_utc = utc_now()
    now_iso = now_utc.isoformat()

    for timer in timers:
        active_date = timer["active_date"]
        status = timer["status"]
        acc_sec = int(timer["accumulated_seconds"] or 0)
        linked_task_id = _resolve_linked_task_id(conn, timer, active_date or today_str)
        linked_backlog_id = timer["backlog_item_id"]

        if status == "paused":
            if active_date and active_date < today_str:
                if acc_sec > 0:
                    ended_dt = parse_iso(timer["updated_at"])
                    started_dt = ended_dt - timedelta(seconds=acc_sec)
                    conn.execute(
                        """
                        INSERT INTO study_sessions (
                            subject_key, timer_key, task_id, backlog_item_id, source,
                            study_date, started_at, ended_at, duration_seconds, notes, created_at
                        ) VALUES (?, ?, ?, ?, 'stopwatch', ?, ?, ?, ?, 'Auto-saved at midnight rollover', ?)
                        """,
                        (
                            timer["subject_key"],
                            timer["timer_key"],
                            linked_task_id,
                            linked_backlog_id,
                            active_date,
                            started_dt.isoformat(),
                            ended_dt.isoformat(),
                            acc_sec,
                            now_iso,
                        ),
                    )
                conn.execute(
                    """
                    UPDATE timer_state
                    SET status = 'idle', started_at = NULL, accumulated_seconds = 0,
                        active_date = NULL, updated_at = ?
                    WHERE timer_key = ?
                    """,
                    (now_iso, timer["timer_key"]),
                )
        elif status == "running" and timer["started_at"]:
            started_dt = parse_iso(timer["started_at"])
            segments = split_interval_by_local_date(started_dt, now_utc, tz_name)
            crosses_midnight = (active_date and active_date < today_str) or any(
                seg_date < today_str for seg_date, _, _, _ in segments
            )
            if not crosses_midnight:
                continue

            if acc_sec > 0 and active_date and active_date < today_str:
                conn.execute(
                    """
                    INSERT INTO study_sessions (
                        subject_key, timer_key, task_id, backlog_item_id, source,
                        study_date, started_at, ended_at, duration_seconds, notes, created_at
                    ) VALUES (?, ?, ?, ?, 'stopwatch', ?, ?, ?, ?, 'Auto-saved pre-midnight accumulated time', ?)
                    """,
                    (
                        timer["subject_key"],
                        timer["timer_key"],
                        linked_task_id,
                        linked_backlog_id,
                        active_date,
                        (started_dt - timedelta(seconds=acc_sec)).isoformat(),
                        started_dt.isoformat(),
                        acc_sec,
                        now_iso,
                    ),
                )

            today_seg_start: datetime | None = None
            for seg_date, seg_start, seg_end, seg_sec in segments:
                if seg_date < today_str:
                    seg_task_id = _resolve_linked_task_id(conn, timer, seg_date)
                    conn.execute(
                        """
                        INSERT INTO study_sessions (
                            subject_key, timer_key, task_id, backlog_item_id, source,
                            study_date, started_at, ended_at, duration_seconds, notes, created_at
                        ) VALUES (?, ?, ?, ?, 'stopwatch', ?, ?, ?, ?, 'Auto-split at midnight rollover', ?)
                        """,
                        (
                            timer["subject_key"],
                            timer["timer_key"],
                            seg_task_id,
                            linked_backlog_id,
                            seg_date,
                            seg_start.isoformat(),
                            seg_end.isoformat(),
                            seg_sec,
                            now_iso,
                        ),
                    )
                elif seg_date == today_str:
                    today_seg_start = seg_start

            new_start_iso = (today_seg_start or now_utc).isoformat()
            conn.execute(
                """
                UPDATE timer_state
                SET started_at = ?, accumulated_seconds = 0, active_date = ?, updated_at = ?
                WHERE timer_key = ?
                """,
                (new_start_iso, today_str, now_iso, timer["timer_key"]),
            )


def _rollover_unfinished_to_backlog(conn: DBConnection, today_str: str) -> None:
    """Move unfinished tasks from previous dates to backlog_items without duplicates."""
    now_iso = utc_now_iso()
    today_d = date.fromisoformat(today_str)
    pending_past_tasks = conn.execute(
        """
        SELECT id, date, subject_key, title, target_minutes, notes
        FROM daily_tasks
        WHERE date < ? AND status = 'pending'
        ORDER BY date ASC, sort_order ASC
        """,
        (today_str,),
    ).fetchall()

    for task in pending_past_tasks:
        origin_d = date.fromisoformat(task["date"])
        age = max(1, (today_d - origin_d).days)
        conn.execute(
            """
            INSERT INTO backlog_items (
                origin_task_id, origin_date, subject_key, task_title,
                original_target_minutes, status, carry_forward_count, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)
            ON CONFLICT DO NOTHING
            """,
            (
                task["id"],
                task["date"],
                task["subject_key"],
                task["title"],
                int(task["target_minutes"]),
                age,
                task["notes"] or "",
                now_iso,
            ),
        )

    # Refresh carry_forward_count on all still-pending backlog items
    pending_items = conn.execute(
        "SELECT id, origin_date FROM backlog_items WHERE status = 'pending'"
    ).fetchall()
    for item in pending_items:
        age = max(0, (today_d - date.fromisoformat(item["origin_date"])).days)
        conn.execute(
            "UPDATE backlog_items SET carry_forward_count = ? WHERE id = ?",
            (age, item["id"]),
        )


def _pick_random_topic(conn: DBConnection, date_str: str, exclude: str | None = None) -> str:
    topics = [
        r["name"]
        for r in conn.execute(
            "SELECT name FROM revision_topics WHERE active = 1 ORDER BY sort_order ASC, id ASC"
        ).fetchall()
    ]
    if not topics:
        return "Arrays"
    if len(topics) == 1:
        return topics[0]

    candidates = [t for t in topics if t != exclude] if exclude else topics
    if not candidates:
        candidates = topics

    if not exclude:
        prev_row = conn.execute(
            "SELECT revision_topic FROM daily_summaries WHERE date < ? ORDER BY date DESC LIMIT 1",
            (date_str,),
        ).fetchone()
        if prev_row and prev_row["revision_topic"] in candidates and len(candidates) > 1:
            candidates = [t for t in candidates if t != prev_row["revision_topic"]]

    return random.choice(candidates)


def _build_tasks_spec(
    settings: Any,
    subjects: dict[str, Any],
    date_str: str,
) -> list[tuple[str, str, str, str, int, int]]:
    """Return list of (task_key, subject_key, title, task_type, target_minutes, sort_order)."""
    specs: list[tuple[str, str, str, str, int, int]] = []

    dsa = subjects.get("dsa")
    if dsa and bool(dsa["enabled"]):
        new_q_min = int(settings["dsa_new_question_minutes"] or 25)
        rev_min = int(settings["dsa_revision_minutes"] or 50)
        specs.extend(
            [
                ("dsa_q1", "dsa", "New DSA Question 1", "dsa_new", new_q_min, 1),
                ("dsa_q2", "dsa", "New DSA Question 2", "dsa_new", new_q_min, 2),
                ("dsa_q3", "dsa", "New DSA Question 3", "dsa_new", new_q_min, 3),
                ("dsa_q4", "dsa", "New DSA Question 4", "dsa_new", new_q_min, 4),
                ("dsa_revision", "dsa", "DSA Revision", "dsa_revision", rev_min, 5),
            ]
        )

    dl = subjects.get("deep_learning")
    if dl and bool(dl["enabled"]):
        dl_target = int(dl["daily_target_minutes"])
        s1 = dl_target // 2
        s2 = dl_target - s1
        specs.extend(
            [
                ("dl_s1", "deep_learning", f"Deep Learning — Session 1 ({s1} minutes)", "session", s1, 10),
                ("dl_s2", "deep_learning", f"Deep Learning — Session 2 ({s2} minutes)", "session", s2, 11),
            ]
        )

    aml = subjects.get("advanced_ml")
    if aml and bool(aml["enabled"]):
        aml_target = int(aml["daily_target_minutes"])
        specs.append(
            ("aml_s1", "advanced_ml", f"Advanced ML — Session ({aml_target} minutes)", "session", aml_target, 20)
        )

    if is_sql_active_for_date(settings, subjects, date_str):
        sql_target = int(subjects["sql"]["daily_target_minutes"])
        sql_s1 = sql_target // 2
        sql_s2 = sql_target - sql_s1
        specs.extend(
            [
                ("sql_s1", "sql", f"SQL — Session 1 ({sql_s1} minutes)", "session", sql_s1, 30),
                ("sql_s2", "sql", f"SQL — Session 2 ({sql_s2} minutes)", "session", sql_s2, 31),
            ]
        )

    eng = subjects.get("english")
    if eng and bool(eng["enabled"]):
        eng_target = int(eng["daily_target_minutes"])
        specs.append(
            ("eng_s1", "english", f"English Speaking Practice ({eng_target} minutes)", "session", eng_target, 40)
        )

    return specs


def ensure_day_initialized(
    conn: DBConnection,
    target_date_str: str | None = None,
) -> str:
    """Initialize today's checklist, rollover timers & backlog from prior days."""
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = target_date_str or local_today_str(tz_name)

    _flush_timer_rollover(conn, tz_name, today_str)
    _rollover_unfinished_to_backlog(conn, today_str)

    existing = conn.execute(
        "SELECT * FROM daily_summaries WHERE date = ?", (today_str,)
    ).fetchone()
    if existing:
        return today_str

    subjects = get_subjects_map(conn)
    daily_target = compute_effective_daily_target(settings, subjects, today_str)
    revision_topic = _pick_random_topic(conn, today_str)
    now_iso = utc_now_iso()

    conn.execute(
        """
        INSERT INTO daily_summaries (date, revision_topic, daily_target_minutes, notes, created_at)
        VALUES (?, ?, ?, '', ?)
        """,
        (today_str, revision_topic, daily_target, now_iso),
    )

    conn.execute(
        """
        INSERT INTO dsa_revision_history (
            revision_date, topic, question_name, leetcode_number, leetcode_url, difficulty, notes, created_at
        ) VALUES (?, ?, '', '', '', '', '', ?)
        ON CONFLICT DO NOTHING
        """,
        (today_str, revision_topic, now_iso),
    )

    specs = _build_tasks_spec(settings, subjects, today_str)
    for task_key, subject_key, title, task_type, target_minutes, sort_order in specs:
        inserted = conn.execute(
            """
            INSERT INTO daily_tasks (
                date, task_key, subject_key, title, task_type, target_minutes, status, notes, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, 'pending', '', ?)
            ON CONFLICT DO NOTHING
            RETURNING id
            """,
            (today_str, task_key, subject_key, title, task_type, target_minutes, sort_order),
        ).fetchone()
        if inserted:
            task_id = int(inserted["id"])
        else:
            row = conn.execute(
                "SELECT id FROM daily_tasks WHERE date = ? AND task_key = ?",
                (today_str, task_key),
            ).fetchone()
            task_id = int(row["id"]) if row else None

        if task_id and task_type in ("dsa_new", "dsa_revision"):
            is_rev = 1 if task_type == "dsa_revision" else 0
            initial_topic = revision_topic if is_rev else ""
            conn.execute(
                """
                INSERT INTO dsa_questions (
                    task_id, date, is_revision, topic, question_name,
                    leetcode_url, difficulty, time_spent_minutes, notes
                ) VALUES (?, ?, ?, ?, '', '', '', 0, '')
                ON CONFLICT DO NOTHING
                """,
                (task_id, today_str, is_rev, initial_topic),
            )

    return today_str


def sync_today_tasks_with_settings(conn: DBConnection) -> None:
    """Safely update only today's pending tasks & target when settings change."""
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = local_today_str(tz_name)
    subjects = get_subjects_map(conn)

    summary = conn.execute(
        "SELECT * FROM daily_summaries WHERE date = ?", (today_str,)
    ).fetchone()
    if not summary:
        ensure_day_initialized(conn, today_str)
        return

    new_target = compute_effective_daily_target(settings, subjects, today_str)
    conn.execute(
        "UPDATE daily_summaries SET daily_target_minutes = ? WHERE date = ?",
        (new_target, today_str),
    )

    desired_specs = _build_tasks_spec(settings, subjects, today_str)
    desired_keys = {spec[0] for spec in desired_specs}

    existing_tasks = conn.execute(
        "SELECT id, task_key, status FROM daily_tasks WHERE date = ?", (today_str,)
    ).fetchall()
    for t in existing_tasks:
        if t["task_key"] not in desired_keys and t["status"] == "pending":
            conn.execute("DELETE FROM daily_tasks WHERE id = ?", (t["id"],))

    rev_topic = summary["revision_topic"] or _pick_random_topic(conn, today_str)
    for task_key, subject_key, title, task_type, target_minutes, sort_order in desired_specs:
        existing_task = conn.execute(
            "SELECT id FROM daily_tasks WHERE date = ? AND task_key = ?",
            (today_str, task_key),
        ).fetchone()
        if existing_task:
            conn.execute(
                "UPDATE daily_tasks SET title = ?, target_minutes = ? WHERE id = ? AND status = 'pending'",
                (title, target_minutes, existing_task["id"]),
            )
        else:
            inserted = conn.execute(
                """
                INSERT INTO daily_tasks (
                    date, task_key, subject_key, title, task_type, target_minutes, status, notes, sort_order
                ) VALUES (?, ?, ?, ?, ?, ?, 'pending', '', ?)
                RETURNING id
                """,
                (today_str, task_key, subject_key, title, task_type, target_minutes, sort_order),
            ).fetchone()
            task_id = int(inserted["id"])
            if task_type in ("dsa_new", "dsa_revision"):
                is_rev = 1 if task_type == "dsa_revision" else 0
                conn.execute(
                    """
                    INSERT INTO dsa_questions (
                        task_id, date, is_revision, topic, question_name,
                        leetcode_url, difficulty, time_spent_minutes, notes
                    ) VALUES (?, ?, ?, ?, '', '', '', 0, '')
                    ON CONFLICT DO NOTHING
                    """,
                    (task_id, today_str, is_rev, rev_topic if is_rev else ""),
                )


def regenerate_revision_topic(conn: DBConnection, date_str: str) -> str:
    summary = conn.execute(
        "SELECT revision_topic FROM daily_summaries WHERE date = ?", (date_str,)
    ).fetchone()
    current_topic = summary["revision_topic"] if summary else None
    new_topic = _pick_random_topic(conn, date_str, exclude=current_topic)
    conn.execute(
        "UPDATE daily_summaries SET revision_topic = ? WHERE date = ?",
        (new_topic, date_str),
    )
    conn.execute(
        "UPDATE dsa_questions SET topic = ? WHERE date = ? AND is_revision = 1",
        (new_topic, date_str),
    )
    conn.execute(
        """
        INSERT INTO dsa_revision_history (
            revision_date, topic, question_name, leetcode_number, leetcode_url, difficulty, notes, created_at
        ) VALUES (?, ?, '', '', '', '', '', ?)
        ON CONFLICT(revision_date) DO UPDATE SET topic = excluded.topic
        """,
        (date_str, new_topic, utc_now_iso()),
    )
    return new_topic


def _compute_timer_elapsed(timer_row: Any, now_utc: datetime | None = None) -> int:
    acc = int(timer_row["accumulated_seconds"] or 0)
    if timer_row["status"] == "running" and timer_row["started_at"]:
        now_dt = now_utc or utc_now()
        delta = int((now_dt - parse_iso(timer_row["started_at"])).total_seconds())
        return acc + max(0, delta)
    return acc


def serialize_timers(conn: DBConnection) -> list[dict[str, Any]]:
    now_utc = utc_now()
    rows = conn.execute(
        """
        SELECT * FROM timer_state
        ORDER BY
            CASE WHEN backlog_item_id IS NULL THEN 0 ELSE 1 END ASC,
            CASE timer_key
                WHEN 'dsa' THEN 1
                WHEN 'dsa_q1' THEN 2
                WHEN 'dsa_q2' THEN 3
                WHEN 'dsa_q3' THEN 4
                WHEN 'dsa_q4' THEN 5
                WHEN 'dsa_revision' THEN 6
                WHEN 'dl_s1' THEN 7
                WHEN 'dl_s2' THEN 8
                WHEN 'advanced_ml' THEN 9
                WHEN 'sql_s1' THEN 10
                WHEN 'sql_s2' THEN 11
                WHEN 'english' THEN 12
                ELSE 100
            END ASC,
            COALESCE(backlog_item_id, 0) ASC,
            timer_key ASC
        """
    ).fetchall()
    result = []
    for row in rows:
        result.append(
            {
                "timer_key": row["timer_key"],
                "subject_key": row["subject_key"],
                "task_key": row["task_key"],
                "backlog_item_id": row["backlog_item_id"],
                "label": row["label"],
                "status": row["status"],
                "started_at": row["started_at"],
                "accumulated_seconds": int(row["accumulated_seconds"] or 0),
                "current_elapsed_seconds": _compute_timer_elapsed(row, now_utc),
                "active_date": row["active_date"],
                "updated_at": row["updated_at"],
            }
        )
    return result


def get_study_breakdown(
    conn: DBConnection,
    start_date_str: str | None = None,
    end_date_str: str | None = None,
    include_active_timers: bool = True,
    tz_name: str = "Asia/Kolkata",
) -> dict[str, Any]:
    """Aggregate checklist, stopwatch, and manual extra study seconds by date and subject."""
    total_by_date: dict[str, int] = {}
    total_by_date_subj: dict[str, dict[str, int]] = {}
    checklist_by_date: dict[str, int] = {}
    stopwatch_by_date: dict[str, int] = {}
    extra_by_date: dict[str, int] = {}
    extra_by_date_subj: dict[str, dict[str, int]] = {}

    def _add(date_map: dict[str, int], subj_map: dict[str, dict[str, int]] | None, d: str, s: str, sec: int) -> None:
        if sec <= 0:
            return
        date_map[d] = date_map.get(d, 0) + sec
        if subj_map is not None:
            subj_map.setdefault(d, {})[s] = subj_map.get(d, {}).get(s, 0) + sec

    # 1. Committed study_sessions (Quick Completion + Stopwatch)
    sess_query = (
        "SELECT study_date, subject_key, source, SUM(duration_seconds) AS total_sec FROM study_sessions"
    )
    sess_conds = []
    sess_params: list[Any] = []
    if start_date_str:
        sess_conds.append("study_date >= ?")
        sess_params.append(start_date_str)
    if end_date_str:
        sess_conds.append("study_date <= ?")
        sess_params.append(end_date_str)
    if sess_conds:
        sess_query += " WHERE " + " AND ".join(sess_conds)
    sess_query += " GROUP BY study_date, subject_key, source"

    for row in conn.execute(sess_query, sess_params).fetchall():
        d = row["study_date"]
        s = row["subject_key"]
        src = row["source"]
        sec = int(row["total_sec"] or 0)
        _add(total_by_date, total_by_date_subj, d, s, sec)
        if src == "quick":
            _add(checklist_by_date, None, d, s, sec)
        else:
            _add(stopwatch_by_date, None, d, s, sec)

    # 2. Active / paused stopwatches
    if include_active_timers:
        today_str = local_today_str(tz_name)
        now_utc = utc_now()
        timers = conn.execute(
            "SELECT * FROM timer_state WHERE status IN ('running', 'paused')"
        ).fetchall()
        for t in timers:
            elapsed = _compute_timer_elapsed(t, now_utc)
            if elapsed <= 0:
                continue
            d = t["active_date"] or today_str
            if start_date_str and d < start_date_str:
                continue
            if end_date_str and d > end_date_str:
                continue
            s = t["subject_key"]
            _add(total_by_date, total_by_date_subj, d, s, elapsed)
            _add(stopwatch_by_date, None, d, s, elapsed)

    # 3. Manual extra study entries
    man_query = (
        "SELECT study_date, subject_key, SUM(duration_minutes) * 60 AS total_sec FROM manual_study_entries"
    )
    man_conds = []
    man_params: list[Any] = []
    if start_date_str:
        man_conds.append("study_date >= ?")
        man_params.append(start_date_str)
    if end_date_str:
        man_conds.append("study_date <= ?")
        man_params.append(end_date_str)
    if man_conds:
        man_query += " WHERE " + " AND ".join(man_conds)
    man_query += " GROUP BY study_date, subject_key"

    for row in conn.execute(man_query, man_params).fetchall():
        d = row["study_date"]
        s = row["subject_key"]
        sec = int(row["total_sec"] or 0)
        _add(total_by_date, total_by_date_subj, d, s, sec)
        _add(extra_by_date, extra_by_date_subj, d, s, sec)

    return {
        "total_by_date": total_by_date,
        "total_by_date_subj": total_by_date_subj,
        "checklist_by_date": checklist_by_date,
        "stopwatch_by_date": stopwatch_by_date,
        "extra_by_date": extra_by_date,
        "extra_by_date_subj": extra_by_date_subj,
    }


def get_study_seconds_by_date_and_subject(
    conn: DBConnection,
    start_date_str: str | None = None,
    end_date_str: str | None = None,
    include_active_timers: bool = True,
    tz_name: str = "Asia/Kolkata",
) -> tuple[dict[str, int], dict[str, dict[str, int]]]:
    """Return (by_date_seconds, by_date_subject_seconds) including manual extra entries."""
    breakdown = get_study_breakdown(
        conn,
        start_date_str=start_date_str,
        end_date_str=end_date_str,
        include_active_timers=include_active_timers,
        tz_name=tz_name,
    )
    return breakdown["total_by_date"], breakdown["total_by_date_subj"]


def serialize_manual_entry(row: Any) -> dict[str, Any]:
    skey = row["subject_key"]
    return {
        "id": int(row["id"]),
        "study_date": row["study_date"],
        "subject_key": skey,
        "subject_name": SUBJECT_DISPLAY_NAMES.get(skey, skey),
        "duration_minutes": int(row["duration_minutes"]),
        "description": row["description"],
        "notes": row["notes"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_manual_study_entries(
    conn: DBConnection, date_str: str | None = None
) -> list[dict[str, Any]]:
    if date_str:
        rows = conn.execute(
            "SELECT * FROM manual_study_entries WHERE study_date = ? ORDER BY id DESC",
            (date_str,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM manual_study_entries ORDER BY study_date DESC, id DESC"
        ).fetchall()
    return [serialize_manual_entry(r) for r in rows]


def add_manual_study_entry(
    conn: DBConnection,
    subject_key: str,
    duration_minutes: int,
    study_date: str | None = None,
    description: str = "",
    notes: str = "",
) -> dict[str, Any]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    effective_date = study_date or local_today_str(tz_name)
    now_iso = utc_now_iso()
    row = conn.execute(
        """
        INSERT INTO manual_study_entries (
            study_date, subject_key, duration_minutes, description, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        RETURNING *
        """,
        (effective_date, subject_key, int(duration_minutes), description.strip(), notes.strip(), now_iso, now_iso),
    ).fetchone()
    _record_coin_audit(
        conn,
        tz_name,
        effective_date,
        f"Added extra study ({int(duration_minutes)}m, {subject_key})",
        "manual_study",
        row["id"],
    )
    return serialize_manual_entry(row)


def update_manual_study_entry(
    conn: DBConnection,
    entry_id: int,
    updates: dict[str, Any],
) -> dict[str, Any]:
    existing = conn.execute(
        "SELECT * FROM manual_study_entries WHERE id = ?", (entry_id,)
    ).fetchone()
    if not existing:
        raise ValueError("Manual study entry not found")

    cols = []
    vals = []
    for col in ("subject_key", "duration_minutes", "study_date", "description", "notes"):
        if col in updates and updates[col] is not None:
            val = updates[col].strip() if isinstance(updates[col], str) else updates[col]
            cols.append(f"{col} = ?")
            vals.append(val)

    cols.append("updated_at = ?")
    vals.append(utc_now_iso())
    vals.append(entry_id)

    conn.execute(f"UPDATE manual_study_entries SET {', '.join(cols)} WHERE id = ?", vals)
    row = conn.execute(
        "SELECT * FROM manual_study_entries WHERE id = ?", (entry_id,)
    ).fetchone()
    tz_name = get_settings_row(conn)["timezone"] or "Asia/Kolkata"
    _record_coin_audit(
        conn,
        tz_name,
        row["study_date"],
        f"Updated extra study entry #{entry_id} ({row['duration_minutes']}m)",
        "manual_study",
        entry_id,
    )
    return serialize_manual_entry(row)


def delete_manual_study_entry(conn: DBConnection, entry_id: int) -> None:
    existing = conn.execute(
        "SELECT study_date, duration_minutes, subject_key FROM manual_study_entries WHERE id = ?",
        (entry_id,),
    ).fetchone()
    if not existing:
        raise ValueError("Manual study entry not found")
    conn.execute("DELETE FROM manual_study_entries WHERE id = ?", (entry_id,))
    tz_name = get_settings_row(conn)["timezone"] or "Asia/Kolkata"
    _record_coin_audit(
        conn,
        tz_name,
        existing["study_date"],
        f"Deleted extra study entry #{entry_id} (-{existing['duration_minutes']}m)",
        "manual_study",
        entry_id,
    )


def _resolve_linked_task_id(
    conn: DBConnection, timer: Any, study_date: str
) -> int | None:
    if not timer["task_key"]:
        return None
    row = conn.execute(
        "SELECT id FROM daily_tasks WHERE date = ? AND task_key = ?",
        (study_date, timer["task_key"]),
    ).fetchone()
    return int(row["id"]) if row else None


def _flush_timer_to_session(
    conn: DBConnection,
    timer: Any,
    tz_name: str,
    now_utc: datetime,
    notes: str = "",
) -> int:
    """Flush a running or paused timer's elapsed seconds to study_sessions."""
    total_elapsed = _compute_timer_elapsed(timer, now_utc)
    if total_elapsed <= 0:
        return 0

    today_str = local_today_str(tz_name)
    now_iso = now_utc.isoformat()
    backlog_item_id = timer["backlog_item_id"]

    if timer["status"] == "running" and timer["started_at"]:
        started_dt = parse_iso(timer["started_at"])
        acc = int(timer["accumulated_seconds"] or 0)
        if acc > 0:
            acc_date = timer["active_date"] or today_str
            task_id = _resolve_linked_task_id(conn, timer, acc_date)
            conn.execute(
                """
                INSERT INTO study_sessions (
                    subject_key, timer_key, task_id, backlog_item_id, source,
                    study_date, started_at, ended_at, duration_seconds, notes, created_at
                ) VALUES (?, ?, ?, ?, 'stopwatch', ?, ?, ?, ?, ?, ?)
                """,
                (
                    timer["subject_key"],
                    timer["timer_key"],
                    task_id,
                    backlog_item_id,
                    acc_date,
                    (started_dt - timedelta(seconds=acc)).isoformat(),
                    started_dt.isoformat(),
                    acc,
                    notes,
                    now_iso,
                ),
            )

        segments = split_interval_by_local_date(started_dt, now_utc, tz_name)
        for seg_date, seg_start, seg_end, seg_sec in segments:
            task_id = _resolve_linked_task_id(conn, timer, seg_date)
            conn.execute(
                """
                INSERT INTO study_sessions (
                    subject_key, timer_key, task_id, backlog_item_id, source,
                    study_date, started_at, ended_at, duration_seconds, notes, created_at
                ) VALUES (?, ?, ?, ?, 'stopwatch', ?, ?, ?, ?, ?, ?)
                """,
                (
                    timer["subject_key"],
                    timer["timer_key"],
                    task_id,
                    backlog_item_id,
                    seg_date,
                    seg_start.isoformat(),
                    seg_end.isoformat(),
                    seg_sec,
                    notes,
                    now_iso,
                ),
            )
    else:
        acc = int(timer["accumulated_seconds"] or 0)
        if acc > 0:
            study_date = timer["active_date"] or today_str
            task_id = _resolve_linked_task_id(conn, timer, study_date)
            ended_dt = parse_iso(timer["updated_at"])
            started_dt = ended_dt - timedelta(seconds=acc)
            conn.execute(
                """
                INSERT INTO study_sessions (
                    subject_key, timer_key, task_id, backlog_item_id, source,
                    study_date, started_at, ended_at, duration_seconds, notes, created_at
                ) VALUES (?, ?, ?, ?, 'stopwatch', ?, ?, ?, ?, ?, ?)
                """,
                (
                    timer["subject_key"],
                    timer["timer_key"],
                    task_id,
                    backlog_item_id,
                    study_date,
                    started_dt.isoformat(),
                    ended_dt.isoformat(),
                    acc,
                    notes,
                    now_iso,
                ),
            )

    return total_elapsed


def _ensure_backlog_timer(conn: DBConnection, timer_key: str) -> Any | None:
    if not timer_key.startswith("backlog_"):
        return None
    try:
        backlog_id = int(timer_key.split("_", 1)[1])
    except ValueError:
        return None

    item = conn.execute(
        "SELECT * FROM backlog_items WHERE id = ?", (backlog_id,)
    ).fetchone()
    if not item:
        return None

    now_iso = utc_now_iso()
    conn.execute(
        """
        INSERT INTO timer_state (
            timer_key, subject_key, task_key, backlog_item_id, label, status,
            started_at, accumulated_seconds, active_date, updated_at
        ) VALUES (?, ?, NULL, ?, ?, 'idle', NULL, 0, NULL, ?)
        ON CONFLICT DO NOTHING
        """,
        (timer_key, item["subject_key"], backlog_id, f"Backlog: {item['task_title']}", now_iso),
    )
    return conn.execute(
        "SELECT * FROM timer_state WHERE timer_key = ?", (timer_key,)
    ).fetchone()


def _sum_task_stopwatch_seconds(conn: DBConnection, task_id: int) -> int:
    row = conn.execute(
        "SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions WHERE task_id = ? AND source = 'stopwatch'",
        (task_id,),
    ).fetchone()
    return int(row["sec"] or 0)


def _sum_backlog_stopwatch_seconds(conn: DBConnection, backlog_id: int) -> int:
    row = conn.execute(
        "SELECT COALESCE(SUM(duration_seconds), 0) AS sec FROM study_sessions WHERE backlog_item_id = ? AND source = 'stopwatch'",
        (backlog_id,),
    ).fetchone()
    return int(row["sec"] or 0)


def update_daily_task_with_ledger(
    conn: DBConnection,
    task_id: int,
    status: str | None = None,
    notes: str | None = None,
) -> dict[str, Any]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = ensure_day_initialized(conn)
    now_utc = utc_now()
    now_iso = now_utc.isoformat()

    task = conn.execute("SELECT * FROM daily_tasks WHERE id = ?", (task_id,)).fetchone()
    if not task:
        raise ValueError("Task not found")

    new_notes = notes if notes is not None else task["notes"]

    if status is None:
        conn.execute("UPDATE daily_tasks SET notes = ? WHERE id = ?", (new_notes, task_id))
    elif status == "completed":
        if task["status"] == "completed":
            # Already completed: never double-credit!
            conn.execute("UPDATE daily_tasks SET notes = ? WHERE id = ?", (new_notes, task_id))
        else:
            # Check if a stopwatch for this task is running/paused OR already logged stopwatch time
            timer = conn.execute(
                "SELECT * FROM timer_state WHERE task_key = ?", (task["task_key"],)
            ).fetchone()
            if timer and timer["status"] in ("running", "paused"):
                _flush_timer_to_session(conn, timer, tz_name, now_utc)
                conn.execute(
                    """
                    UPDATE timer_state
                    SET status = 'idle', started_at = NULL, accumulated_seconds = 0,
                        active_date = NULL, updated_at = ?
                    WHERE timer_key = ?
                    """,
                    (now_iso, timer["timer_key"]),
                )

            existing_sw_sec = _sum_task_stopwatch_seconds(conn, task_id)
            if existing_sw_sec > 0:
                # Complete using actual stopwatch seconds — do NOT add preset duration
                conn.execute(
                    """
                    UPDATE daily_tasks
                    SET status = 'completed', completion_mode = 'stopwatch',
                        credited_seconds = ?, completed_at = ?, notes = ?
                    WHERE id = ?
                    """,
                    (existing_sw_sec, now_iso, new_notes, task_id),
                )
            else:
                # Mode A: Quick Completion -> credit preset minutes once
                credit_sec = max(0, int(task["target_minutes"])) * 60
                timer_key = timer["timer_key"] if timer else task["task_key"]
                started_dt = now_utc - timedelta(seconds=credit_sec)
                if credit_sec > 0:
                    conn.execute(
                        """
                        INSERT INTO study_sessions (
                            subject_key, timer_key, task_id, backlog_item_id, source,
                            study_date, started_at, ended_at, duration_seconds, notes, created_at
                        ) VALUES (?, ?, ?, NULL, 'quick', ?, ?, ?, ?, 'Quick completion', ?)
                        """,
                        (
                            task["subject_key"],
                            timer_key,
                            task_id,
                            task["date"],
                            started_dt.isoformat(),
                            now_iso,
                            credit_sec,
                            now_iso,
                        ),
                    )
                conn.execute(
                    """
                    UPDATE daily_tasks
                    SET status = 'completed', completion_mode = 'quick',
                        credited_seconds = ?, completed_at = ?, notes = ?
                    WHERE id = ?
                    """,
                    (credit_sec, now_iso, new_notes, task_id),
                )
    elif status == "pending":
        # Explicit Undo: reverse any study_sessions credited to this task
        conn.execute("DELETE FROM study_sessions WHERE task_id = ?", (task_id,))
        conn.execute(
            """
            UPDATE daily_tasks
            SET status = 'pending', completion_mode = NULL,
                credited_seconds = 0, completed_at = NULL, notes = ?
            WHERE id = ?
            """,
            (new_notes, task_id),
        )

    updated = conn.execute("SELECT * FROM daily_tasks WHERE id = ?", (task_id,)).fetchone()
    if status in ("completed", "pending"):
        verb = "Completed" if status == "completed" else "Undid completion of"
        _record_coin_audit(
            conn,
            tz_name,
            updated["date"] if status == "completed" else today_str,
            f"{verb} task: {updated['title']}",
            "daily_task",
            task_id,
        )
    return dict(updated)


def resolve_backlog_item_with_ledger(
    conn: DBConnection,
    item_id: int,
    action: str,
    notes: str | None = None,
) -> dict[str, Any]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = ensure_day_initialized(conn)
    now_utc = utc_now()
    now_iso = now_utc.isoformat()

    item = conn.execute("SELECT * FROM backlog_items WHERE id = ?", (item_id,)).fetchone()
    if not item:
        raise ValueError("Backlog item not found")

    new_notes = notes if notes is not None else item["notes"]

    if action == "complete":
        if item["status"] == "completed":
            conn.execute("UPDATE backlog_items SET notes = ? WHERE id = ?", (new_notes, item_id))
        else:
            timer = conn.execute(
                "SELECT * FROM timer_state WHERE backlog_item_id = ?", (item_id,)
            ).fetchone()
            if timer and timer["status"] in ("running", "paused"):
                _flush_timer_to_session(conn, timer, tz_name, now_utc)
                conn.execute(
                    """
                    UPDATE timer_state
                    SET status = 'idle', started_at = NULL, accumulated_seconds = 0,
                        active_date = NULL, updated_at = ?
                    WHERE timer_key = ?
                    """,
                    (now_iso, timer["timer_key"]),
                )

            existing_sw_sec = _sum_backlog_stopwatch_seconds(conn, item_id)
            if existing_sw_sec > 0:
                conn.execute(
                    """
                    UPDATE backlog_items
                    SET status = 'completed', completion_mode = 'stopwatch',
                        credited_seconds = ?, resolved_date = ?, resolved_at = ?, notes = ?
                    WHERE id = ?
                    """,
                    (existing_sw_sec, today_str, now_iso, new_notes, item_id),
                )
            else:
                credit_sec = max(0, int(item["original_target_minutes"])) * 60
                started_dt = now_utc - timedelta(seconds=credit_sec)
                if credit_sec > 0:
                    conn.execute(
                        """
                        INSERT INTO study_sessions (
                            subject_key, timer_key, task_id, backlog_item_id, source,
                            study_date, started_at, ended_at, duration_seconds, notes, created_at
                        ) VALUES (?, ?, NULL, ?, 'quick', ?, ?, ?, ?, 'Backlog quick completion', ?)
                        """,
                        (
                            item["subject_key"],
                            f"backlog_{item_id}",
                            item_id,
                            today_str,
                            started_dt.isoformat(),
                            now_iso,
                            credit_sec,
                            now_iso,
                        ),
                    )
                conn.execute(
                    """
                    UPDATE backlog_items
                    SET status = 'completed', completion_mode = 'quick',
                        credited_seconds = ?, resolved_date = ?, resolved_at = ?, notes = ?
                    WHERE id = ?
                    """,
                    (credit_sec, today_str, now_iso, new_notes, item_id),
                )
    elif action == "skip":
        conn.execute("DELETE FROM study_sessions WHERE backlog_item_id = ?", (item_id,))
        conn.execute(
            """
            UPDATE backlog_items
            SET status = 'skipped', completion_mode = NULL, credited_seconds = 0,
                resolved_date = ?, resolved_at = ?, notes = ?
            WHERE id = ?
            """,
            (today_str, now_iso, new_notes, item_id),
        )
    elif action == "reopen":
        conn.execute("DELETE FROM study_sessions WHERE backlog_item_id = ?", (item_id,))
        conn.execute(
            """
            UPDATE backlog_items
            SET status = 'pending', completion_mode = NULL, credited_seconds = 0,
                resolved_date = NULL, resolved_at = NULL, notes = ?
            WHERE id = ?
            """,
            (new_notes, item_id),
        )

    updated = conn.execute(
        """
        SELECT b.*, COALESCE(s.short_name, b.subject_key) AS subject_name
        FROM backlog_items b
        LEFT JOIN subjects s ON s.key = b.subject_key
        WHERE b.id = ?
        """,
        (item_id,),
    ).fetchone()
    if action in ("complete", "skip", "reopen"):
        _record_coin_audit(
            conn,
            tz_name,
            today_str,
            f"Backlog {action}: {updated['task_title']}",
            "backlog_item",
            item_id,
        )
    return dict(updated)


def handle_timer_action(
    conn: DBConnection,
    timer_key: str,
    action: str,
    force_switch: bool = False,
    discard_current: bool = False,
    complete_task: bool = False,
) -> dict[str, Any]:
    conn.lock_timer_rows()
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = ensure_day_initialized(conn)
    now_utc = utc_now()
    now_iso = now_utc.isoformat()

    target = conn.execute(
        "SELECT * FROM timer_state WHERE timer_key = ?", (timer_key,)
    ).fetchone()
    if not target:
        target = _ensure_backlog_timer(conn, timer_key)
    if not target:
        raise ValueError(f"Unknown timer_key: {timer_key}")

    if action in ("start", "resume"):
        # Double-counting prevention: never start stopwatch for an already completed task
        if target["task_key"]:
            linked_task = conn.execute(
                "SELECT id, status, title FROM daily_tasks WHERE date = ? AND task_key = ?",
                (today_str, target["task_key"]),
            ).fetchone()
            if linked_task and linked_task["status"] == "completed":
                raise ValueError(
                    f"'{linked_task['title']}' is already completed. Undo completion first to use its stopwatch."
                )
        if target["backlog_item_id"]:
            linked_bl = conn.execute(
                "SELECT id, status, task_title FROM backlog_items WHERE id = ?",
                (target["backlog_item_id"],),
            ).fetchone()
            if linked_bl and linked_bl["status"] != "pending":
                raise ValueError(
                    f"'{linked_bl['task_title']}' is already resolved. Restore it to pending first."
                )

        other_running = conn.execute(
            "SELECT * FROM timer_state WHERE status = 'running' AND timer_key != ?",
            (timer_key,),
        ).fetchone()
        if other_running:
            if not force_switch:
                return {
                    "conflict": True,
                    "active_timer": {
                        "timer_key": other_running["timer_key"],
                        "subject_key": other_running["subject_key"],
                        "label": other_running["label"],
                        "current_elapsed_seconds": _compute_timer_elapsed(other_running, now_utc),
                    },
                }
            other_elapsed = _compute_timer_elapsed(other_running, now_utc)
            conn.execute(
                """
                UPDATE timer_state
                SET status = 'paused', started_at = NULL, accumulated_seconds = ?,
                    active_date = COALESCE(active_date, ?), updated_at = ?
                WHERE timer_key = ?
                """,
                (other_elapsed, today_str, now_iso, other_running["timer_key"]),
            )

        if target["status"] == "running":
            return {"conflict": False, "timers": serialize_timers(conn)}

        conn.execute(
            """
            UPDATE timer_state
            SET status = 'running', started_at = ?, active_date = COALESCE(active_date, ?), updated_at = ?
            WHERE timer_key = ?
            """,
            (now_iso, today_str, now_iso, timer_key),
        )

    elif action == "pause":
        if target["status"] == "running":
            elapsed = _compute_timer_elapsed(target, now_utc)
            conn.execute(
                """
                UPDATE timer_state
                SET status = 'paused', started_at = NULL, accumulated_seconds = ?,
                    active_date = COALESCE(active_date, ?), updated_at = ?
                WHERE timer_key = ?
                """,
                (elapsed, today_str, now_iso, timer_key),
            )

    elif action == "stop":
        _flush_timer_to_session(conn, target, tz_name, now_utc)
        conn.execute(
            """
            UPDATE timer_state
            SET status = 'idle', started_at = NULL, accumulated_seconds = 0,
                active_date = NULL, updated_at = ?
            WHERE timer_key = ?
            """,
            (now_iso, timer_key),
        )
        if complete_task and target["task_key"]:
            linked_task = conn.execute(
                "SELECT id, status FROM daily_tasks WHERE date = ? AND task_key = ?",
                (today_str, target["task_key"]),
            ).fetchone()
            if linked_task and linked_task["status"] != "completed":
                sw_sec = _sum_task_stopwatch_seconds(conn, linked_task["id"])
                conn.execute(
                    """
                    UPDATE daily_tasks
                    SET status = 'completed', completion_mode = 'stopwatch',
                        credited_seconds = ?, completed_at = ?
                    WHERE id = ?
                    """,
                    (sw_sec, now_iso, linked_task["id"]),
                )
        elif complete_task and target["backlog_item_id"]:
            bl = conn.execute(
                "SELECT id, status FROM backlog_items WHERE id = ?",
                (target["backlog_item_id"],),
            ).fetchone()
            if bl and bl["status"] == "pending":
                sw_sec = _sum_backlog_stopwatch_seconds(conn, bl["id"])
                conn.execute(
                    """
                    UPDATE backlog_items
                    SET status = 'completed', completion_mode = 'stopwatch',
                        credited_seconds = ?, resolved_date = ?, resolved_at = ?
                    WHERE id = ?
                    """,
                    (sw_sec, today_str, now_iso, bl["id"]),
                )

    elif action == "reset":
        if not discard_current:
            _flush_timer_to_session(conn, target, tz_name, now_utc)
        conn.execute(
            """
            UPDATE timer_state
            SET status = 'idle', started_at = NULL, accumulated_seconds = 0,
                active_date = NULL, updated_at = ?
            WHERE timer_key = ?
            """,
            (now_iso, timer_key),
        )
    else:
        raise ValueError(f"Unsupported timer action: {action}")

    if action == "stop" or (action == "reset" and not discard_current):
        _record_coin_audit(
            conn,
            tz_name,
            today_str,
            f"Stopwatch {action}: {target['label']}",
            "timer",
            timer_key,
        )

    return {"conflict": False, "timers": serialize_timers(conn)}


def compute_study_streak(
    conn: DBConnection,
    today_str: str,
    min_minutes: int,
    by_date_seconds: dict[str, int],
) -> int:
    min_sec = max(1, min_minutes) * 60
    today_d = date.fromisoformat(today_str)
    streak = 0

    if by_date_seconds.get(today_str, 0) >= min_sec:
        cursor_d = today_d
    else:
        cursor_d = today_d - timedelta(days=1)

    settings = get_settings_row(conn)
    start_d = date.fromisoformat(settings["start_date"] or DEFAULT_START_DATE)

    while cursor_d >= start_d:
        if by_date_seconds.get(cursor_d.isoformat(), 0) >= min_sec:
            streak += 1
            cursor_d -= timedelta(days=1)
        else:
            break

    return streak


def enrich_backlog_item(row: Any, today_str: str) -> dict[str, Any]:
    d = dict(row)
    origin_d = date.fromisoformat(d["origin_date"])
    today_d = date.fromisoformat(today_str)
    age_days = max(0, (today_d - origin_d).days)
    if age_days == 0:
        age_label = "Created today"
    elif age_days == 1:
        age_label = "1 day old"
    else:
        age_label = f"{age_days} days old"
    d["age_days"] = age_days
    d["age_label"] = age_label
    d["carry_forward_count"] = int(d.get("carry_forward_count") or age_days)
    return d


def list_journal_entries(
    conn: DBConnection,
    search_q: str | None = None,
    date_filter: str | None = None,
) -> list[dict[str, Any]]:
    query = "SELECT * FROM study_journal_entries"
    conds = []
    params: list[Any] = []
    if date_filter:
        conds.append("entry_date = ?")
        params.append(date_filter)
    if search_q and search_q.strip():
        like = f"%{search_q.strip()}%"
        conds.append(
            "(LOWER(studied_text) LIKE LOWER(?) OR LOWER(understood_text) LIKE LOWER(?) "
            "OR LOWER(difficult_text) LIKE LOWER(?) OR LOWER(revise_text) LIKE LOWER(?) "
            "OR LOWER(improve_text) LIKE LOWER(?) OR LOWER(general_notes) LIKE LOWER(?))"
        )
        params.extend([like, like, like, like, like, like])
    if conds:
        query += " WHERE " + " AND ".join(conds)
    query += " ORDER BY entry_date DESC, id DESC"
    return [dict(r) for r in conn.execute(query, params).fetchall()]


def create_journal_entry(conn: DBConnection, data: dict[str, Any]) -> dict[str, Any]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    entry_date = data.get("entry_date") or local_today_str(tz_name)
    now_iso = utc_now_iso()
    row = conn.execute(
        """
        INSERT INTO study_journal_entries (
            entry_date, studied_text, understood_text, difficult_text,
            revise_text, improve_text, general_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *
        """,
        (
            entry_date,
            (data.get("studied_text") or "").strip(),
            (data.get("understood_text") or "").strip(),
            (data.get("difficult_text") or "").strip(),
            (data.get("revise_text") or "").strip(),
            (data.get("improve_text") or "").strip(),
            (data.get("general_notes") or "").strip(),
            now_iso,
            now_iso,
        ),
    ).fetchone()
    return dict(row)


def update_journal_entry(conn: DBConnection, entry_id: int, updates: dict[str, Any]) -> dict[str, Any]:
    existing = conn.execute(
        "SELECT * FROM study_journal_entries WHERE id = ?", (entry_id,)
    ).fetchone()
    if not existing:
        raise ValueError("Journal entry not found")

    cols = []
    vals = []
    for col in (
        "entry_date",
        "studied_text",
        "understood_text",
        "difficult_text",
        "revise_text",
        "improve_text",
        "general_notes",
    ):
        if col in updates and updates[col] is not None:
            cols.append(f"{col} = ?")
            vals.append(updates[col].strip() if isinstance(updates[col], str) else updates[col])
    cols.append("updated_at = ?")
    vals.append(utc_now_iso())
    vals.append(entry_id)

    conn.execute(f"UPDATE study_journal_entries SET {', '.join(cols)} WHERE id = ?", vals)
    return dict(
        conn.execute("SELECT * FROM study_journal_entries WHERE id = ?", (entry_id,)).fetchone()
    )


def delete_journal_entry(conn: DBConnection, entry_id: int) -> None:
    res = conn.execute("DELETE FROM study_journal_entries WHERE id = ?", (entry_id,))
    if res.rowcount == 0:
        raise ValueError("Journal entry not found")


def list_dsa_revision_history(conn: DBConnection) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT * FROM dsa_revision_history ORDER BY revision_date DESC"
    ).fetchall()
    return [dict(r) for r in rows]


def get_day_payload(conn: DBConnection, date_str: str | None = None) -> dict[str, Any]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = ensure_day_initialized(conn)
    target_date = date_str or today_str
    start_str = settings["start_date"] or DEFAULT_START_DATE

    summary = conn.execute(
        "SELECT * FROM daily_summaries WHERE date = ?", (target_date,)
    ).fetchone()

    subjects = get_subjects_map(conn)
    tasks_rows = conn.execute(
        "SELECT * FROM daily_tasks WHERE date = ? ORDER BY sort_order ASC, id ASC",
        (target_date,),
    ).fetchall()

    dsa_rows = conn.execute(
        "SELECT * FROM dsa_questions WHERE date = ?", (target_date,)
    ).fetchall()
    dsa_by_task = {r["task_id"]: dict(r) for r in dsa_rows}

    tasks = []
    for t in tasks_rows:
        t_dict = dict(t)
        q = dsa_by_task.get(t["id"])
        if q:
            q["is_revision"] = bool(q["is_revision"])
        t_dict["dsa_details"] = q
        tasks.append(t_dict)

    breakdown = get_study_breakdown(
        conn, include_active_timers=True, tz_name=tz_name
    )
    committed_breakdown = get_study_breakdown(
        conn, include_active_timers=False, tz_name=tz_name
    )
    by_date = breakdown["total_by_date"]
    by_date_subj = breakdown["total_by_date_subj"]
    committed_by_date = committed_breakdown["total_by_date"]
    checklist_seconds = breakdown["checklist_by_date"].get(target_date, 0)
    stopwatch_seconds = breakdown["stopwatch_by_date"].get(target_date, 0)
    extra_seconds = breakdown["extra_by_date"].get(target_date, 0)
    studied_seconds = by_date.get(target_date, 0)
    lifetime_total_seconds = sum(
        sec for d, sec in by_date.items() if d >= start_str
    )
    subject_seconds = by_date_subj.get(target_date, {})
    extra_entries = list_manual_study_entries(conn, target_date)
    journal_entries = list_journal_entries(conn, date_filter=target_date)

    daily_target_minutes = (
        int(summary["daily_target_minutes"])
        if summary
        else compute_effective_daily_target(settings, subjects, target_date)
    )
    daily_target_seconds = daily_target_minutes * 60
    remaining_seconds = max(0, daily_target_seconds - studied_seconds)
    progress_pct = (
        round((studied_seconds / daily_target_seconds) * 100, 1)
        if daily_target_seconds > 0
        else 0.0
    )

    completed_count = sum(1 for t in tasks if t["status"] == "completed")
    pending_count = sum(1 for t in tasks if t["status"] == "pending")

    backlog_pending_count = conn.execute(
        "SELECT COUNT(*) AS cnt FROM backlog_items WHERE status = 'pending'"
    ).fetchone()["cnt"]

    backlog_created_from_day = [
        enrich_backlog_item(r, today_str)
        for r in conn.execute(
            """
            SELECT b.*, COALESCE(s.short_name, b.subject_key) AS subject_name
            FROM backlog_items b
            LEFT JOIN subjects s ON s.key = b.subject_key
            WHERE b.origin_date = ?
            ORDER BY b.id ASC
            """,
            (target_date,),
        ).fetchall()
    ]

    # Semester countdown
    days_until_sem4: int | None = None
    total_holiday_days = 0
    elapsed_holiday_days = 0
    countdown_progress_percent = 0.0
    if settings["semester_start_date"]:
        sem_d = date.fromisoformat(settings["semester_start_date"])
        cur_d = date.fromisoformat(today_str)
        start_d_obj = date.fromisoformat(start_str)
        days_until_sem4 = (sem_d - cur_d).days
        total_holiday_days = max(1, (sem_d - start_d_obj).days)
        elapsed_holiday_days = max(0, min(total_holiday_days, (cur_d - start_d_obj).days))
        countdown_progress_percent = min(
            100.0, round((elapsed_holiday_days / total_holiday_days) * 100, 1)
        )

    sql_completed_days = conn.execute(
        """
        SELECT COUNT(*) AS cnt FROM (
            SELECT date
            FROM daily_tasks
            WHERE subject_key = 'sql' AND task_key IN ('sql_s1', 'sql_s2')
            GROUP BY date
            HAVING SUM(CASE WHEN status != 'completed' THEN 1 ELSE 0 END) = 0
        ) AS sql_done_days
        """
    ).fetchone()["cnt"]
    start_d = date.fromisoformat(start_str)
    holiday_day_num = max(1, (date.fromisoformat(target_date) - start_d).days + 1)
    sem_date_str = settings["semester_start_date"] or "2027-01-08"
    sql_target_days = max(1, (date.fromisoformat(sem_date_str) - start_d).days + 1)

    streak = compute_study_streak(
        conn, today_str, int(settings["streak_min_minutes"]), by_date
    )
    coin_summary = compute_coin_summary(conn, committed_by_date, today_str)
    scores_summary = compute_daily_scores(
        conn,
        by_date,
        today_str,
        int(settings["score_min_minutes"] or 60),
        int(settings["daily_target_minutes"] or 405),
    )
    consistency_summary = compute_consistency_and_streaks(
        conn,
        by_date,
        today_str,
        start_str,
        int(settings["streak_min_minutes"] or 60),
        int(settings["weekly_consistency_min_minutes"] or 60),
        int(settings["daily_target_minutes"] or 405),
    )
    msg_idx = date.fromisoformat(target_date).toordinal() % len(MOTIVATIONAL_MESSAGES)
    semester_period = "semester4" if target_date >= sem_date_str else "holiday"

    return {
        "date": target_date,
        "today": today_str,
        "is_today": target_date == today_str,
        "semester_period": semester_period,
        "revision_topic": summary["revision_topic"] if summary else None,
        "notes": summary["notes"] if summary else "",
        "daily_target_minutes": daily_target_minutes,
        "checklist_seconds": checklist_seconds,
        "stopwatch_seconds": stopwatch_seconds,
        "extra_seconds": extra_seconds,
        "studied_seconds": studied_seconds,
        "remaining_seconds": remaining_seconds,
        "progress_percent": progress_pct,
        "extra_entries": extra_entries,
        "journal_entries": journal_entries,
        "lifetime_total_seconds": lifetime_total_seconds,
        "subject_seconds": subject_seconds,
        "completed_tasks_count": completed_count,
        "pending_tasks_count": pending_count,
        "backlog_pending_count": backlog_pending_count,
        "backlog_created_from_day": backlog_created_from_day,
        "days_until_sem4": days_until_sem4,
        "semester_start_date": settings["semester_start_date"],
        "total_holiday_days": total_holiday_days,
        "elapsed_holiday_days": elapsed_holiday_days,
        "countdown_progress_percent": countdown_progress_percent,
        "streak_days": streak,
        "streak_min_minutes": int(settings["streak_min_minutes"]),
        "coin_summary": {
            "total_coins": coin_summary["total_coins"],
            "coins_today": coin_summary["coins_today"],
            "coins_this_week": coin_summary["coins_this_week"],
            "coins_earned_on_date": coin_summary["coins_by_date"].get(target_date, 0),
            "remaining_minutes_toward_next": coin_summary["remaining_minutes_toward_next"],
            "total_eligible_minutes": coin_summary["total_eligible_minutes"],
        },
        "daily_score": {
            "score": scores_summary["scores_by_date"].get(target_date, {"score": 0.0})["score"],
            "today_score": scores_summary["today_score"],
            "yesterday_score": scores_summary["yesterday_score"],
            "weekly_average_score": scores_summary["weekly_average_score"],
            "best_score": scores_summary["best_score"],
            "formula": scores_summary["formula"],
        },
        "weekly_consistency": {
            "weekly_consistency_percent": consistency_summary["weekly_consistency_percent"],
            "days_meeting_min_this_week": consistency_summary["days_meeting_min_this_week"],
            "days_studied_this_week": consistency_summary["days_studied_this_week"],
            "consistency_min_minutes": consistency_summary["consistency_min_minutes"],
            "longest_streak_days": consistency_summary["longest_streak_days"],
            "total_qualifying_days": consistency_summary["total_qualifying_days"],
        },
        "sql_progress": {
            "completed_days": int(sql_completed_days),
            "target_days": sql_target_days,
            "holiday_day_number": holiday_day_num,
            "active_for_date": is_sql_active_for_date(settings, subjects, target_date),
            "until_date": sem_date_str,
        },
        "motivational_message": MOTIVATIONAL_MESSAGES[msg_idx],
        "tasks": tasks,
        "timers": serialize_timers(conn),
        "subjects": [
            {
                "key": s["key"],
                "name": s["name"],
                "short_name": s["short_name"],
                "daily_target_minutes": int(s["daily_target_minutes"]),
                "enabled": bool(s["enabled"]),
                "sort_order": int(s["sort_order"]),
            }
            for s in subjects.values()
        ],
    }


def get_analytics_payload(
    conn: DBConnection,
    range_type: str = "all",
    custom_start: str | None = None,
    custom_end: str | None = None,
    period: str = "all",
) -> dict[str, Any]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = ensure_day_initialized(conn)
    today_d = date.fromisoformat(today_str)
    start_str = settings["start_date"] or DEFAULT_START_DATE
    sem_date_str = settings["semester_start_date"] or "2027-01-08"

    breakdown = get_study_breakdown(
        conn, include_active_timers=True, tz_name=tz_name
    )
    committed_breakdown = get_study_breakdown(
        conn, include_active_timers=False, tz_name=tz_name
    )
    by_date = breakdown["total_by_date"]
    by_date_subj = breakdown["total_by_date_subj"]
    committed_by_date = committed_breakdown["total_by_date"]
    checklist_by_date = breakdown["checklist_by_date"]
    stopwatch_by_date = breakdown["stopwatch_by_date"]
    extra_by_date = breakdown["extra_by_date"]

    # Determine filter window
    if range_type == "today":
        filter_start = today_str
        filter_end = today_str
    elif range_type == "7d":
        filter_start = max(start_str, (today_d - timedelta(days=6)).isoformat())
        filter_end = today_str
    elif range_type == "30d":
        filter_start = max(start_str, (today_d - timedelta(days=29)).isoformat())
        filter_end = today_str
    elif range_type == "custom" and custom_start and custom_end:
        filter_start = min(custom_start, custom_end)
        filter_end = max(custom_start, custom_end)
    else:
        range_type = "all"
        filter_start = min([start_str] + list(by_date.keys())) if by_date else start_str
        filter_end = today_str

    # Apply semester period filter if requested
    if period == "holiday":
        day_before_sem = (date.fromisoformat(sem_date_str) - timedelta(days=1)).isoformat()
        filter_end = min(filter_end, day_before_sem)
    elif period == "semester4":
        filter_start = max(filter_start, sem_date_str)

    # Lifetime totals (since start_str)
    lifetime_total_sec = sum(sec for d, sec in by_date.items() if d >= start_str)
    lifetime_checklist_sec = sum(sec for d, sec in checklist_by_date.items() if d >= start_str)
    lifetime_stopwatch_sec = sum(sec for d, sec in stopwatch_by_date.items() if d >= start_str)
    lifetime_extra_sec = sum(sec for d, sec in extra_by_date.items() if d >= start_str)
    lifetime_by_subject: dict[str, int] = {
        "dsa": 0,
        "deep_learning": 0,
        "advanced_ml": 0,
        "sql": 0,
        "english": 0,
        "other": 0,
    }
    for d, subj_map in by_date_subj.items():
        if d < start_str:
            continue
        for skey, sec in subj_map.items():
            lifetime_by_subject[skey] = lifetime_by_subject.get(skey, 0) + sec

    total_dsa_completed = conn.execute(
        """
        SELECT COUNT(*) AS cnt FROM daily_tasks
        WHERE task_type IN ('dsa_new', 'dsa_revision') AND status = 'completed'
        """
    ).fetchone()["cnt"]
    total_revision_completed = conn.execute(
        """
        SELECT COUNT(*) AS cnt FROM daily_tasks
        WHERE task_type = 'dsa_revision' AND status = 'completed'
        """
    ).fetchone()["cnt"]

    total_tasks_all = conn.execute("SELECT COUNT(*) AS cnt FROM daily_tasks").fetchone()["cnt"]
    completed_tasks_all = conn.execute(
        "SELECT COUNT(*) AS cnt FROM daily_tasks WHERE status = 'completed'"
    ).fetchone()["cnt"]
    overall_completion_pct = (
        round((completed_tasks_all / total_tasks_all) * 100, 1)
        if total_tasks_all > 0
        else 0.0
    )

    summaries = {
        r["date"]: int(r["daily_target_minutes"])
        for r in conn.execute("SELECT date, daily_target_minutes FROM daily_summaries").fetchall()
    }
    default_target_min = int(settings["daily_target_minutes"])

    # Filtered range series (only dates that have summaries or recorded study)
    recorded_dates = sorted(
        d
        for d in set(list(summaries.keys()) + list(by_date.keys()))
        if filter_start <= d <= filter_end
    )

    daily_series: list[dict[str, Any]] = []
    filtered_by_subject: dict[str, int] = {
        "dsa": 0,
        "deep_learning": 0,
        "advanced_ml": 0,
        "sql": 0,
        "english": 0,
        "other": 0,
    }
    filtered_total_sec = 0
    filtered_target_sec = 0
    filtered_checklist_sw_sec = 0
    filtered_extra_sec = 0

    for d_str in recorded_dates:
        d_obj = date.fromisoformat(d_str)
        tot_sec = by_date.get(d_str, 0)
        chk_sec = checklist_by_date.get(d_str, 0)
        sw_sec = stopwatch_by_date.get(d_str, 0)
        ext_sec = extra_by_date.get(d_str, 0)
        t_min = summaries.get(d_str, default_target_min if d_str >= start_str else 0)
        t_sec = t_min * 60

        filtered_total_sec += tot_sec
        filtered_target_sec += t_sec
        filtered_checklist_sw_sec += chk_sec + sw_sec
        filtered_extra_sec += ext_sec

        subj_map = by_date_subj.get(d_str, {})
        for skey, ssec in subj_map.items():
            filtered_by_subject[skey] = filtered_by_subject.get(skey, 0) + ssec

        pct = round((tot_sec / t_sec) * 100, 1) if t_sec > 0 else 0.0
        daily_series.append(
            {
                "date": d_str,
                "label": d_obj.strftime("%d %b"),
                "total_seconds": tot_sec,
                "total_hours": round(tot_sec / 3600, 2),
                "checklist_hours": round(chk_sec / 3600, 2),
                "stopwatch_hours": round(sw_sec / 3600, 2),
                "extra_hours": round(ext_sec / 3600, 2),
                "target_hours": round(t_min / 60, 2),
                "completion_percent": pct,
                "subjects": {
                    k: round(subj_map.get(k, 0) / 3600, 2)
                    for k in ("dsa", "deep_learning", "advanced_ml", "sql", "english", "other")
                },
            }
        )

    subject_distribution = []
    for skey in ("dsa", "deep_learning", "advanced_ml", "sql", "english", "other"):
        sec = filtered_by_subject.get(skey, 0)
        pct = round((sec / filtered_total_sec) * 100, 1) if filtered_total_sec > 0 else 0.0
        subject_distribution.append(
            {
                "key": skey,
                "name": SUBJECT_DISPLAY_NAMES.get(skey, skey),
                "seconds": sec,
                "hours": round(sec / 3600, 2),
                "percentage": pct,
            }
        )

    target_completion = {
        "target_hours": round(filtered_target_sec / 3600, 2),
        "checklist_stopwatch_hours": round(filtered_checklist_sw_sec / 3600, 2),
        "extra_hours": round(filtered_extra_sec / 3600, 2),
        "total_actual_hours": round(filtered_total_sec / 3600, 2),
        "completion_percent": (
            round((filtered_total_sec / filtered_target_sec) * 100, 1)
            if filtered_target_sec > 0
            else 0.0
        ),
    }

    # Weekly analytics (rolling 7 days ending today, actual vs target)
    week_start_d = today_d - timedelta(days=6)
    week_days: list[dict[str, Any]] = []
    week_total_sec = 0
    week_by_subject: dict[str, int] = {
        "dsa": 0,
        "deep_learning": 0,
        "advanced_ml": 0,
        "sql": 0,
        "english": 0,
        "other": 0,
    }
    most_productive_day: dict[str, Any] | None = None

    for i in range(7):
        d = week_start_d + timedelta(days=i)
        d_str = d.isoformat()
        if d_str < start_str and d_str not in by_date:
            continue
        sec = by_date.get(d_str, 0)
        t_min = summaries.get(d_str, default_target_min if d_str >= start_str else 0)
        subj_map = by_date_subj.get(d_str, {})
        week_total_sec += sec
        for skey, ssec in subj_map.items():
            week_by_subject[skey] = week_by_subject.get(skey, 0) + ssec

        day_entry = {
            "date": d_str,
            "label": d.strftime("%d %b"),
            "total_seconds": sec,
            "hours": round(sec / 3600, 2),
            "target_hours": round(t_min / 60, 2),
            "extra_hours": round(extra_by_date.get(d_str, 0) / 3600, 2),
            "subjects": {k: round(subj_map.get(k, 0) / 3600, 2) for k in week_by_subject},
        }
        week_days.append(day_entry)
        if most_productive_day is None or sec > most_productive_day["total_seconds"]:
            most_productive_day = {
                "date": d_str,
                "total_seconds": sec,
                "hours": round(sec / 3600, 2),
            }

    active_week_days = max(1, len(week_days))
    week_daily_avg_sec = round(week_total_sec / active_week_days)

    # Monthly analytics (current calendar month in Asia/Kolkata)
    month_start_d = today_d.replace(day=1)
    month_start_str = month_start_d.isoformat()
    month_total_sec = 0
    month_by_subject: dict[str, int] = {
        "dsa": 0,
        "deep_learning": 0,
        "advanced_ml": 0,
        "sql": 0,
        "english": 0,
        "other": 0,
    }
    for d_str, sec in by_date.items():
        if month_start_str <= d_str <= today_str:
            month_total_sec += sec
            for skey, ssec in by_date_subj.get(d_str, {}).items():
                month_by_subject[skey] = month_by_subject.get(skey, 0) + ssec

    active_lifetime_days = max(
        1, (today_d - date.fromisoformat(start_str)).days + 1
    )
    lifetime_daily_avg_sec = round(lifetime_total_sec / active_lifetime_days)

    week_dsa_completed = conn.execute(
        """
        SELECT COUNT(*) AS cnt FROM daily_tasks
        WHERE task_type IN ('dsa_new', 'dsa_revision')
          AND status = 'completed'
          AND date >= ? AND date <= ?
        """,
        (week_start_d.isoformat(), today_str),
    ).fetchone()["cnt"]

    backlog_remaining = conn.execute(
        "SELECT COUNT(*) AS cnt FROM backlog_items WHERE status = 'pending'"
    ).fetchone()["cnt"]

    task_counts = {
        r["date"]: {"completed": int(r["completed_cnt"]), "total": int(r["total_cnt"])}
        for r in conn.execute(
            """
            SELECT date,
                   SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_cnt,
                   COUNT(*) AS total_cnt
            FROM daily_tasks
            GROUP BY date
            """
        ).fetchall()
    }

    all_dates = sorted(set(list(by_date.keys()) + list(summaries.keys())))
    calendar_days = []
    streak_min_sec = int(settings["streak_min_minutes"]) * 60
    for d_str in all_dates:
        sec = by_date.get(d_str, 0)
        target_min = summaries.get(d_str, default_target_min)
        tc = task_counts.get(d_str, {"completed": 0, "total": 0})
        calendar_days.append(
            {
                "date": d_str,
                "total_seconds": sec,
                "hours": round(sec / 3600, 2),
                "target_minutes": target_min,
                "target_met": target_min > 0 and sec >= target_min * 60,
                "streak_met": sec >= streak_min_sec,
                "completed_tasks": tc["completed"],
                "total_tasks": tc["total"],
            }
        )

    today_payload = get_day_payload(conn, today_str)
    today_total_tasks = today_payload["completed_tasks_count"] + today_payload["pending_tasks_count"]
    today_task_pct = (
        round((today_payload["completed_tasks_count"] / today_total_tasks) * 100, 1)
        if today_total_tasks > 0
        else 0.0
    )

    coin_summary = compute_coin_summary(conn, committed_by_date, today_str)
    scores_summary = compute_daily_scores(
        conn,
        by_date,
        today_str,
        int(settings["score_min_minutes"] or 60),
        default_target_min,
    )
    consistency_summary = compute_consistency_and_streaks(
        conn,
        by_date,
        today_str,
        start_str,
        int(settings["streak_min_minutes"] or 60),
        int(settings["weekly_consistency_min_minutes"] or 60),
        default_target_min,
    )
    personal_best = compute_personal_bests(
        conn,
        by_date,
        scores_summary,
        consistency_summary,
        coin_summary,
        today_str,
    )

    prev_week_start = (week_start_d - timedelta(days=7)).isoformat()
    prev_week_end = (week_start_d - timedelta(days=1)).isoformat()
    prev_week_total_sec = sum(
        sec for d_str, sec in by_date.items() if prev_week_start <= d_str <= prev_week_end
    )
    week_delta_pct = (
        round(((week_total_sec - prev_week_total_sec) / prev_week_total_sec) * 100, 1)
        if prev_week_total_sec > 0
        else None
    )
    week_revisions = conn.execute(
        """
        SELECT COUNT(*) AS cnt FROM daily_tasks
        WHERE task_type = 'dsa_revision' AND status = 'completed'
          AND date >= ? AND date <= ?
        """,
        (week_start_d.isoformat(), today_str),
    ).fetchone()["cnt"]
    week_backlog_created = conn.execute(
        "SELECT COUNT(*) AS cnt FROM backlog_items WHERE origin_date >= ? AND origin_date <= ?",
        (week_start_d.isoformat(), today_str),
    ).fetchone()["cnt"]
    week_backlog_completed = conn.execute(
        "SELECT COUNT(*) AS cnt FROM backlog_items WHERE status = 'completed' AND resolved_date >= ? AND resolved_date <= ?",
        (week_start_d.isoformat(), today_str),
    ).fetchone()["cnt"]

    return {
        "filter": {
            "range_type": range_type,
            "period": period,
            "start_date": filter_start,
            "end_date": filter_end,
            "total_seconds": filtered_total_sec,
            "has_data": filtered_total_sec > 0 or len(daily_series) > 0,
        },
        "daily_series": daily_series,
        "subject_distribution": subject_distribution,
        "target_completion": target_completion,
        "today": {
            "date": today_str,
            "studied_seconds": today_payload["studied_seconds"],
            "checklist_seconds": today_payload["checklist_seconds"],
            "stopwatch_seconds": today_payload["stopwatch_seconds"],
            "extra_seconds": today_payload["extra_seconds"],
            "daily_target_minutes": today_payload["daily_target_minutes"],
            "subject_seconds": today_payload["subject_seconds"],
            "completed_tasks_count": today_payload["completed_tasks_count"],
            "pending_tasks_count": today_payload["pending_tasks_count"],
            "backlog_pending_count": today_payload["backlog_pending_count"],
            "task_completion_percent": today_task_pct,
        },
        "lifetime": {
            "start_date": start_str,
            "total_seconds": lifetime_total_sec,
            "checklist_seconds": lifetime_checklist_sec,
            "stopwatch_seconds": lifetime_stopwatch_sec,
            "extra_seconds": lifetime_extra_sec,
            "daily_average_seconds": lifetime_daily_avg_sec,
            "by_subject_seconds": lifetime_by_subject,
            "completed_dsa_questions": int(total_dsa_completed),
            "completed_revision_questions": int(total_revision_completed),
            "task_completion_percent": overall_completion_pct,
            "streak_days": today_payload["streak_days"],
            "total_eligible_minutes": coin_summary["total_eligible_minutes"],
            "total_coins": coin_summary["total_coins"],
        },
        "weekly": {
            "start_date": week_start_d.isoformat(),
            "end_date": today_str,
            "total_seconds": week_total_sec,
            "prev_week_total_seconds": prev_week_total_sec,
            "delta_vs_prev_week_percent": week_delta_pct,
            "daily_average_seconds": week_daily_avg_sec,
            "most_productive_day": most_productive_day,
            "by_subject_seconds": week_by_subject,
            "completed_dsa_questions": int(week_dsa_completed),
            "completed_revisions": int(week_revisions),
            "backlog_created": int(week_backlog_created),
            "backlog_completed": int(week_backlog_completed),
            "backlog_remaining": int(backlog_remaining),
            "average_score": scores_summary["weekly_average_score"],
            "consistency_percent": consistency_summary["weekly_consistency_percent"],
            "coins_earned": coin_summary["coins_this_week"],
            "days": week_days,
        },
        "monthly": {
            "month_label": today_d.strftime("%B %Y"),
            "start_date": month_start_str,
            "end_date": today_str,
            "total_seconds": month_total_sec,
            "by_subject_seconds": month_by_subject,
        },
        "coins": coin_summary,
        "scores": {
            "today_score": scores_summary["today_score"],
            "yesterday_score": scores_summary["yesterday_score"],
            "weekly_average_score": scores_summary["weekly_average_score"],
            "best_score": scores_summary["best_score"],
            "formula": scores_summary["formula"],
            "history": scores_summary["history"],
        },
        "consistency": consistency_summary,
        "personal_best": personal_best,
        "calendar": calendar_days,
    }


def get_history_list(conn: DBConnection) -> list[dict[str, Any]]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = ensure_day_initialized(conn)
    breakdown = get_study_breakdown(
        conn, include_active_timers=True, tz_name=tz_name
    )
    committed_breakdown = get_study_breakdown(
        conn, include_active_timers=False, tz_name=tz_name
    )
    by_date = breakdown["total_by_date"]
    by_date_subj = breakdown["total_by_date_subj"]
    extra_by_date = breakdown["extra_by_date"]
    committed_by_date = committed_breakdown["total_by_date"]

    coin_summary = compute_coin_summary(conn, committed_by_date, today_str)
    scores_summary = compute_daily_scores(
        conn,
        by_date,
        today_str,
        int(settings["score_min_minutes"] or 60),
        int(settings["daily_target_minutes"] or 405),
    )

    summaries = {
        r["date"]: dict(r)
        for r in conn.execute("SELECT * FROM daily_summaries").fetchall()
    }
    default_target_min = int(settings["daily_target_minutes"])

    journal_dates = {
        r["entry_date"]
        for r in conn.execute("SELECT DISTINCT entry_date FROM study_journal_entries").fetchall()
    }

    all_dates = sorted(
        set(list(summaries.keys()) + list(by_date.keys()) + list(journal_dates)),
        reverse=True,
    )

    task_stats = {
        r["date"]: {
            "completed": int(r["completed_cnt"]),
            "pending": int(r["pending_cnt"]),
            "dsa_completed": int(r["dsa_completed_cnt"]),
        }
        for r in conn.execute(
            """
            SELECT date,
                   SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_cnt,
                   SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_cnt,
                   SUM(CASE WHEN task_type IN ('dsa_new', 'dsa_revision') AND status = 'completed' THEN 1 ELSE 0 END) AS dsa_completed_cnt
            FROM daily_tasks
            GROUP BY date
            """
        ).fetchall()
    }

    backlog_counts = {
        r["origin_date"]: int(r["cnt"])
        for r in conn.execute(
            "SELECT origin_date, COUNT(*) AS cnt FROM backlog_items GROUP BY origin_date"
        ).fetchall()
    }

    history = []
    for d in all_dates:
        row = summaries.get(d)
        stats = task_stats.get(d, {"completed": 0, "pending": 0, "dsa_completed": 0})
        history.append(
            {
                "date": d,
                "total_seconds": by_date.get(d, 0),
                "extra_seconds": extra_by_date.get(d, 0),
                "subject_seconds": by_date_subj.get(d, {}),
                "daily_target_minutes": int(row["daily_target_minutes"]) if row else default_target_min,
                "revision_topic": row["revision_topic"] if row else None,
                "completed_tasks": stats["completed"],
                "pending_tasks": stats["pending"],
                "dsa_completed": stats["dsa_completed"],
                "backlog_created_count": backlog_counts.get(d, 0),
                "coins_earned": coin_summary["coins_by_date"].get(d, 0),
                "daily_score": scores_summary["scores_by_date"].get(d, {"score": 0.0})["score"],
                "has_journal": d in journal_dates,
                "notes": row["notes"] if row else "",
            }
        )
    return history


def export_study_data(conn: DBConnection, fmt: str) -> tuple[str, str, str]:
    settings = get_settings_row(conn)
    tz_name = settings["timezone"] or "Asia/Kolkata"
    today_str = ensure_day_initialized(conn)

    if fmt == "coins_csv":
        committed = get_study_breakdown(conn, include_active_timers=False, tz_name=tz_name)
        coins = compute_coin_summary(conn, committed["total_by_date"], today_str)
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["Date", "Eligible Minutes", "Cumulative Minutes", "Coins Earned", "Cumulative Coins", "Carry Forward Minutes"])
        for row in coins["date_progress"]:
            writer.writerow([
                row["date"],
                row["minutes_studied"],
                row["cumulative_minutes"],
                row["coins_earned"],
                row["cumulative_coins"],
                row["carry_forward_minutes"],
            ])
        return output.getvalue(), "text/csv", "tracker_coin_history.csv"

    if fmt == "journal_json":
        entries = list_journal_entries(conn)
        return (
            json.dumps({"exported_at": utc_now_iso(), "entries": entries}, indent=2),
            "application/json",
            "tracker_journal_entries.json",
        )

    if fmt == "analytics_json":
        analytics = get_analytics_payload(conn)
        return (
            json.dumps({"exported_at": utc_now_iso(), "analytics": analytics}, indent=2),
            "application/json",
            "tracker_analytics.json",
        )

    history = get_history_list(conn)
    detailed_days = [get_day_payload(conn, h["date"]) for h in history]
    backlog = [
        enrich_backlog_item(r, today_str)
        for r in conn.execute(
            """
            SELECT b.*, COALESCE(s.short_name, b.subject_key) AS subject_name
            FROM backlog_items b
            LEFT JOIN subjects s ON s.key = b.subject_key
            ORDER BY b.origin_date DESC, b.id ASC
            """
        ).fetchall()
    ]
    dl_videos = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM dl_course_progress ORDER BY video_number ASC, id ASC"
        ).fetchall()
    ]
    manual_entries = list_manual_study_entries(conn)
    journal_entries = list_journal_entries(conn)

    if fmt == "json":
        payload = {
            "exported_at": utc_now_iso(),
            "days": detailed_days,
            "backlog": backlog,
            "deep_learning_videos": dl_videos,
            "manual_extra_entries": manual_entries,
            "journal_entries": journal_entries,
        }
        return (
            json.dumps(payload, indent=2),
            "application/json",
            "tracker_study_history.json",
        )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Date",
            "Total Study Minutes",
            "Checklist Minutes",
            "Stopwatch Minutes",
            "Extra Study Minutes",
            "Daily Target Minutes",
            "DSA Minutes",
            "Deep Learning Minutes",
            "Advanced ML Minutes",
            "SQL Minutes",
            "English Minutes",
            "Other Minutes",
            "Completed Tasks",
            "Pending Tasks",
            "DSA Questions Completed",
            "Revision Topic",
            "Day Notes",
        ]
    )
    for day in detailed_days:
        subj = day["subject_seconds"]
        dsa_done = sum(
            1
            for t in day["tasks"]
            if t["task_type"] in ("dsa_new", "dsa_revision") and t["status"] == "completed"
        )
        writer.writerow(
            [
                day["date"],
                round(day["studied_seconds"] / 60, 1),
                round(day["checklist_seconds"] / 60, 1),
                round(day["stopwatch_seconds"] / 60, 1),
                round(day["extra_seconds"] / 60, 1),
                day["daily_target_minutes"],
                round(subj.get("dsa", 0) / 60, 1),
                round(subj.get("deep_learning", 0) / 60, 1),
                round(subj.get("advanced_ml", 0) / 60, 1),
                round(subj.get("sql", 0) / 60, 1),
                round(subj.get("english", 0) / 60, 1),
                round(subj.get("other", 0) / 60, 1),
                day["completed_tasks_count"],
                day["pending_tasks_count"],
                dsa_done,
                day["revision_topic"] or "",
                day["notes"] or "",
            ]
        )

    return output.getvalue(), "text/csv", "tracker_study_history.csv"

from __future__ import annotations

import hashlib
import json
import sqlite3
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from .config import get_config
from .database import DBConnection, get_backup_dir, get_db_path
from .time_utils import DEFAULT_START_DATE, local_today_str, utc_now, utc_now_iso


_SNAPSHOT_TABLES = [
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
    "schema_migrations",
]

_SERIAL_TABLES = [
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
]


def sync_coin_transactions(
    conn: DBConnection,
    committed_by_date: dict[str, int],
    event_date: str,
    reason: str,
    reference_type: str = "",
    reference_id: str = "",
) -> None:
    """Append an auditable coin transaction whenever eligible minutes or coin balance change."""
    total_eligible_minutes = sum(max(0, sec) for sec in committed_by_date.values()) // 60
    new_balance = total_eligible_minutes // 60

    last_row = conn.execute(
        "SELECT balance_after, eligible_minutes_after FROM coin_transactions ORDER BY id DESC LIMIT 1"
    ).fetchone()
    prev_balance = int(last_row["balance_after"]) if last_row else 0
    prev_minutes = int(last_row["eligible_minutes_after"]) if last_row else 0

    delta_coins = new_balance - prev_balance
    delta_minutes = total_eligible_minutes - prev_minutes
    if last_row and delta_coins == 0 and delta_minutes == 0:
        return
    if not last_row and total_eligible_minutes == 0:
        return

    conn.execute(
        """
        INSERT INTO coin_transactions (
            event_date, delta_coins, balance_after, delta_minutes,
            eligible_minutes_after, reason, reference_type, reference_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            event_date,
            delta_coins,
            new_balance,
            delta_minutes,
            total_eligible_minutes,
            reason[:240],
            reference_type,
            str(reference_id),
            utc_now_iso(),
        ),
    )


def list_coin_transactions(conn: DBConnection, limit: int = 100) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT * FROM coin_transactions ORDER BY id DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return [dict(r) for r in rows]


def compute_coin_summary(
    conn: DBConnection,
    committed_by_date: dict[str, int],
    today_str: str,
) -> dict[str, Any]:
    """Derive whole coins (60 eligible minutes = 1 coin) from committed valid records only.

    Never awards coins for active/paused unstopped timers or opening the app.
    Remaining minutes carry forward across dates chronologically.
    """
    sorted_dates = sorted(d for d, sec in committed_by_date.items() if sec > 0)

    cum_seconds = 0
    prev_coins = 0
    date_progress: list[dict[str, Any]] = []
    coins_by_date: dict[str, int] = {}

    for d_str in sorted_dates:
        day_sec = committed_by_date[d_str]
        cum_seconds += day_sec
        cum_minutes = cum_seconds // 60
        new_total_coins = cum_minutes // 60
        earned_on_day = max(0, new_total_coins - prev_coins)
        prev_coins = new_total_coins
        coins_by_date[d_str] = earned_on_day

        date_progress.append(
            {
                "date": d_str,
                "minutes_studied": day_sec // 60,
                "cumulative_minutes": cum_minutes,
                "coins_earned": earned_on_day,
                "cumulative_coins": new_total_coins,
                "carry_forward_minutes": cum_minutes % 60,
            }
        )

    total_eligible_minutes = cum_seconds // 60
    total_coins = total_eligible_minutes // 60
    remaining_minutes = total_eligible_minutes % 60

    today_d = date.fromisoformat(today_str)
    week_start = (today_d - timedelta(days=6)).isoformat()
    month_start = today_d.replace(day=1).isoformat()

    coins_today = coins_by_date.get(today_str, 0)
    coins_this_week = sum(c for d, c in coins_by_date.items() if week_start <= d <= today_str)
    coins_this_month = sum(c for d, c in coins_by_date.items() if month_start <= d <= today_str)

    return {
        "total_coins": total_coins,
        "coins_today": coins_today,
        "coins_this_week": coins_this_week,
        "coins_this_month": coins_this_month,
        "total_eligible_seconds": cum_seconds,
        "total_eligible_minutes": total_eligible_minutes,
        "remaining_minutes_toward_next": remaining_minutes,
        "minutes_per_coin": 60,
        "coins_by_date": coins_by_date,
        "date_progress": list(reversed(date_progress)),
        "transactions": list_coin_transactions(conn),
    }


def compute_daily_scores(
    conn: DBConnection,
    by_date_seconds: dict[str, int],
    today_str: str,
    score_min_minutes: int,
    default_target_minutes: int,
) -> dict[str, Any]:
    """Compute Daily Study Score (0-100) dynamically from valid study & task records."""
    summaries = {
        r["date"]: int(r["daily_target_minutes"])
        for r in conn.execute("SELECT date, daily_target_minutes FROM daily_summaries").fetchall()
    }
    task_stats = {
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

    all_dates = sorted(set(list(summaries.keys()) + list(by_date_seconds.keys())))
    scores_by_date: dict[str, dict[str, Any]] = {}
    history: list[dict[str, Any]] = []

    for d_str in all_dates:
        sec = by_date_seconds.get(d_str, 0)
        actual_min = sec / 60.0
        target_min = summaries.get(d_str, default_target_minutes)
        tc = task_stats.get(d_str, {"completed": 0, "total": 0})

        if target_min > 0:
            target_comp = min(100.0, (actual_min / target_min) * 100.0)
        else:
            target_comp = 100.0 if actual_min > 0 else 0.0

        if tc["total"] > 0:
            task_comp = (tc["completed"] / tc["total"]) * 100.0
        else:
            task_comp = 100.0 if actual_min >= score_min_minutes else 0.0

        consistency_comp = 100.0 if actual_min >= score_min_minutes else 0.0

        score = round(
            min(100.0, max(0.0, 0.70 * target_comp + 0.20 * task_comp + 0.10 * consistency_comp)),
            1,
        )
        entry = {
            "date": d_str,
            "score": score,
            "target_component": round(target_comp, 1),
            "task_component": round(task_comp, 1),
            "consistency_component": round(consistency_comp, 1),
            "actual_minutes": round(actual_min, 1),
            "target_minutes": target_min,
        }
        scores_by_date[d_str] = entry
        history.append(entry)

    today_d = date.fromisoformat(today_str)
    yesterday_str = (today_d - timedelta(days=1)).isoformat()
    week_start = (today_d - timedelta(days=6)).isoformat()

    week_scores = [
        e["score"] for e in history if week_start <= e["date"] <= today_str
    ]
    weekly_avg = round(sum(week_scores) / len(week_scores), 1) if week_scores else 0.0

    best_entry = max(history, key=lambda x: x["score"]) if history else None

    return {
        "today_score": scores_by_date.get(today_str, {"score": 0.0})["score"],
        "yesterday_score": scores_by_date.get(yesterday_str, {"score": 0.0})["score"],
        "weekly_average_score": weekly_avg,
        "best_score": (
            {"score": best_entry["score"], "date": best_entry["date"]}
            if best_entry and best_entry["score"] > 0
            else None
        ),
        "formula": "70% × Target Completion (capped at 100) + 20% × Task Completion + 10% × Minimum Study Consistency",
        "scores_by_date": scores_by_date,
        "history": list(reversed(history)),
    }


def compute_consistency_and_streaks(
    conn: DBConnection,
    by_date_seconds: dict[str, int],
    today_str: str,
    start_str: str,
    streak_min_minutes: int,
    consistency_min_minutes: int,
    default_target_minutes: int,
) -> dict[str, Any]:
    """Compute Weekly Consistency, current/longest study streaks, and qualifying day counts."""
    today_d = date.fromisoformat(today_str)
    start_d = date.fromisoformat(start_str)
    streak_min_sec = max(1, streak_min_minutes) * 60
    cons_min_sec = max(1, consistency_min_minutes) * 60

    summaries = {
        r["date"]: int(r["daily_target_minutes"])
        for r in conn.execute("SELECT date, daily_target_minutes FROM daily_summaries").fetchall()
    }

    # Current streak
    current_streak = 0
    cursor_d = today_d if by_date_seconds.get(today_str, 0) >= streak_min_sec else today_d - timedelta(days=1)
    while cursor_d >= start_d:
        if by_date_seconds.get(cursor_d.isoformat(), 0) >= streak_min_sec:
            current_streak += 1
            cursor_d -= timedelta(days=1)
        else:
            break

    # Longest streak across all recorded history
    all_qualifying = sorted(
        d for d, sec in by_date_seconds.items() if sec >= streak_min_sec and d >= start_str
    )
    longest_streak = 0
    longest_start = None
    longest_end = None
    run = 0
    run_start = None
    prev_d: date | None = None

    for d_str in all_qualifying:
        d_obj = date.fromisoformat(d_str)
        if prev_d and (d_obj - prev_d).days == 1:
            run += 1
        else:
            run = 1
            run_start = d_str
        if run > longest_streak:
            longest_streak = run
            longest_start = run_start
            longest_end = d_str
        prev_d = d_obj

    # Rolling 7-day window consistency
    week_start_d = today_d - timedelta(days=6)
    days_any_study = 0
    days_meeting_min = 0
    days_meeting_full_target = 0
    week_total_sec = 0
    best_day: dict[str, Any] | None = None

    for i in range(7):
        d_str = (week_start_d + timedelta(days=i)).isoformat()
        sec = by_date_seconds.get(d_str, 0)
        t_min = summaries.get(d_str, default_target_minutes)
        week_total_sec += sec
        if sec > 0:
            days_any_study += 1
        if sec >= cons_min_sec:
            days_meeting_min += 1
        if t_min > 0 and sec >= t_min * 60:
            days_meeting_full_target += 1
        if best_day is None or sec > best_day["total_seconds"]:
            best_day = {"date": d_str, "total_seconds": sec}

    weekly_consistency_pct = round((days_meeting_min / 7.0) * 100.0, 2)
    active_days_in_window = max(
        1, sum(1 for i in range(7) if (week_start_d + timedelta(days=i)).isoformat() >= start_str)
    )

    # ISO week consistency history (Monday-Sunday)
    weeks_map: dict[str, dict[str, Any]] = {}
    for d_str, sec in by_date_seconds.items():
        if d_str < start_str:
            continue
        d_obj = date.fromisoformat(d_str)
        wk_start = d_obj - timedelta(days=d_obj.weekday())
        wk_key = wk_start.isoformat()
        entry = weeks_map.setdefault(
            wk_key,
            {
                "week_start": wk_key,
                "week_end": (wk_start + timedelta(days=6)).isoformat(),
                "total_seconds": 0,
                "days_meeting_min": 0,
                "days_studied": 0,
            },
        )
        entry["total_seconds"] += sec
        if sec > 0:
            entry["days_studied"] += 1
        if sec >= cons_min_sec:
            entry["days_meeting_min"] += 1

    weekly_history = []
    for wk_key in sorted(weeks_map.keys(), reverse=True):
        w = weeks_map[wk_key]
        w["consistency_percent"] = round((w["days_meeting_min"] / 7.0) * 100.0, 2)
        w["hours"] = round(w["total_seconds"] / 3600.0, 2)
        weekly_history.append(w)

    return {
        "current_streak_days": current_streak,
        "longest_streak_days": longest_streak,
        "longest_streak_range": (
            {"start_date": longest_start, "end_date": longest_end}
            if longest_start and longest_end
            else None
        ),
        "total_qualifying_days": len(all_qualifying),
        "consistency_min_minutes": consistency_min_minutes,
        "days_studied_this_week": days_any_study,
        "days_meeting_min_this_week": days_meeting_min,
        "days_meeting_full_target_this_week": days_meeting_full_target,
        "weekly_consistency_percent": weekly_consistency_pct,
        "weekly_total_seconds": week_total_sec,
        "weekly_average_seconds": round(week_total_sec / active_days_in_window),
        "best_study_day_this_week": best_day if best_day and best_day["total_seconds"] > 0 else None,
        "weekly_history": weekly_history,
    }


def compute_personal_bests(
    conn: DBConnection,
    by_date_seconds: dict[str, int],
    scores_data: dict[str, Any],
    consistency_data: dict[str, Any],
    coin_data: dict[str, Any],
    today_str: str,
) -> dict[str, Any]:
    """Compute dynamic Personal Best records strictly from current valid database records."""
    # 1. Highest study hours in one day
    best_day = None
    for d_str, sec in by_date_seconds.items():
        if sec > 0 and (best_day is None or sec > best_day["seconds"]):
            best_day = {
                "seconds": sec,
                "hours": round(sec / 3600.0, 2),
                "date": d_str,
                "is_today": d_str == today_str,
            }

    # 2. Highest study hours in one week & most consistent week
    wk_hist = consistency_data["weekly_history"]
    best_week_hours = None
    best_consistent_week = None
    for w in wk_hist:
        if w["total_seconds"] > 0 and (
            best_week_hours is None or w["total_seconds"] > best_week_hours["seconds"]
        ):
            best_week_hours = {
                "seconds": w["total_seconds"],
                "hours": w["hours"],
                "start_date": w["week_start"],
                "end_date": w["week_end"],
            }
        if w["days_meeting_min"] > 0 and (
            best_consistent_week is None
            or w["consistency_percent"] > best_consistent_week["consistency_percent"]
        ):
            best_consistent_week = {
                "consistency_percent": w["consistency_percent"],
                "days_met": w["days_meeting_min"],
                "start_date": w["week_start"],
                "end_date": w["week_end"],
            }

    # 3. Highest study hours in one month
    month_totals: dict[str, int] = {}
    for d_str, sec in by_date_seconds.items():
        if sec <= 0:
            continue
        m_key = d_str[:7]  # YYYY-MM
        month_totals[m_key] = month_totals.get(m_key, 0) + sec
    best_month = None
    for m_key, sec in month_totals.items():
        if best_month is None or sec > best_month["seconds"]:
            y, m = map(int, m_key.split("-"))
            label = date(y, m, 1).strftime("%B %Y")
            best_month = {
                "seconds": sec,
                "hours": round(sec / 3600.0, 2),
                "month_key": m_key,
                "month_label": label,
            }

    # 4. Highest daily study score
    best_score = scores_data.get("best_score")

    # 5. Longest study streak
    longest_streak = consistency_data["longest_streak_days"]
    longest_range = consistency_data["longest_streak_range"]

    # 6. Most DSA questions completed in one day
    dsa_day_rows = conn.execute(
        """
        SELECT date, COUNT(*) AS cnt
        FROM daily_tasks
        WHERE task_type IN ('dsa_new', 'dsa_revision') AND status = 'completed'
        GROUP BY date
        ORDER BY cnt DESC, date DESC
        LIMIT 1
        """
    ).fetchone()
    best_dsa_day = (
        {"count": int(dsa_day_rows["cnt"]), "date": dsa_day_rows["date"]}
        if dsa_day_rows and int(dsa_day_rows["cnt"]) > 0
        else None
    )

    # 7. Most coins earned in one day
    coins_by_date: dict[str, int] = coin_data.get("coins_by_date", {})
    best_coin_day = None
    for d_str, c in coins_by_date.items():
        if c > 0 and (best_coin_day is None or c > best_coin_day["coins"]):
            best_coin_day = {"coins": c, "date": d_str}

    return {
        "highest_day": best_day,
        "highest_week": best_week_hours,
        "highest_month": best_month,
        "highest_score": best_score,
        "longest_streak": (
            {"days": longest_streak, **(longest_range or {})}
            if longest_streak > 0
            else None
        ),
        "most_dsa_questions_day": best_dsa_day,
        "most_consistent_week": best_consistent_week,
        "most_coins_day": best_coin_day,
    }


def get_heatmap_payload(
    conn: DBConnection,
    by_date_seconds: dict[str, int],
    coin_data: dict[str, Any],
    year: int | None,
    today_str: str,
    default_target_minutes: int,
) -> dict[str, Any]:
    today_d = date.fromisoformat(today_str)
    target_year = year or today_d.year

    summaries = {
        r["date"]: int(r["daily_target_minutes"])
        for r in conn.execute("SELECT date, daily_target_minutes FROM daily_summaries").fetchall()
    }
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

    coins_by_date = coin_data.get("coins_by_date", {})
    start_d = date(target_year, 1, 1)
    end_d = date(target_year, 12, 31)

    days: list[dict[str, Any]] = []
    cur = start_d
    total_year_seconds = 0
    active_days = 0

    while cur <= end_d:
        d_str = cur.isoformat()
        sec = by_date_seconds.get(d_str, 0)
        mins = sec / 60.0
        target_min = summaries.get(d_str, default_target_minutes)
        tc = task_counts.get(d_str, {"completed": 0, "total": 0})
        pct = round((mins / target_min) * 100.0, 1) if target_min > 0 else 0.0

        if sec <= 0:
            intensity = 0
        elif mins < 60:
            intensity = 1
        elif mins < 180:
            intensity = 2
        elif mins < 405:
            intensity = 3
        else:
            intensity = 4

        if sec > 0:
            total_year_seconds += sec
            active_days += 1

        days.append(
            {
                "date": d_str,
                "total_seconds": sec,
                "hours": round(sec / 3600.0, 2),
                "target_minutes": target_min,
                "completion_percent": pct,
                "coins_earned": coins_by_date.get(d_str, 0),
                "completed_tasks": tc["completed"],
                "total_tasks": tc["total"],
                "intensity": intensity,
            }
        )
        cur += timedelta(days=1)

    available_years = sorted(
        {today_d.year, 2026, 2027} | {int(d[:4]) for d in by_date_seconds.keys()}
    )

    return {
        "year": target_year,
        "available_years": available_years,
        "total_seconds": total_year_seconds,
        "active_days": active_days,
        "days": days,
    }


def _export_snapshot_json(conn: DBConnection) -> tuple[str, str]:
    tables: dict[str, list[dict[str, Any]]] = {}
    for table in _SNAPSHOT_TABLES:
        rows = conn.execute(f"SELECT * FROM {table}").fetchall()
        tables[table] = [dict(r) for r in rows]
    payload = {
        "schema_version": 2,
        "created_at": utc_now_iso(),
        "tables": tables,
    }
    raw_json = json.dumps(payload, separators=(",", ":"), sort_keys=True)
    checksum = hashlib.sha256(raw_json.encode("utf-8")).hexdigest()
    return raw_json, checksum


def create_db_backup(conn: DBConnection, backup_type: str = "manual") -> dict[str, Any]:
    ts = utc_now().strftime("%Y%m%d_%H%M%S_%f")
    now_iso = utc_now_iso()
    cfg = get_config()

    if conn.is_postgres:
        filename = f"tracker_pg_backup_{ts}_{backup_type}.json"
        raw_json, checksum = _export_snapshot_json(conn)
        data_bytes = raw_json.encode("utf-8")
        size_bytes = len(data_bytes)
        provider = "postgres"

        if cfg.s3_configured:
            import boto3

            kwargs: dict[str, Any] = {
                "aws_access_key_id": cfg.s3_access_key_id,
                "aws_secret_access_key": cfg.s3_secret_access_key,
                "region_name": cfg.s3_region,
            }
            if cfg.s3_endpoint_url:
                kwargs["endpoint_url"] = cfg.s3_endpoint_url
            boto3.client("s3", **kwargs).put_object(
                Bucket=cfg.s3_bucket,
                Key=f"{cfg.s3_prefix}/backups/{filename}",
                Body=data_bytes,
                ContentType="application/json",
            )
            provider = "postgres+s3"

        conn.execute(
            """
            INSERT INTO backup_records (
                filename, backup_type, size_bytes, storage_provider, checksum_sha256, payload_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT DO NOTHING
            """,
            (filename, backup_type, size_bytes, provider, checksum, raw_json, now_iso),
        )
        location_label = "PostgreSQL + Cloud Storage" if cfg.s3_configured else "PostgreSQL (Managed Cloud)"
    else:
        backup_dir = get_backup_dir()
        backup_dir.mkdir(parents=True, exist_ok=True)
        filename = f"tracker_backup_{ts}_{backup_type}.db"
        dest_path = backup_dir / filename

        # Commit any pending writes on conn before taking an online SQLite backup
        conn.commit()
        src_conn = sqlite3.connect(str(get_db_path()), timeout=30.0)
        dest_conn = sqlite3.connect(str(dest_path))
        try:
            src_conn.backup(dest_conn)
        finally:
            dest_conn.close()
            src_conn.close()

        raw_bytes = dest_path.read_bytes()
        size_bytes = len(raw_bytes)
        checksum = hashlib.sha256(raw_bytes).hexdigest()
        provider = "local"
        conn.execute(
            """
            INSERT INTO backup_records (
                filename, backup_type, size_bytes, storage_provider, checksum_sha256, payload_json, created_at
            ) VALUES (?, ?, ?, ?, ?, NULL, ?)
            ON CONFLICT DO NOTHING
            """,
            (filename, backup_type, size_bytes, provider, checksum, now_iso),
        )
        location_label = str(backup_dir)

    # Keep at most 15 automatic backups to stay tidy across both SQLite and PostgreSQL
    if backup_type == "auto":
        auto_rows = conn.execute(
            "SELECT id, filename FROM backup_records WHERE backup_type = 'auto' ORDER BY created_at DESC"
        ).fetchall()
        for row in auto_rows[15:]:
            if not conn.is_postgres:
                p = get_backup_dir() / row["filename"]
                if p.exists():
                    p.unlink(missing_ok=True)
            conn.execute("DELETE FROM backup_records WHERE id = ?", (row["id"],))

    return {
        "filename": filename,
        "backup_type": backup_type,
        "size_bytes": size_bytes,
        "storage_provider": provider,
        "checksum_sha256": checksum,
        "created_at": now_iso,
        "backup_dir": location_label,
    }


def ensure_daily_auto_backup(conn: DBConnection, tz_name: str) -> None:
    today_str = local_today_str(tz_name)
    prefix = (
        f"tracker_pg_backup_{today_str.replace('-', '')}_"
        if conn.is_postgres
        else f"tracker_backup_{today_str.replace('-', '')}_"
    )
    existing = conn.execute(
        "SELECT 1 FROM backup_records WHERE backup_type = 'auto' AND filename LIKE ?",
        (f"{prefix}%",),
    ).fetchone()
    if not existing:
        rows = conn.execute(
            "SELECT created_at FROM backup_records WHERE backup_type = 'auto' ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if rows and rows["created_at"][:10] == utc_now_iso()[:10]:
            return
        create_db_backup(conn, backup_type="auto")


def list_db_backups(conn: DBConnection) -> dict[str, Any]:
    rows = conn.execute(
        """
        SELECT id, filename, backup_type, size_bytes, storage_provider, checksum_sha256, created_at
        FROM backup_records
        ORDER BY created_at DESC
        """
    ).fetchall()
    items = []
    if conn.is_postgres:
        for r in rows:
            items.append(
                {
                    "id": int(r["id"]),
                    "filename": r["filename"],
                    "backup_type": r["backup_type"],
                    "size_bytes": int(r["size_bytes"]),
                    "storage_provider": r["storage_provider"] or "postgres",
                    "checksum_sha256": r["checksum_sha256"] or "",
                    "created_at": r["created_at"],
                }
            )
        location_label = "PostgreSQL Cloud Snapshots"
    else:
        backup_dir = get_backup_dir()
        for r in rows:
            p = backup_dir / r["filename"]
            if p.exists():
                items.append(
                    {
                        "id": int(r["id"]),
                        "filename": r["filename"],
                        "backup_type": r["backup_type"],
                        "size_bytes": int(r["size_bytes"]),
                        "storage_provider": r["storage_provider"] or "local",
                        "checksum_sha256": r["checksum_sha256"] or "",
                        "created_at": r["created_at"],
                    }
                )
        location_label = str(backup_dir)

    return {
        "backup_dir": location_label,
        "backups": items,
    }


def get_backup_download_bytes(conn: DBConnection, filename: str) -> tuple[str, str, bytes]:
    clean_name = Path(filename).name
    row = conn.execute(
        "SELECT filename, checksum_sha256, payload_json FROM backup_records WHERE filename = ?",
        (clean_name,),
    ).fetchone()
    if conn.is_postgres:
        if not row or not row["payload_json"]:
            raise ValueError("Backup snapshot not found")
        raw = row["payload_json"].encode("utf-8")
        if row["checksum_sha256"] and hashlib.sha256(raw).hexdigest() != row["checksum_sha256"]:
            raise ValueError("Backup checksum verification failed")
        return clean_name, "application/json", raw

    path = (get_backup_dir() / clean_name).resolve()
    if not path.exists() or path.parent != get_backup_dir().resolve():
        raise ValueError("Backup file not found")
    raw = path.read_bytes()
    if row and row["checksum_sha256"] and hashlib.sha256(raw).hexdigest() != row["checksum_sha256"]:
        raise ValueError("Backup checksum verification failed")
    return clean_name, "application/octet-stream", raw


def _restore_postgres_snapshot(conn: DBConnection, filename: str) -> dict[str, Any]:
    clean_name = Path(filename).name
    row = conn.execute(
        "SELECT filename, checksum_sha256, payload_json FROM backup_records WHERE filename = ?",
        (clean_name,),
    ).fetchone()
    if not row or not row["payload_json"]:
        raise ValueError("Backup snapshot not found")

    raw_json = row["payload_json"]
    if row["checksum_sha256"]:
        actual_hash = hashlib.sha256(raw_json.encode("utf-8")).hexdigest()
        if actual_hash != row["checksum_sha256"]:
            raise ValueError("Backup integrity check failed (checksum mismatch)")

    snapshot = json.loads(raw_json)
    tables = snapshot.get("tables")
    if not isinstance(tables, dict):
        raise ValueError("Invalid backup snapshot format")

    # Safety pre-restore snapshot before modifying live tables
    create_db_backup(conn, backup_type="pre_restore")

    # Clear target tables in reverse dependency order, preserving owner_accounts, auth_sessions & backup_records
    for table in reversed(_SNAPSHOT_TABLES):
        conn.execute(f"DELETE FROM {table}")

    for table in _SNAPSHOT_TABLES:
        rows = tables.get(table, [])
        if not rows:
            continue
        cols = list(rows[0].keys())
        col_list = ", ".join(cols)
        placeholders = ", ".join("?" for _ in cols)
        sql = f"INSERT INTO {table} ({col_list}) VALUES ({placeholders})"
        for r in rows:
            conn.execute(sql, tuple(r[c] for c in cols))

    for table in _SERIAL_TABLES:
        conn.execute(
            f"""
            SELECT setval(
                pg_get_serial_sequence('{table}', 'id'),
                COALESCE((SELECT MAX(id) FROM {table}), 1),
                (SELECT MAX(id) IS NOT NULL FROM {table})
            )
            """
        )

    return {"restored": True, "filename": clean_name}


def restore_db_backup(conn: DBConnection, filename: str) -> dict[str, Any]:
    if conn.is_postgres:
        return _restore_postgres_snapshot(conn, filename)

    backup_dir = get_backup_dir()
    src_path = (backup_dir / Path(filename).name).resolve()
    if not src_path.exists() or src_path.parent != backup_dir.resolve():
        raise ValueError("Backup file not found")

    rec = conn.execute(
        "SELECT checksum_sha256 FROM backup_records WHERE filename = ?",
        (src_path.name,),
    ).fetchone()
    if rec and rec["checksum_sha256"]:
        actual_hash = hashlib.sha256(src_path.read_bytes()).hexdigest()
        if actual_hash != rec["checksum_sha256"]:
            raise ValueError("Backup integrity check failed (checksum mismatch)")

    db_path = get_db_path()
    # Create safety pre-restore backup first
    create_db_backup(conn, backup_type="pre_restore")
    conn.commit()

    # Restore from chosen backup
    src_conn = sqlite3.connect(str(src_path))
    dst_conn = sqlite3.connect(str(db_path), timeout=30.0)
    try:
        src_conn.backup(dst_conn)
        dst_conn.commit()
    finally:
        src_conn.close()
        dst_conn.close()

    return {"restored": True, "filename": src_path.name}

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from .database import db_session, init_db, seed_defaults
from .schemas import (
    BacklogActionRequest,
    DayNotesUpdate,
    DlCourseEntryIn,
    DsaQuestionUpdate,
    ManualStudyEntryIn,
    ManualStudyEntryUpdate,
    ResetDataRequest,
    SettingsUpdate,
    TaskUpdate,
    TimerActionRequest,
)
from .services import (
    add_manual_study_entry,
    delete_manual_study_entry,
    ensure_day_initialized,
    export_study_data,
    get_analytics_payload,
    get_day_payload,
    get_history_list,
    get_settings_row,
    handle_timer_action,
    list_manual_study_entries,
    regenerate_revision_topic,
    resolve_backlog_item_with_ledger,
    serialize_timers,
    sync_today_tasks_with_settings,
    update_daily_task_with_ledger,
    update_manual_study_entry,
)
from .time_utils import local_today_str, utc_now_iso


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with db_session() as conn:
        ensure_day_initialized(conn)
    yield


app = FastAPI(title="Tracker Study API", version="1.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    return {"status": "ok"}


@app.get("/api/day/today")
def get_today():
    with db_session() as conn:
        today_str = ensure_day_initialized(conn)
        return get_day_payload(conn, today_str)


@app.post("/api/day/ensure")
def ensure_day():
    with db_session() as conn:
        today_str = ensure_day_initialized(conn)
        return get_day_payload(conn, today_str)


@app.get("/api/day/{date_str}")
def get_specific_day(date_str: str):
    with db_session() as conn:
        ensure_day_initialized(conn)
        has_record = (
            conn.execute("SELECT 1 FROM daily_summaries WHERE date = ?", (date_str,)).fetchone()
            or conn.execute("SELECT 1 FROM manual_study_entries WHERE study_date = ?", (date_str,)).fetchone()
            or conn.execute("SELECT 1 FROM study_sessions WHERE study_date = ?", (date_str,)).fetchone()
        )
        if not has_record:
            raise HTTPException(status_code=404, detail="No study record for this date")
        return get_day_payload(conn, date_str)


@app.put("/api/day/{date_str}/notes")
def update_day_notes(date_str: str, payload: DayNotesUpdate):
    with db_session() as conn:
        ensure_day_initialized(conn)
        res = conn.execute(
            "UPDATE daily_summaries SET notes = ? WHERE date = ?",
            (payload.notes, date_str),
        )
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Day summary not found")
        return get_day_payload(conn, date_str)


@app.post("/api/day/{date_str}/revision-topic/regenerate")
def regenerate_topic(date_str: str):
    with db_session() as conn:
        today_str = ensure_day_initialized(conn)
        if date_str != today_str:
            raise HTTPException(
                status_code=400, detail="Can only regenerate revision topic for today"
            )
        new_topic = regenerate_revision_topic(conn, date_str)
        return {"date": date_str, "revision_topic": new_topic}


@app.patch("/api/tasks/{task_id}")
def update_task(task_id: int, payload: TaskUpdate):
    with db_session() as conn:
        try:
            return update_daily_task_with_ledger(
                conn,
                task_id=task_id,
                status=payload.status,
                notes=payload.notes,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.patch("/api/dsa/questions/{task_id}")
def update_dsa_question(task_id: int, payload: DsaQuestionUpdate):
    with db_session() as conn:
        q = conn.execute(
            "SELECT * FROM dsa_questions WHERE task_id = ?", (task_id,)
        ).fetchone()
        if not q:
            raise HTTPException(status_code=404, detail="DSA question not found")

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            res = dict(q)
            res["is_revision"] = bool(res["is_revision"])
            return res

        fields = []
        values = []
        for col in ("topic", "question_name", "leetcode_url", "difficulty", "time_spent_minutes", "notes"):
            if col in updates and updates[col] is not None:
                fields.append(f"{col} = ?")
                values.append(updates[col])

        if fields:
            values.append(task_id)
            conn.execute(
                f"UPDATE dsa_questions SET {', '.join(fields)} WHERE task_id = ?",
                values,
            )

        updated = conn.execute(
            "SELECT * FROM dsa_questions WHERE task_id = ?", (task_id,)
        ).fetchone()
        res = dict(updated)
        res["is_revision"] = bool(res["is_revision"])
        return res


@app.get("/api/timers")
def list_timers():
    with db_session() as conn:
        ensure_day_initialized(conn)
        return {"timers": serialize_timers(conn)}


@app.post("/api/timers/{timer_key}/{action}")
def timer_action(
    timer_key: str,
    action: Literal["start", "pause", "resume", "stop", "reset"],
    payload: Optional[TimerActionRequest] = None,
):
    req = payload or TimerActionRequest()
    with db_session() as conn:
        try:
            result = handle_timer_action(
                conn,
                timer_key=timer_key,
                action=action,
                force_switch=req.force_switch,
                discard_current=req.discard_current,
                complete_task=req.complete_task,
            )
            return result
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/backlog")
def list_backlog(status: Optional[Literal["pending", "completed", "skipped", "all"]] = Query(default="all")):
    with db_session() as conn:
        ensure_day_initialized(conn)
        query = """
            SELECT b.*, COALESCE(s.short_name, b.subject_key) AS subject_name
            FROM backlog_items b
            LEFT JOIN subjects s ON s.key = b.subject_key
        """
        params = []
        if status and status != "all":
            query += " WHERE b.status = ?"
            params.append(status)
        query += " ORDER BY CASE b.status WHEN 'pending' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END, b.origin_date ASC, b.id ASC"
        rows = conn.execute(query, params).fetchall()
        return {"items": [dict(r) for r in rows]}


@app.post("/api/backlog/{item_id}/{action}")
def resolve_backlog_item(
    item_id: int,
    action: Literal["complete", "skip", "reopen"],
    payload: Optional[BacklogActionRequest] = None,
):
    with db_session() as conn:
        try:
            return resolve_backlog_item_with_ledger(
                conn,
                item_id=item_id,
                action=action,
                notes=payload.notes if payload else None,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/deep-learning/videos")
def list_dl_videos():
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM dl_course_progress ORDER BY video_number DESC, id DESC"
        ).fetchall()
        latest = conn.execute(
            "SELECT * FROM dl_course_progress ORDER BY video_number DESC, id DESC LIMIT 1"
        ).fetchone()
        return {
            "total_videos": 84,
            "latest": dict(latest) if latest else None,
            "entries": [dict(r) for r in rows],
        }


@app.post("/api/deep-learning/videos")
def add_dl_video_entry(payload: DlCourseEntryIn):
    with db_session() as conn:
        settings = get_settings_row(conn)
        today_str = local_today_str(settings["timezone"] or "Asia/Kolkata")
        comp_date = payload.completion_date or today_str
        now_iso = utc_now_iso()
        cur = conn.execute(
            """
            INSERT INTO dl_course_progress (video_number, video_title, completion_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (payload.video_number, payload.video_title.strip(), comp_date, payload.notes.strip(), now_iso),
        )
        row = conn.execute(
            "SELECT * FROM dl_course_progress WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
        return dict(row)


@app.delete("/api/deep-learning/videos/{entry_id}")
def delete_dl_video_entry(entry_id: int):
    with db_session() as conn:
        res = conn.execute("DELETE FROM dl_course_progress WHERE id = ?", (entry_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Entry not found")
        return {"deleted": True}


@app.get("/api/extra-study")
def get_extra_study(date: Optional[str] = Query(default=None)):
    with db_session() as conn:
        ensure_day_initialized(conn)
        return {"entries": list_manual_study_entries(conn, date)}


@app.post("/api/extra-study")
def create_extra_study(payload: ManualStudyEntryIn):
    with db_session() as conn:
        ensure_day_initialized(conn)
        return add_manual_study_entry(
            conn,
            subject_key=payload.subject_key,
            duration_minutes=payload.duration_minutes,
            study_date=payload.study_date,
            description=payload.description,
            notes=payload.notes,
        )


@app.put("/api/extra-study/{entry_id}")
def edit_extra_study(entry_id: int, payload: ManualStudyEntryUpdate):
    with db_session() as conn:
        try:
            return update_manual_study_entry(
                conn, entry_id, payload.model_dump(exclude_unset=True)
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.delete("/api/extra-study/{entry_id}")
def remove_extra_study(entry_id: int):
    with db_session() as conn:
        try:
            delete_manual_study_entry(conn, entry_id)
            return {"deleted": True}
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/analytics")
def get_analytics(
    range_type: Literal["today", "7d", "30d", "all", "custom"] = Query(default="all"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
):
    with db_session() as conn:
        return get_analytics_payload(
            conn,
            range_type=range_type,
            custom_start=start_date,
            custom_end=end_date,
        )


@app.get("/api/history")
def list_history():
    with db_session() as conn:
        return {"days": get_history_list(conn)}


def _serialize_settings(conn):
    settings = get_settings_row(conn)
    subjects = conn.execute(
        "SELECT * FROM subjects ORDER BY sort_order ASC"
    ).fetchall()
    topics = [
        r["name"]
        for r in conn.execute(
            "SELECT name FROM revision_topics WHERE active = 1 ORDER BY sort_order ASC, id ASC"
        ).fetchall()
    ]
    return {
        "user_name": settings["user_name"],
        "semester_start_date": settings["semester_start_date"],
        "start_date": settings["start_date"],
        "daily_target_minutes": int(settings["daily_target_minutes"]),
        "auto_sync_daily_target": bool(settings["auto_sync_daily_target"]),
        "dsa_revision_minutes": int(settings["dsa_revision_minutes"]),
        "streak_min_minutes": int(settings["streak_min_minutes"]),
        "timezone": settings["timezone"],
        "theme": settings["theme"],
        "daily_reminder_enabled": bool(settings["daily_reminder_enabled"]),
        "daily_reminder_time": settings["daily_reminder_time"],
        "sql_auto_disable_after_10_days": bool(settings["sql_auto_disable_after_10_days"]),
        "subjects": [
            {
                "key": s["key"],
                "name": s["name"],
                "short_name": s["short_name"],
                "daily_target_minutes": int(s["daily_target_minutes"]),
                "enabled": bool(s["enabled"]),
                "sort_order": int(s["sort_order"]),
            }
            for s in subjects
        ],
        "revision_topics": topics,
    }


@app.get("/api/settings")
def get_settings():
    with db_session() as conn:
        return _serialize_settings(conn)


@app.put("/api/settings")
def update_settings(payload: SettingsUpdate):
    with db_session() as conn:
        updates = payload.model_dump(exclude_unset=True)

        simple_fields = {
            "user_name": str,
            "daily_target_minutes": int,
            "auto_sync_daily_target": lambda v: 1 if v else 0,
            "dsa_revision_minutes": int,
            "streak_min_minutes": int,
            "timezone": str,
            "theme": str,
            "daily_reminder_enabled": lambda v: 1 if v else 0,
            "daily_reminder_time": str,
            "sql_auto_disable_after_10_days": lambda v: 1 if v else 0,
        }

        cols = []
        vals = []
        for field, conv in simple_fields.items():
            if field in updates and updates[field] is not None:
                cols.append(f"{field} = ?")
                vals.append(conv(updates[field]))

        if updates.get("clear_semester_start_date"):
            cols.append("semester_start_date = NULL")
        elif "semester_start_date" in updates:
            cols.append("semester_start_date = ?")
            vals.append(updates["semester_start_date"] or None)

        if cols:
            conn.execute(f"UPDATE settings SET {', '.join(cols)} WHERE id = 1", vals)

        if payload.subjects:
            for key, subj_upd in payload.subjects.items():
                if subj_upd.daily_target_minutes is not None:
                    conn.execute(
                        "UPDATE subjects SET daily_target_minutes = ? WHERE key = ?",
                        (subj_upd.daily_target_minutes, key),
                    )
                if subj_upd.enabled is not None:
                    conn.execute(
                        "UPDATE subjects SET enabled = ? WHERE key = ?",
                        (1 if subj_upd.enabled else 0, key),
                    )

        if payload.revision_topics is not None:
            cleaned = []
            seen = set()
            for t in payload.revision_topics:
                name = t.strip()
                if name and name.lower() not in seen:
                    seen.add(name.lower())
                    cleaned.append(name)
            if cleaned:
                conn.execute("DELETE FROM revision_topics")
                for idx, name in enumerate(cleaned):
                    conn.execute(
                        "INSERT INTO revision_topics (name, active, sort_order) VALUES (?, 1, ?)",
                        (name, idx),
                    )

        sync_today_tasks_with_settings(conn)
        return _serialize_settings(conn)


@app.get("/api/export")
def export_data(format: Literal["json", "csv"] = Query(default="json")):
    with db_session() as conn:
        content, media_type, filename = export_study_data(conn, format)
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )


@app.post("/api/reset")
def reset_all_data(payload: ResetDataRequest):
    if payload.confirmation.strip() != "RESET":
        raise HTTPException(
            status_code=400,
            detail="Confirmation text must exactly match 'RESET'",
        )
    with db_session() as conn:
        conn.executescript(
            """
            DELETE FROM manual_study_entries;
            DELETE FROM study_sessions;
            DELETE FROM dsa_questions;
            DELETE FROM backlog_items;
            DELETE FROM daily_tasks;
            DELETE FROM daily_summaries;
            DELETE FROM dl_course_progress;
            DELETE FROM timer_state;
            DELETE FROM subjects;
            DELETE FROM revision_topics;
            DELETE FROM settings;
            """
        )
        seed_defaults(conn)
        ensure_day_initialized(conn)
        return {"reset": True}

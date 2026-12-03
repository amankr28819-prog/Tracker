from __future__ import annotations

import json
from contextlib import asynccontextmanager
from typing import Literal, Optional

from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware

from .auth import (
    authenticate_and_create_session,
    create_owner_account_once,
    has_owner_configured,
    require_owner,
    resolve_session_from_request,
    revoke_current_session,
)
from .config import get_config
from .database import (
    DBConnection,
    db_session,
    init_db,
    seed_defaults,
    sync_semester_periods,
)
from .metrics import (
    compute_coin_summary,
    compute_consistency_and_streaks,
    compute_daily_scores,
    compute_personal_bests,
    create_db_backup,
    ensure_daily_auto_backup,
    get_backup_download_bytes,
    get_heatmap_payload,
    list_db_backups,
    restore_db_backup,
)
from .schemas import (
    BacklogActionRequest,
    BackupRestoreRequest,
    DayNotesUpdate,
    DlCourseEntryIn,
    DsaQuestionUpdate,
    InitialOwnerSetupRequest,
    JournalEntryIn,
    JournalEntryUpdate,
    LoginRequest,
    ManualStudyEntryIn,
    ManualStudyEntryUpdate,
    ResetDataRequest,
    SettingsUpdate,
    TaskUpdate,
    TimerActionRequest,
)
from .services import (
    add_manual_study_entry,
    create_journal_entry,
    delete_journal_entry,
    delete_manual_study_entry,
    enrich_backlog_item,
    ensure_day_initialized,
    export_study_data,
    get_analytics_payload,
    get_day_payload,
    get_history_list,
    get_settings_row,
    get_study_breakdown,
    handle_timer_action,
    list_dsa_revision_history,
    list_journal_entries,
    list_manual_study_entries,
    regenerate_revision_topic,
    resolve_backlog_item_with_ledger,
    serialize_timers,
    sync_today_tasks_with_settings,
    update_daily_task_with_ledger,
    update_journal_entry,
    update_manual_study_entry,
)
from .storage import (
    delete_owner_file,
    download_owner_file,
    list_owner_files,
    upload_owner_file,
)
from .time_utils import DEFAULT_START_DATE, local_today_str, utc_now_iso


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with db_session() as conn:
        settings = get_settings_row(conn)
        tz_name = settings["timezone"] or "Asia/Kolkata"
        ensure_day_initialized(conn)
    with db_session() as conn:
        ensure_daily_auto_backup(conn, tz_name)
    yield


cfg = get_config()
app = FastAPI(
    title="Tracker Study API",
    version="3.0.0",
    lifespan=lifespan,
    docs_url=None if cfg.is_production else "/docs",
    redoc_url=None if cfg.is_production else "/redoc",
    openapi_url=None if cfg.is_production else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(cfg.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "Idempotency-Key"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    return response


def _check_idempotency(
    conn: DBConnection, endpoint: str, idempotency_key: str | None
) -> Optional[dict]:
    if not idempotency_key:
        return None
    row = conn.execute(
        "SELECT endpoint, response_json FROM idempotency_keys WHERE key = ?",
        (idempotency_key.strip()[:120],),
    ).fetchone()
    if row and row["endpoint"] == endpoint:
        return json.loads(row["response_json"])
    return None


def _save_idempotency(
    conn: DBConnection, endpoint: str, idempotency_key: str | None, payload: dict
) -> None:
    if not idempotency_key:
        return
    conn.execute(
        """
        INSERT INTO idempotency_keys (key, endpoint, response_json, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT DO NOTHING
        """,
        (idempotency_key.strip()[:120], endpoint, json.dumps(payload), utc_now_iso()),
    )


# ---------------------------------------------------------------------------
# Public Health & Private Auth Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/health")
def health_check():
    live_cfg = get_config()
    return {
        "status": "ok",
        "database": "postgres" if live_cfg.is_postgres else "sqlite",
        "environment": live_cfg.environment,
    }


@app.get("/api/auth/status")
def auth_status(request: Request):
    live_cfg = get_config()
    with db_session() as conn:
        owner_configured = has_owner_configured(conn)
        sess = resolve_session_from_request(conn, request)
        return {
            "authenticated": sess is not None,
            "setup_required": not owner_configured,
            "public_registration_enabled": False,
            "can_bootstrap": live_cfg.allow_initial_setup and (not owner_configured),
            "owner": (
                {
                    "id": int(sess["owner_id"]),
                    "email": sess["email"],
                    "username": sess["username"],
                }
                if sess
                else None
            ),
            "csrf_token": sess["csrf_token"] if sess else None,
        }


@app.post("/api/auth/login")
def login(payload: LoginRequest, request: Request, response: Response):
    with db_session() as conn:
        return authenticate_and_create_session(
            conn, payload.identifier, payload.password, request, response
        )


@app.post("/api/auth/setup")
def initial_owner_setup(
    payload: InitialOwnerSetupRequest, request: Request, response: Response
):
    live_cfg = get_config()
    with db_session() as conn:
        if not live_cfg.allow_initial_setup or has_owner_configured(conn):
            raise HTTPException(
                status_code=403,
                detail="Public registration is disabled. Owner account is already configured.",
            )
        create_owner_account_once(
            conn, payload.email, payload.username, payload.password
        )
        return authenticate_and_create_session(
            conn, payload.email, payload.password, request, response
        )


@app.post("/api/auth/register")
@app.post("/api/auth/signup")
def disabled_public_registration():
    raise HTTPException(
        status_code=403,
        detail="Public registration is disabled. Tracker is a private single-owner application.",
    )


@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    revoke_current_session(request, response)
    return {"authenticated": False}


# ---------------------------------------------------------------------------
# Authenticated Owner Router — ALL private study endpoints live here
# ---------------------------------------------------------------------------

protected = APIRouter(prefix="/api", dependencies=[Depends(require_owner)])


@protected.get("/auth/me")
def get_current_owner(owner: dict = Depends(require_owner)):
    return {
        "authenticated": True,
        "owner": {
            "id": owner["owner_id"],
            "email": owner["email"],
            "username": owner["username"],
        },
        "csrf_token": owner["csrf_token"],
        "expires_at": owner["expires_at"],
    }


@protected.get("/day/today")
def get_today():
    with db_session() as conn:
        today_str = ensure_day_initialized(conn)
        return get_day_payload(conn, today_str)


@protected.post("/day/ensure")
def ensure_day():
    with db_session() as conn:
        today_str = ensure_day_initialized(conn)
        return get_day_payload(conn, today_str)


@protected.get("/day/{date_str}")
def get_specific_day(date_str: str):
    with db_session() as conn:
        ensure_day_initialized(conn)
        has_record = (
            conn.execute("SELECT 1 FROM daily_summaries WHERE date = ?", (date_str,)).fetchone()
            or conn.execute("SELECT 1 FROM manual_study_entries WHERE study_date = ?", (date_str,)).fetchone()
            or conn.execute("SELECT 1 FROM study_sessions WHERE study_date = ?", (date_str,)).fetchone()
            or conn.execute("SELECT 1 FROM study_journal_entries WHERE entry_date = ?", (date_str,)).fetchone()
        )
        if not has_record:
            raise HTTPException(status_code=404, detail="No study record for this date")
        return get_day_payload(conn, date_str)


@protected.put("/day/{date_str}/notes")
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


@protected.post("/day/{date_str}/revision-topic/regenerate")
def regenerate_topic(date_str: str):
    with db_session() as conn:
        today_str = ensure_day_initialized(conn)
        if date_str != today_str:
            raise HTTPException(
                status_code=400, detail="Can only regenerate revision topic for today"
            )
        new_topic = regenerate_revision_topic(conn, date_str)
        return {"date": date_str, "revision_topic": new_topic}


@protected.patch("/tasks/{task_id}")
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


@protected.patch("/dsa/questions/{task_id}")
def update_dsa_question(task_id: int, payload: DsaQuestionUpdate):
    with db_session() as conn:
        q = conn.execute(
            "SELECT * FROM dsa_questions WHERE task_id = ?", (task_id,)
        ).fetchone()
        if not q:
            raise HTTPException(status_code=404, detail="DSA question not found")

        updates = payload.model_dump(exclude_unset=True)
        if updates:
            fields = []
            values = []
            for col in (
                "topic",
                "question_name",
                "leetcode_number",
                "leetcode_url",
                "difficulty",
                "time_spent_minutes",
                "notes",
            ):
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

        if bool(updated["is_revision"]):
            conn.execute(
                """
                INSERT INTO dsa_revision_history (
                    revision_date, topic, question_name, leetcode_number, leetcode_url, difficulty, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(revision_date) DO UPDATE SET
                    topic = excluded.topic,
                    question_name = excluded.question_name,
                    leetcode_number = excluded.leetcode_number,
                    leetcode_url = excluded.leetcode_url,
                    difficulty = excluded.difficulty,
                    notes = excluded.notes
                """,
                (
                    updated["date"],
                    updated["topic"],
                    updated["question_name"],
                    updated["leetcode_number"],
                    updated["leetcode_url"],
                    updated["difficulty"],
                    updated["notes"],
                    utc_now_iso(),
                ),
            )

        res = dict(updated)
        res["is_revision"] = bool(res["is_revision"])
        return res


@protected.get("/dsa/revision-history")
def get_revision_history():
    with db_session() as conn:
        ensure_day_initialized(conn)
        return {"items": list_dsa_revision_history(conn)}


@protected.get("/timers")
def list_timers():
    with db_session() as conn:
        ensure_day_initialized(conn)
        return {"timers": serialize_timers(conn)}


@protected.post("/timers/{timer_key}/{action}")
def timer_action(
    timer_key: str,
    action: Literal["start", "pause", "resume", "stop", "reset"],
    payload: Optional[TimerActionRequest] = None,
):
    req = payload or TimerActionRequest()
    with db_session() as conn:
        try:
            return handle_timer_action(
                conn,
                timer_key=timer_key,
                action=action,
                force_switch=req.force_switch,
                discard_current=req.discard_current,
                complete_task=req.complete_task,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@protected.get("/backlog")
def list_backlog(
    status: Optional[Literal["pending", "completed", "skipped", "all"]] = Query(default="all"),
    age: Optional[Literal["all", "today", "1-3", "4-7", "gt7"]] = Query(default="all"),
):
    with db_session() as conn:
        today_str = ensure_day_initialized(conn)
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
        enriched = [enrich_backlog_item(r, today_str) for r in rows]

        if age == "today":
            enriched = [x for x in enriched if x["age_days"] == 0]
        elif age == "1-3":
            enriched = [x for x in enriched if 1 <= x["age_days"] <= 3]
        elif age == "4-7":
            enriched = [x for x in enriched if 4 <= x["age_days"] <= 7]
        elif age == "gt7":
            enriched = [x for x in enriched if x["age_days"] > 7]

        return {"items": enriched}


@protected.post("/backlog/{item_id}/{action}")
def resolve_backlog_item(
    item_id: int,
    action: Literal["complete", "skip", "reopen"],
    payload: Optional[BacklogActionRequest] = None,
):
    with db_session() as conn:
        try:
            today_str = ensure_day_initialized(conn)
            updated = resolve_backlog_item_with_ledger(
                conn,
                item_id=item_id,
                action=action,
                notes=payload.notes if payload else None,
            )
            row = conn.execute(
                """
                SELECT b.*, COALESCE(s.short_name, b.subject_key) AS subject_name
                FROM backlog_items b
                LEFT JOIN subjects s ON s.key = b.subject_key
                WHERE b.id = ?
                """,
                (updated["id"],),
            ).fetchone()
            return enrich_backlog_item(row, today_str)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@protected.get("/extra-study")
def get_extra_study(date: Optional[str] = Query(default=None)):
    with db_session() as conn:
        ensure_day_initialized(conn)
        return {"entries": list_manual_study_entries(conn, date)}


@protected.post("/extra-study")
def create_extra_study(
    payload: ManualStudyEntryIn,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
):
    with db_session() as conn:
        cached = _check_idempotency(conn, "/extra-study", idempotency_key)
        if cached is not None:
            return cached
        ensure_day_initialized(conn)
        created = add_manual_study_entry(
            conn,
            subject_key=payload.subject_key,
            duration_minutes=payload.duration_minutes,
            study_date=payload.study_date,
            description=payload.description,
            notes=payload.notes,
        )
        _save_idempotency(conn, "/extra-study", idempotency_key, created)
        return created


@protected.put("/extra-study/{entry_id}")
def edit_extra_study(entry_id: int, payload: ManualStudyEntryUpdate):
    with db_session() as conn:
        try:
            return update_manual_study_entry(
                conn, entry_id, payload.model_dump(exclude_unset=True)
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@protected.delete("/extra-study/{entry_id}")
def remove_extra_study(entry_id: int):
    with db_session() as conn:
        try:
            delete_manual_study_entry(conn, entry_id)
            return {"deleted": True}
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@protected.get("/deep-learning/videos")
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


@protected.post("/deep-learning/videos")
def add_dl_video_entry(
    payload: DlCourseEntryIn,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
):
    with db_session() as conn:
        cached = _check_idempotency(conn, "/deep-learning/videos", idempotency_key)
        if cached is not None:
            return cached
        settings = get_settings_row(conn)
        today_str = local_today_str(settings["timezone"] or "Asia/Kolkata")
        comp_date = payload.completion_date or today_str
        now_iso = utc_now_iso()
        row = conn.execute(
            """
            INSERT INTO dl_course_progress (video_number, video_title, completion_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?)
            RETURNING *
            """,
            (
                payload.video_number,
                payload.video_title.strip(),
                comp_date,
                payload.notes.strip(),
                now_iso,
            ),
        ).fetchone()
        created = dict(row)
        _save_idempotency(conn, "/deep-learning/videos", idempotency_key, created)
        return created


@protected.delete("/deep-learning/videos/{entry_id}")
def delete_dl_video_entry(entry_id: int):
    with db_session() as conn:
        res = conn.execute("DELETE FROM dl_course_progress WHERE id = ?", (entry_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Entry not found")
        return {"deleted": True}


@protected.get("/coins")
def get_coins():
    with db_session() as conn:
        settings = get_settings_row(conn)
        tz_name = settings["timezone"] or "Asia/Kolkata"
        today_str = ensure_day_initialized(conn)
        committed = get_study_breakdown(conn, include_active_timers=False, tz_name=tz_name)
        return compute_coin_summary(conn, committed["total_by_date"], today_str)


@protected.get("/heatmap")
def get_heatmap(year: Optional[int] = Query(default=None)):
    with db_session() as conn:
        settings = get_settings_row(conn)
        tz_name = settings["timezone"] or "Asia/Kolkata"
        today_str = ensure_day_initialized(conn)
        breakdown = get_study_breakdown(conn, include_active_timers=True, tz_name=tz_name)
        committed = get_study_breakdown(conn, include_active_timers=False, tz_name=tz_name)
        coins = compute_coin_summary(conn, committed["total_by_date"], today_str)
        return get_heatmap_payload(
            conn,
            breakdown["total_by_date"],
            coins,
            year=year,
            today_str=today_str,
            default_target_minutes=int(settings["daily_target_minutes"] or 405),
        )


@protected.get("/personal-best")
def get_personal_best():
    with db_session() as conn:
        settings = get_settings_row(conn)
        tz_name = settings["timezone"] or "Asia/Kolkata"
        today_str = ensure_day_initialized(conn)
        start_str = settings["start_date"] or DEFAULT_START_DATE
        breakdown = get_study_breakdown(conn, include_active_timers=True, tz_name=tz_name)
        committed = get_study_breakdown(conn, include_active_timers=False, tz_name=tz_name)
        coins = compute_coin_summary(conn, committed["total_by_date"], today_str)
        scores = compute_daily_scores(
            conn,
            breakdown["total_by_date"],
            today_str,
            int(settings["score_min_minutes"] or 60),
            int(settings["daily_target_minutes"] or 405),
        )
        consistency = compute_consistency_and_streaks(
            conn,
            breakdown["total_by_date"],
            today_str,
            start_str,
            int(settings["streak_min_minutes"] or 60),
            int(settings["weekly_consistency_min_minutes"] or 60),
            int(settings["daily_target_minutes"] or 405),
        )
        return {
            "records": compute_personal_bests(
                conn,
                breakdown["total_by_date"],
                scores,
                consistency,
                coins,
                today_str,
            ),
            "consistency": consistency,
            "scores": scores,
        }


@protected.get("/journal")
def get_journal(
    q: Optional[str] = Query(default=None),
    date: Optional[str] = Query(default=None),
):
    with db_session() as conn:
        ensure_day_initialized(conn)
        return {"entries": list_journal_entries(conn, search_q=q, date_filter=date)}


@protected.post("/journal")
def add_journal(
    payload: JournalEntryIn,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
):
    with db_session() as conn:
        cached = _check_idempotency(conn, "/journal", idempotency_key)
        if cached is not None:
            return cached
        ensure_day_initialized(conn)
        created = create_journal_entry(conn, payload.model_dump())
        _save_idempotency(conn, "/journal", idempotency_key, created)
        return created


@protected.put("/journal/{entry_id}")
def edit_journal(entry_id: int, payload: JournalEntryUpdate):
    with db_session() as conn:
        try:
            return update_journal_entry(
                conn, entry_id, payload.model_dump(exclude_unset=True)
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@protected.delete("/journal/{entry_id}")
def remove_journal(entry_id: int):
    with db_session() as conn:
        try:
            delete_journal_entry(conn, entry_id)
            return {"deleted": True}
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@protected.get("/analytics")
def get_analytics(
    range_type: Literal["today", "7d", "30d", "all", "custom"] = Query(default="all"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    period: Literal["all", "holiday", "semester4"] = Query(default="all"),
):
    with db_session() as conn:
        return get_analytics_payload(
            conn,
            range_type=range_type,
            custom_start=start_date,
            custom_end=end_date,
            period=period,
        )


@protected.get("/history")
def list_history():
    with db_session() as conn:
        return {"days": get_history_list(conn)}


def _serialize_settings(conn: DBConnection):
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
        "dsa_new_question_minutes": int(settings["dsa_new_question_minutes"] or 25),
        "dsa_revision_minutes": int(settings["dsa_revision_minutes"] or 50),
        "streak_min_minutes": int(settings["streak_min_minutes"]),
        "weekly_consistency_min_minutes": int(settings["weekly_consistency_min_minutes"] or 60),
        "score_min_minutes": int(settings["score_min_minutes"] or 60),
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


@protected.get("/settings")
def get_settings():
    with db_session() as conn:
        return _serialize_settings(conn)


@protected.put("/settings")
def update_settings(payload: SettingsUpdate):
    with db_session() as conn:
        updates = payload.model_dump(exclude_unset=True)

        simple_fields = {
            "user_name": str,
            "daily_target_minutes": int,
            "auto_sync_daily_target": lambda v: 1 if v else 0,
            "dsa_new_question_minutes": int,
            "dsa_revision_minutes": int,
            "streak_min_minutes": int,
            "weekly_consistency_min_minutes": int,
            "score_min_minutes": int,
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

        settings = get_settings_row(conn)
        sync_semester_periods(conn, settings["start_date"], settings["semester_start_date"])
        sync_today_tasks_with_settings(conn)
        return _serialize_settings(conn)


@protected.get("/backups")
def get_backups():
    with db_session() as conn:
        return list_db_backups(conn)


@protected.post("/backups")
def create_backup():
    with db_session() as conn:
        return create_db_backup(conn, backup_type="manual")


@protected.get("/backups/{filename}/download")
def download_backup(filename: str):
    with db_session() as conn:
        try:
            clean_name, media_type, content = get_backup_download_bytes(conn, filename)
            return Response(
                content=content,
                media_type=media_type,
                headers={"Content-Disposition": f'attachment; filename="{clean_name}"'},
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@protected.post("/backups/restore")
def restore_backup(payload: BackupRestoreRequest):
    if payload.confirmation.strip() != "RESTORE":
        raise HTTPException(
            status_code=400,
            detail="Confirmation text must exactly match 'RESTORE'",
        )
    with db_session() as conn:
        try:
            return restore_db_backup(conn, payload.filename)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@protected.get("/files")
def list_files():
    with db_session() as conn:
        return {"files": list_owner_files(conn)}


@protected.post("/files")
async def upload_file(
    file: UploadFile = File(...),
    category: str = Form(default="attachment"),
    notes: str = Form(default=""),
):
    data = await file.read()
    with db_session() as conn:
        return upload_owner_file(
            conn,
            filename=file.filename or "upload",
            content_type=file.content_type or "application/octet-stream",
            data=data,
            category=category,
            notes=notes,
        )


@protected.get("/files/{file_id}")
def download_file(file_id: int):
    with db_session() as conn:
        meta, data = download_owner_file(conn, file_id)
        return Response(
            content=data,
            media_type=meta["content_type"],
            headers={
                "Content-Disposition": f'attachment; filename="{meta["original_filename"]}"'
            },
        )


@protected.delete("/files/{file_id}")
def delete_file(file_id: int):
    with db_session() as conn:
        delete_owner_file(conn, file_id)
        return {"deleted": True}


@protected.get("/export")
def export_data(
    format: Literal["json", "csv", "coins_csv", "journal_json", "analytics_json"] = Query(default="json")
):
    with db_session() as conn:
        content, media_type, filename = export_study_data(conn, format)
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )


@protected.post("/reset")
def reset_all_data(payload: ResetDataRequest):
    if payload.confirmation.strip() != "RESET":
        raise HTTPException(
            status_code=400,
            detail="Confirmation text must exactly match 'RESET'",
        )
    with db_session() as conn:
        conn.executescript(
            """
            DELETE FROM coin_transactions;
            DELETE FROM study_journal_entries;
            DELETE FROM manual_study_entries;
            DELETE FROM study_sessions;
            DELETE FROM dsa_revision_history;
            DELETE FROM dsa_questions;
            DELETE FROM backlog_items;
            DELETE FROM daily_tasks;
            DELETE FROM daily_summaries;
            DELETE FROM dl_course_progress;
            DELETE FROM timer_state;
            DELETE FROM semester_periods;
            DELETE FROM subjects;
            DELETE FROM revision_topics;
            DELETE FROM settings;
            """
        )
        seed_defaults(conn)
        ensure_day_initialized(conn)
        return {"reset": True}


app.include_router(protected)

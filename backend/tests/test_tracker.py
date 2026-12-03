from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_tracker.db"
    monkeypatch.setenv("TRACKER_DB_PATH", str(db_file))
    monkeypatch.setenv("TRACKER_BACKUP_DIR", str(tmp_path / "backups"))
    monkeypatch.setenv("TRACKER_UPLOAD_DIR", str(tmp_path / "uploads"))

    from app.database import init_db
    from app.main import app

    init_db()
    with TestClient(app) as test_client:
        yield test_client


def test_1_semester_countdown_from_dec3_to_jan8(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    from app import services

    monkeypatch.setattr(services, "local_today_str", lambda _tz=None: "2026-12-03")
    res = client.get("/api/day/today")
    assert res.status_code == 200
    data = res.json()

    assert data["semester_start_date"] == "2027-01-08"
    assert data["days_until_sem4"] == 36
    assert data["daily_target_minutes"] == 405
    assert data["total_holiday_days"] == 36

    # After semester starts (e.g. 2027-01-10), countdown should never show negative in UI logic
    # and days_until_sem4 is <= 0
    upd = client.put("/api/settings", json={"semester_start_date": "2026-12-01"})
    assert upd.status_code == 200
    day_past = client.get("/api/day/today").json()
    assert day_past["days_until_sem4"] <= 0


def test_2_and_6_and_7_quick_completion_45m_no_double_count_and_undo(client: TestClient):
    day = client.get("/api/day/today").json()
    dl1 = next(t for t in day["tasks"] if t["task_key"] == "dl_s1")
    assert dl1["target_minutes"] == 45

    # Quick Completion adds exactly 45 minutes (2700s)
    res = client.patch(f"/api/tasks/{dl1['id']}", json={"status": "completed"})
    assert res.status_code == 200
    assert res.json()["completion_mode"] == "quick"
    assert res.json()["credited_seconds"] == 2700

    day_after = client.get("/api/day/today").json()
    assert day_after["studied_seconds"] == 2700
    assert day_after["subject_seconds"]["deep_learning"] == 2700
    assert day_after["lifetime_total_seconds"] == 2700

    # Re-completing must be idempotent (never double-count!)
    client.patch(f"/api/tasks/{dl1['id']}", json={"status": "completed"})
    assert client.get("/api/day/today").json()["studied_seconds"] == 2700

    # Attempting to start stopwatch on a Quick-Completed task must be rejected (no double counting!)
    sw_attempt = client.post("/api/timers/dl_s1/start", json={})
    assert sw_attempt.status_code == 400

    # Undo completion must reverse the 45-minute credit
    undo_res = client.patch(f"/api/tasks/{dl1['id']}", json={"status": "pending"})
    assert undo_res.status_code == 200
    assert undo_res.json()["completion_mode"] is None
    assert undo_res.json()["credited_seconds"] == 0

    day_undone = client.get("/api/day/today").json()
    assert day_undone["studied_seconds"] == 0
    assert day_undone["lifetime_total_seconds"] == 0


def test_3_stopwatch_45m_task_credits_actual_elapsed_not_preset(client: TestClient):
    from app.database import db_session
    from app.time_utils import utc_now

    day = client.get("/api/day/today").json()
    dl1 = next(t for t in day["tasks"] if t["task_key"] == "dl_s1")

    # Start stopwatch for dl_s1 and simulate 18 minutes elapsed
    assert client.post("/api/timers/dl_s1/start", json={}).status_code == 200
    with db_session() as conn:
        conn.execute(
            "UPDATE timer_state SET started_at = ? WHERE timer_key = 'dl_s1'",
            ((utc_now() - timedelta(minutes=18)).isoformat(),),
        )

    # Complete via stopwatch -> credits ~1080s (actual), NOT 2700s (preset)!
    comp = client.post("/api/timers/dl_s1/stop", json={"complete_task": True})
    assert comp.status_code == 200

    day_after = client.get("/api/day/today").json()
    dl1_after = next(t for t in day_after["tasks"] if t["task_key"] == "dl_s1")
    assert dl1_after["status"] == "completed"
    assert dl1_after["completion_mode"] == "stopwatch"
    assert 1075 <= dl1_after["credited_seconds"] <= 1085
    assert 1075 <= day_after["studied_seconds"] <= 1085


def test_4_and_5_dsa_checkbox_25m_and_dsa_stopwatch(client: TestClient):
    from app.database import db_session
    from app.time_utils import utc_now

    day = client.get("/api/day/today").json()
    q1 = next(t for t in day["tasks"] if t["task_key"] == "dsa_q1")
    q2 = next(t for t in day["tasks"] if t["task_key"] == "dsa_q2")
    q3 = next(t for t in day["tasks"] if t["task_key"] == "dsa_q3")
    q4 = next(t for t in day["tasks"] if t["task_key"] == "dsa_q4")
    assert q1["target_minutes"] == 25

    # Quick-complete all 4 -> 100 minutes (6000s)
    for q in (q1, q2, q3, q4):
        assert client.patch(f"/api/tasks/{q['id']}", json={"status": "completed"}).status_code == 200

    day_after_4 = client.get("/api/day/today").json()
    assert day_after_4["subject_seconds"]["dsa"] == 6000

    # Undo q4, then use individual question stopwatch on q4 for 12 minutes -> total DSA = 75m + 12m = 87m
    assert client.patch(f"/api/tasks/{q4['id']}", json={"status": "pending"}).status_code == 200
    assert client.post("/api/timers/dsa_q4/start", json={}).status_code == 200
    with db_session() as conn:
        conn.execute(
            "UPDATE timer_state SET started_at = ? WHERE timer_key = 'dsa_q4'",
            ((utc_now() - timedelta(minutes=12)).isoformat(),),
        )
    assert client.post("/api/timers/dsa_q4/stop", json={"complete_task": True}).status_code == 200

    day_final = client.get("/api/day/today").json()
    assert 4500 + 715 <= day_final["subject_seconds"]["dsa"] <= 4500 + 725


def test_8_9_10_timer_pause_resume_persistence_and_switching(client: TestClient):
    from app.database import db_session
    from app.time_utils import utc_now

    assert client.post("/api/timers/dsa_q1/start", json={}).status_code == 200
    with db_session() as conn:
        conn.execute(
            "UPDATE timer_state SET started_at = ? WHERE timer_key = 'dsa_q1'",
            ((utc_now() - timedelta(seconds=120)).isoformat(),),
        )

    # Pause & verify paused time does not advance
    assert client.post("/api/timers/dsa_q1/pause", json={}).status_code == 200
    timers = client.get("/api/timers").json()["timers"]
    q1_t = next(t for t in timers if t["timer_key"] == "dsa_q1")
    assert q1_t["status"] == "paused"
    assert 119 <= q1_t["current_elapsed_seconds"] <= 122

    # Resume and verify switching requires force_switch
    assert client.post("/api/timers/dsa_q1/resume", json={}).status_code == 200
    conflict = client.post("/api/timers/english/start", json={}).json()
    assert conflict["conflict"] is True
    assert conflict["active_timer"]["timer_key"] == "dsa_q1"

    switched = client.post("/api/timers/english/start", json={"force_switch": True}).json()
    assert switched["conflict"] is False
    by_key = {t["timer_key"]: t for t in switched["timers"]}
    assert by_key["dsa_q1"]["status"] == "paused"
    assert by_key["english"]["status"] == "running"


def test_11_12_13_backlog_transfer_completion_credits_today_and_carry_forward(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    from app import services
    from app.database import db_session

    # Day 1 (2026-12-02): complete 1 task (dsa_q1 -> 25m on Dec 2)
    monkeypatch.setattr(services, "local_today_str", lambda _tz=None: "2026-12-02")
    with db_session() as conn:
        services.ensure_day_initialized(conn)
        t1 = conn.execute(
            "SELECT id FROM daily_tasks WHERE date = '2026-12-02' AND task_key = 'dsa_q1'"
        ).fetchone()
    client.patch(f"/api/tasks/{t1['id']}", json={"status": "completed"})

    # Transition to Day 2 (2026-12-03)
    monkeypatch.setattr(services, "local_today_str", lambda _tz=None: "2026-12-03")
    client.post("/api/day/ensure")
    client.post("/api/day/ensure")  # idempotent, no duplicates

    backlog_day2 = client.get("/api/backlog?status=pending").json()["items"]
    assert len(backlog_day2) == 10
    assert all(item["origin_date"] == "2026-12-02" for item in backlog_day2)

    # Complete one backlog item on Day 2 (2026-12-03)
    target_item = backlog_day2[0]
    expected_credit = target_item["original_target_minutes"] * 60
    comp = client.post(f"/api/backlog/{target_item['id']}/complete", json={})
    assert comp.status_code == 200
    assert comp.json()["status"] == "completed"
    assert comp.json()["resolved_date"] == "2026-12-03"
    assert comp.json()["credited_seconds"] == expected_credit

    # Dec 2 historical record MUST remain untouched (still only 25m = 1500s!)
    dec2 = client.get("/api/day/2026-12-02").json()
    assert dec2["studied_seconds"] == 1500
    assert dec2["completed_tasks_count"] == 1

    # Day 2 (2026-12-03) receives the backlog completion credit!
    dec3 = client.get("/api/day/2026-12-03").json()
    assert dec3["studied_seconds"] == expected_credit

    # Skip another backlog item
    assert client.post(f"/api/backlog/{backlog_day2[1]['id']}/skip", json={}).status_code == 200

    # Day 3 (2026-12-04): 8 remaining from Dec 2 + 11 unfinished from Dec 3 = 19
    monkeypatch.setattr(services, "local_today_str", lambda _tz=None: "2026-12-04")
    client.post("/api/day/ensure")
    backlog_day3 = client.get("/api/backlog?status=pending").json()["items"]
    assert len(backlog_day3) == 19


def test_14_to_23_revision_analytics_calendar_export_midnight_and_persistence(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    from app.database import db_session, init_db
    from app.main import app
    from app.services import ensure_day_initialized
    from app.time_utils import get_zone, split_interval_by_local_date

    db_file = tmp_path / "persist.db"
    monkeypatch.setenv("TRACKER_DB_PATH", str(db_file))
    monkeypatch.setenv("TRACKER_BACKUP_DIR", str(tmp_path / "backups"))
    init_db()

    # First backend lifecycle
    with TestClient(app) as c1:
        day = c1.get("/api/day/today").json()
        topic = day["revision_topic"]
        assert topic
        rev = next(t for t in day["tasks"] if t["task_key"] == "dsa_revision")
        c1.patch(f"/api/tasks/{rev['id']}", json={"status": "completed"})
        # Topic must stay identical after completion
        assert c1.get("/api/day/today").json()["revision_topic"] == topic

        # Edit theme & revision duration
        upd = c1.put("/api/settings", json={"theme": "light", "dsa_revision_minutes": 30})
        assert upd.status_code == 200
        assert upd.json()["theme"] == "light"
        assert upd.json()["dsa_revision_minutes"] == 30

    # Simulated backend restart (new TestClient against same SQLite DB)
    with TestClient(app) as c2:
        day2 = c2.get("/api/day/today").json()
        assert day2["revision_topic"] == topic
        assert day2["studied_seconds"] == 3000  # 50m persisted across restart
        assert c2.get("/api/settings").json()["theme"] == "light"

        analytics = c2.get("/api/analytics").json()
        assert analytics["lifetime"]["total_seconds"] == 3000
        assert analytics["monthly"]["total_seconds"] == 3000
        assert analytics["weekly"]["total_seconds"] == 3000
        assert len(analytics["calendar"]) >= 1

        assert c2.get("/api/export?format=csv").status_code == 200
        assert c2.get("/api/export?format=json").status_code == 200

    # Midnight date split verification
    tz = get_zone("Asia/Kolkata")
    s = datetime(2026, 12, 3, 23, 50, 0, tzinfo=tz).astimezone(timezone.utc)
    e = datetime(2026, 12, 4, 0, 15, 0, tzinfo=tz).astimezone(timezone.utc)
    segs = split_interval_by_local_date(s, e, "Asia/Kolkata")
    assert [(seg[0], seg[3]) for seg in segs] == [("2026-12-03", 600), ("2026-12-04", 900)]

    # SQL MUST remain active every day until 8 January 2027, and stop starting 9 January 2027
    with db_session() as conn:
        ensure_day_initialized(conn, "2026-12-13")
        day11_keys = {
            r["task_key"]
            for r in conn.execute(
                "SELECT task_key FROM daily_tasks WHERE date = '2026-12-13'"
            ).fetchall()
        }
        assert "sql_s1" in day11_keys
        assert "sql_s2" in day11_keys

        ensure_day_initialized(conn, "2027-01-08")
        jan8_keys = {
            r["task_key"]
            for r in conn.execute(
                "SELECT task_key FROM daily_tasks WHERE date = '2027-01-08'"
            ).fetchall()
        }
        assert "sql_s1" in jan8_keys
        assert "sql_s2" in jan8_keys

        ensure_day_initialized(conn, "2027-01-09")
        jan9_keys = {
            r["task_key"]
            for r in conn.execute(
                "SELECT task_key FROM daily_tasks WHERE date = '2027-01-09'"
            ).fetchall()
        }
        assert "sql_s1" not in jan9_keys
        assert "sql_s2" not in jan9_keys


def test_manual_extra_study_accounting_exceed_100pct_and_analytics_filters(client: TestClient):
    # Verify default DSA Revision is 50m (4*25 + 50 = 150m DSA)
    assert client.get("/api/settings").json()["dsa_revision_minutes"] == 50

    # Complete all today's tasks (4*25 + 50 + 90 + 45 + (45+45) + 30 = 405m = 6h 45m)
    day = client.get("/api/day/today").json()
    sql_tasks = [t for t in day["tasks"] if t["subject_key"] == "sql"]
    assert [t["task_key"] for t in sql_tasks] == ["sql_s1", "sql_s2"]
    assert all(t["target_minutes"] == 45 for t in sql_tasks)
    assert sum(t["target_minutes"] for t in sql_tasks) == 90
    assert "45 minutes" in sql_tasks[0]["title"]
    assert "45 minutes" in sql_tasks[1]["title"]
    assert sum(t["target_minutes"] for t in day["tasks"]) == 405
    for t in day["tasks"]:
        assert client.patch(f"/api/tasks/{t['id']}", json={"status": "completed"}).status_code == 200

    # Add 60 minutes extra DSA study for today -> 465m = 7h 45m (114.8%)
    extra = client.post(
        "/api/extra-study",
        json={
            "subject_key": "dsa",
            "duration_minutes": 60,
            "description": "Additional LeetCode practice",
            "notes": "Graph hard problems",
        },
    )
    assert extra.status_code == 200
    extra_id = extra.json()["id"]

    day_after = client.get("/api/day/today").json()
    assert day_after["checklist_seconds"] == 405 * 60
    assert day_after["extra_seconds"] == 3600
    assert day_after["studied_seconds"] == 465 * 60
    assert day_after["remaining_seconds"] == 0
    assert day_after["progress_percent"] == 114.8
    assert day_after["coin_summary"]["total_coins"] == 7
    assert day_after["coin_summary"]["remaining_minutes_toward_next"] == 45
    # Daily Study Score remains capped at <= 100 even when extra study exceeds 100%
    assert 0.0 <= day_after["daily_score"]["today_score"] <= 100.0

    # Add extra study for a previous date (2026-12-01) -> must NOT affect today's total!
    past_extra = client.post(
        "/api/extra-study",
        json={
            "subject_key": "other",
            "duration_minutes": 45,
            "study_date": "2026-12-01",
            "description": "Pre-break review",
        },
    )
    assert past_extra.status_code == 200
    assert client.get("/api/day/today").json()["studied_seconds"] == 465 * 60
    assert client.get("/api/day/2026-12-01").json()["studied_seconds"] == 45 * 60

    # Edit today's extra entry to 90 minutes, then verify analytics filters
    upd = client.put(f"/api/extra-study/{extra_id}", json={"duration_minutes": 90})
    assert upd.status_code == 200
    assert client.get("/api/day/today").json()["extra_seconds"] == 5400

    for rng in ("today", "7d", "30d", "all"):
        a = client.get(f"/api/analytics?range_type={rng}")
        assert a.status_code == 200
        payload = a.json()
        assert payload["filter"]["has_data"] is True
        assert payload["target_completion"]["completion_percent"] > 100.0

    custom_empty = client.get(
        "/api/analytics?range_type=custom&start_date=2025-01-01&end_date=2025-01-05"
    ).json()
    assert custom_empty["filter"]["has_data"] is False

    # Delete today's extra entry and verify reversal
    assert client.delete(f"/api/extra-study/{extra_id}").status_code == 200
    assert client.get("/api/day/today").json()["extra_seconds"] == 0


def test_coin_rewards_carry_forward_recalculation_and_no_paused_coins(client: TestClient):
    from app.database import db_session
    from app.time_utils import utc_now

    # 59 minutes = 0 coins
    e1 = client.post(
        "/api/extra-study",
        json={"subject_key": "dsa", "duration_minutes": 59, "study_date": "2026-12-01"},
    ).json()
    assert client.get("/api/coins").json()["total_coins"] == 0

    # Add 1 more minute on a different date (carry forward across days!) -> 60m = 1 coin
    e2 = client.post(
        "/api/extra-study",
        json={"subject_key": "sql", "duration_minutes": 1, "study_date": "2026-12-02"},
    ).json()
    coins = client.get("/api/coins").json()
    assert coins["total_coins"] == 1
    assert coins["remaining_minutes_toward_next"] == 0

    # 150 total minutes -> 2 coins + 30/60 remaining
    e3 = client.post(
        "/api/extra-study",
        json={"subject_key": "dsa", "duration_minutes": 90, "study_date": "2026-12-03"},
    ).json()
    coins = client.get("/api/coins").json()
    assert coins["total_coins"] == 2
    assert coins["remaining_minutes_toward_next"] == 30

    # Delete 60+ minutes -> coins decrease automatically (150 - 90 = 60m = 1 coin)
    assert client.delete(f"/api/extra-study/{e3['id']}").status_code == 200
    assert client.get("/api/coins").json()["total_coins"] == 1

    # Edit historical entry (59 -> 19) -> total 20m -> 0 coins!
    assert client.put(f"/api/extra-study/{e1['id']}", json={"duration_minutes": 19}).status_code == 200
    assert client.get("/api/coins").json()["total_coins"] == 0

    # Running/paused unstopped timer MUST NOT award coins
    assert client.post("/api/timers/dsa_q1/start", json={}).status_code == 200
    with db_session() as conn:
        conn.execute(
            "UPDATE timer_state SET started_at = ? WHERE timer_key = 'dsa_q1'",
            ((utc_now() - timedelta(minutes=70)).isoformat(),),
        )
    assert client.post("/api/timers/dsa_q1/pause", json={}).status_code == 200
    assert client.get("/api/coins").json()["total_coins"] == 0


def test_journal_heatmap_personal_best_backlog_age_backups_and_exports(
    client: TestClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    from app import services

    monkeypatch.setenv("TRACKER_BACKUP_DIR", str(tmp_path / "backups"))

    # Study Journal CRUD + Search + Date Filter
    j = client.post(
        "/api/journal",
        json={
            "entry_date": "2026-12-03",
            "studied_text": "Binary Search on Answer",
            "understood_text": "Monotonic predicate invariant",
            "difficult_text": "Off-by-one bounds",
            "revise_text": "Aggressive Cows",
            "improve_text": "Dry run edge cases",
            "general_notes": "Solid session",
        },
    )
    assert j.status_code == 200
    jid = j.json()["id"]
    assert len(client.get("/api/journal?q=Monotonic").json()["entries"]) == 1
    assert client.put(f"/api/journal/{jid}", json={"general_notes": "Updated note"}).status_code == 200

    # Extra study + Personal Best recalculation
    e = client.post(
        "/api/extra-study",
        json={"subject_key": "dsa", "duration_minutes": 120, "study_date": "2026-12-03"},
    ).json()
    pb1 = client.get("/api/personal-best").json()
    assert pb1["records"]["highest_day"]["hours"] == 2.0
    assert pb1["records"]["most_coins_day"]["coins"] == 2

    # Delete entry -> Personal Best must drop back (never keep stale false record!)
    assert client.delete(f"/api/extra-study/{e['id']}").status_code == 200
    pb2 = client.get("/api/personal-best").json()
    assert pb2["records"]["highest_day"] is None
    assert pb2["records"]["most_coins_day"] is None

    # Heatmap & Period filtering
    hm = client.get("/api/heatmap?year=2026").json()
    assert hm["year"] == 2026
    assert len(hm["days"]) == 365

    assert client.get("/api/analytics?period=holiday").status_code == 200
    assert client.get("/api/analytics?period=semester4").status_code == 200

    # Backlog Age verification (today -> +3 days = 3 days old)
    from datetime import date

    orig_today = date.fromisoformat(client.get("/api/day/today").json()["today"])
    plus_3 = (orig_today + timedelta(days=3)).isoformat()
    monkeypatch.setattr(services, "local_today_str", lambda _tz=None: plus_3)
    bl_res = client.get("/api/backlog?status=pending&age=1-3").json()["items"]
    assert len(bl_res) > 0
    assert all(item["age_days"] == 3 and item["age_label"] == "3 days old" for item in bl_res)

    # Manual Backup & Restore
    bk = client.post("/api/backups")
    assert bk.status_code == 200
    filename = bk.json()["filename"]
    assert len(client.get("/api/backups").json()["backups"]) >= 1
    assert client.post("/api/backups/restore", json={"filename": filename, "confirmation": "RESTORE"}).status_code == 200

    # All Export formats
    for fmt in ("csv", "json", "coins_csv", "journal_json", "analytics_json"):
        assert client.get(f"/api/export?format={fmt}").status_code == 200

    # Delete Journal Entry
    assert client.delete(f"/api/journal/{jid}").status_code == 200


def test_safe_migration_sql_90_total_405_preserves_history(client: TestClient):
    from app import database
    from app.time_utils import local_today_str

    today_str = local_today_str("Asia/Kolkata")

    # Simulate an existing pre-migration DB state (SQL=45, settings=360, historical row=360)
    with database.db_session() as conn:
        conn.execute("DELETE FROM schema_migrations WHERE key IN ('sql_90_total_405_v1', 'sql_two_sessions_45_45_v1')")
        conn.execute("UPDATE subjects SET daily_target_minutes = 45 WHERE key = 'sql'")
        conn.execute("UPDATE settings SET daily_target_minutes = 360 WHERE id = 1")
        conn.execute("DELETE FROM daily_tasks WHERE date = ? AND task_key = 'sql_s2'", (today_str,))
        conn.execute(
            """
            INSERT OR REPLACE INTO daily_summaries (date, daily_target_minutes, revision_topic, notes, created_at)
            VALUES ('2026-12-01', 360, 'Arrays', 'Historical note', '2026-12-01T10:00:00Z')
            """
        )
        conn.execute(
            """
            UPDATE daily_summaries SET daily_target_minutes = 360 WHERE date = ?
            """,
            (today_str,),
        )
        conn.execute(
            """
            UPDATE daily_tasks
            SET title = 'SQL — Session (45 minutes)', target_minutes = 45, status = 'pending'
            WHERE date = ? AND task_key = 'sql_s1'
            """,
            (today_str,),
        )

    database.init_db()

    with database.db_session() as conn:
        sql_target = conn.execute(
            "SELECT daily_target_minutes FROM subjects WHERE key = 'sql'"
        ).fetchone()[0]
        settings_target = conn.execute(
            "SELECT daily_target_minutes FROM settings WHERE id = 1"
        ).fetchone()[0]
        past_target = conn.execute(
            "SELECT daily_target_minutes FROM daily_summaries WHERE date = '2026-12-01'"
        ).fetchone()[0]
        today_target = conn.execute(
            "SELECT daily_target_minutes FROM daily_summaries WHERE date = ?",
            (today_str,),
        ).fetchone()[0]
        today_sql_tasks = conn.execute(
            "SELECT task_key, title, target_minutes FROM daily_tasks WHERE date = ? AND subject_key = 'sql' ORDER BY sort_order ASC",
            (today_str,),
        ).fetchall()

    assert sql_target == 90
    assert settings_target == 405
    assert past_target == 360  # Historical record preserved
    assert today_target == 405
    assert [(r["task_key"], r["target_minutes"]) for r in today_sql_tasks] == [
        ("sql_s1", 45),
        ("sql_s2", 45),
    ]


def test_account_free_open_access_and_obsolete_auth_cleanup(client: TestClient):
    from app.database import db_session, init_db
    from app.main import app

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # Fresh client accesses all study endpoints immediately without login or CSRF
    with TestClient(app) as open_client:
        for endpoint in (
            "/api/day/today",
            "/api/settings",
            "/api/analytics",
            "/api/coins",
            "/api/backups",
            "/api/files",
            "/api/history",
            "/api/personal-best",
            "/api/heatmap",
        ):
            assert open_client.get(endpoint).status_code == 200

        # Auth endpoints do not exist
        assert open_client.get("/api/auth/status").status_code == 404
        assert open_client.post("/api/auth/login", json={}).status_code == 404
        assert open_client.post("/api/auth/register", json={}).status_code == 404
        assert open_client.post("/api/auth/signup", json={}).status_code == 404
        assert open_client.post("/api/auth/setup", json={}).status_code == 404

    # Verify obsolete auth tables do not exist and are safely cleaned if present from older DB
    with db_session() as conn:
        conn.execute("DELETE FROM schema_migrations WHERE key = 'remove_auth_tables_v1'")
        conn.execute("CREATE TABLE IF NOT EXISTS owner_accounts (id INTEGER PRIMARY KEY)")
        conn.execute("CREATE TABLE IF NOT EXISTS auth_sessions (id INTEGER PRIMARY KEY)")
        conn.execute("CREATE TABLE IF NOT EXISTS login_attempts (ip_address TEXT PRIMARY KEY)")
        conn.execute("INSERT OR IGNORE INTO owner_accounts (id) VALUES (1)")

    init_db()

    with db_session() as conn:
        tables = {
            r["name"]
            for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()
        }
        assert "owner_accounts" not in tables
        assert "auth_sessions" not in tables
        assert "login_attempts" not in tables
        # Study data remains completely intact
        assert conn.execute("SELECT COUNT(*) AS cnt FROM subjects").fetchone()["cnt"] == 5


def test_cross_device_sync_idempotency_coin_audit_and_restart_persistence(
    client: TestClient,
):
    from app.database import init_db
    from app.main import app

    # Device 1 (laptop) logs 60m extra study with Idempotency-Key (replay retry safe)
    idem_headers = {"Idempotency-Key": "sync-test-extra-1"}
    e1 = client.post(
        "/api/extra-study",
        json={"subject_key": "dsa", "duration_minutes": 60, "description": "Graphs"},
        headers=idem_headers,
    )
    e2 = client.post(
        "/api/extra-study",
        json={"subject_key": "dsa", "duration_minutes": 60, "description": "Graphs"},
        headers=idem_headers,
    )
    assert e1.status_code == 200 and e2.status_code == 200
    assert e1.json()["id"] == e2.json()["id"]
    entry_id = e1.json()["id"]

    # Re-initialize DB (simulates backend restart without data loss)
    init_db()

    # Device 2 (mobile browser) accesses the exact same central DB directly
    with TestClient(app) as mobile:
        m_day = mobile.get("/api/day/today").json()
        assert m_day["extra_seconds"] == 3600
        assert m_day["coin_summary"]["total_coins"] == 1

        m_coins = mobile.get("/api/coins").json()
        assert m_coins["total_coins"] == 1
        assert len(m_coins["transactions"]) >= 1
        assert m_coins["transactions"][0]["delta_coins"] == 1

        # Mobile deletes the extra study entry -> coin balance recalculates back to 0 and audits -1
        assert mobile.delete(f"/api/extra-study/{entry_id}").status_code == 200
        m_coins_after = mobile.get("/api/coins").json()
        assert m_coins_after["total_coins"] == 0
        assert m_coins_after["transactions"][0]["delta_coins"] == -1

    # Laptop immediately observes mobile's change
    assert client.get("/api/day/today").json()["extra_seconds"] == 0


def test_file_upload_validation_download_and_delete(client: TestClient):
    # Reject disallowed executable/unknown file type
    bad = client.post(
        "/api/files",
        files={"file": ("malware.exe", b"MZ...", "application/x-msdownload")},
    )
    assert bad.status_code == 400

    # Upload valid study notes attachment
    up = client.post(
        "/api/files",
        files={"file": ("dp_notes.txt", b"Bellman equations & memoization", "text/plain")},
        data={"category": "notes", "notes": "DP revision sheet"},
    )
    assert up.status_code == 200
    file_meta = up.json()
    file_id = file_meta["id"]
    assert file_meta["original_filename"] == "dp_notes.txt"
    assert file_meta["storage_provider"] == "local"

    # Download verifies integrity
    dl = client.get(f"/api/files/{file_id}")
    assert dl.status_code == 200
    assert dl.content == b"Bellman equations & memoization"

    assert client.delete(f"/api/files/{file_id}").status_code == 200
    assert client.get(f"/api/files/{file_id}").status_code == 404


def test_postgres_sql_translation_and_real_sqlite_migration_dry_run():
    from app.database import build_schema_sql, translate_sql_for_postgres
    from app.migrate_sqlite_to_postgres import inspect_sqlite_source

    pg_sql = translate_sql_for_postgres(
        "INSERT OR IGNORE INTO settings (id, timezone) VALUES (?, 'Asia/Kolkata?')"
    )
    assert "INSERT INTO settings" in pg_sql
    assert "%s" in pg_sql
    assert "'Asia/Kolkata?'" in pg_sql
    assert "ON CONFLICT DO NOTHING" in pg_sql

    pg_ddl = build_schema_sql("postgres")
    assert "SERIAL PRIMARY KEY" in pg_ddl
    assert "AUTOINCREMENT" not in pg_ddl
    assert "owner_accounts" not in pg_ddl
    assert "auth_sessions" not in pg_ddl
    assert "coin_transactions" in pg_ddl
    assert "uploaded_files" in pg_ddl

    real_db = Path(__file__).resolve().parent.parent / "data" / "tracker.db"
    if real_db.exists():
        summary = inspect_sqlite_source(real_db)
        assert summary["table_counts"]["settings"] == 1
        assert summary["table_counts"]["subjects"] == 5


def test_no_sqlite_specific_sql_and_postgres_timer_ordering(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    import ast
    import re
    from app import services

    app_dir = Path(__file__).resolve().parent.parent / "app"
    forbidden_patterns = (
        re.compile(r"\browid\b", re.IGNORECASE),
        re.compile(r"\bINSERT\s+OR\s+IGNORE\b", re.IGNORECASE),
        re.compile(r"\bINSERT\s+OR\s+REPLACE\b", re.IGNORECASE),
        re.compile(r"\bLIMIT\s+-1\b", re.IGNORECASE),
        re.compile(r"\.lastrowid\b"),
        re.compile(r"\bGROUP_CONCAT\b", re.IGNORECASE),
        re.compile(r"\bjulianday\b", re.IGNORECASE),
    )

    for module_name in ("main.py", "services.py", "metrics.py", "storage.py"):
        src = (app_dir / module_name).read_text(encoding="utf-8")
        tree = ast.parse(src, filename=module_name)
        for node in ast.walk(tree):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and node.func.attr in ("execute", "executescript")
                and node.args
                and isinstance(node.args[0], ast.Constant)
                and isinstance(node.args[0].value, str)
            ):
                sql = node.args[0].value
                for pat in forbidden_patterns:
                    assert not pat.search(sql), (
                        f"SQLite-only pattern {pat.pattern!r} found in {module_name}:{node.lineno}: {sql}"
                    )

    # Also ensure serialize_timers orders default timers cleanly without rowid,
    # followed by backlog_* timers
    monkeypatch.setattr(services, "local_today_str", lambda _tz=None: "2026-12-03")
    client.get("/api/day/today")
    monkeypatch.setattr(services, "local_today_str", lambda _tz=None: "2026-12-04")
    client.post("/api/day/ensure")
    backlog = client.get("/api/backlog?status=pending").json()["items"]
    bl_id = backlog[0]["id"]
    assert client.post(f"/api/timers/backlog_{bl_id}/start").status_code == 200
    timers = client.get("/api/timers").json()["timers"]
    keys = [t["timer_key"] for t in timers]
    assert keys[:12] == [
        "dsa",
        "dsa_q1",
        "dsa_q2",
        "dsa_q3",
        "dsa_q4",
        "dsa_revision",
        "dl_s1",
        "dl_s2",
        "advanced_ml",
        "sql_s1",
        "sql_s2",
        "english",
    ]
    assert f"backlog_{bl_id}" in keys[12:]

    # Case-insensitive journal search (portable LOWER(...) LIKE LOWER(...))
    client.post(
        "/api/journal",
        json={"entry_date": "2026-12-04", "studied_text": "PostgreSQL Compatibility Fix"},
    )
    found = client.get("/api/journal?q=postgresql").json()["entries"]
    assert len(found) == 1
    assert "PostgreSQL Compatibility Fix" in found[0]["studied_text"]


def test_sql_two_sessions_independent_timers_and_analytics(client: TestClient):
    from datetime import datetime, timedelta, timezone
    from app.database import db_session

    day = client.get("/api/day/today").json()
    sql_s1 = next(t for t in day["tasks"] if t["task_key"] == "sql_s1")
    sql_s2 = next(t for t in day["tasks"] if t["task_key"] == "sql_s2")
    assert sql_s1["target_minutes"] == 45
    assert sql_s2["target_minutes"] == 45

    # Quick-complete SQL Session 1 -> must NOT complete SQL Session 2
    assert client.patch(f"/api/tasks/{sql_s1['id']}", json={"status": "completed"}).status_code == 200
    day_mid = client.get("/api/day/today").json()
    s1_mid = next(t for t in day_mid["tasks"] if t["task_key"] == "sql_s1")
    s2_mid = next(t for t in day_mid["tasks"] if t["task_key"] == "sql_s2")
    assert s1_mid["status"] == "completed"
    assert s1_mid["credited_seconds"] == 2700
    assert s2_mid["status"] == "pending"
    assert day_mid["subject_seconds"]["sql"] == 2700

    # Independent timer on sql_s2 works & blocks simultaneous second timer
    assert client.post("/api/timers/sql_s2/start", json={}).status_code == 200
    conflict = client.post("/api/timers/dsa/start", json={}).json()
    assert conflict["conflict"] is True

    # Simulate 30m elapsed on sql_s2 and complete via stopwatch
    with db_session() as conn:
        past_iso = (datetime.now(timezone.utc) - timedelta(minutes=30)).isoformat()
        conn.execute(
            "UPDATE timer_state SET started_at = ? WHERE timer_key = 'sql_s2'",
            (past_iso,),
        )
    done = client.post("/api/timers/sql_s2/stop", json={"complete_task": True})
    assert done.status_code == 200

    day_end = client.get("/api/day/today").json()
    assert day_end["subject_seconds"]["sql"] >= 4500  # 45m + 30m
    assert day_end["sql_progress"]["completed_days"] == 1
    analytics = client.get("/api/analytics?range_type=today").json()
    assert analytics["lifetime"]["by_subject_seconds"]["sql"] >= 4500

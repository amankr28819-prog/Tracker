from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_tracker.db"
    monkeypatch.setenv("TRACKER_DB_PATH", str(db_file))

    from app.database import init_db
    from app.main import app

    init_db()
    with TestClient(app) as test_client:
        yield test_client


def test_new_day_checklist_and_default_target(client: TestClient):
    res = client.get("/api/day/today")
    assert res.status_code == 200
    data = res.json()

    # Standard daily target is 360 minutes (6 hours) with SQL active
    assert data["daily_target_minutes"] == 360
    assert data["semester_start_date"] is None
    assert data["days_until_sem4"] is None

    task_keys = {t["task_key"] for t in data["tasks"]}
    assert task_keys == {
        "dsa_q1",
        "dsa_q2",
        "dsa_q3",
        "dsa_q4",
        "dsa_revision",
        "dl_s1",
        "dl_s2",
        "aml_s1",
        "sql_s1",
        "eng_s1",
    }

    # Calling ensure again should not duplicate tasks
    res2 = client.post("/api/day/ensure")
    assert res2.status_code == 200
    assert len(res2.json()["tasks"]) == 10


def test_dsa_question_completion_and_revision_persistence(client: TestClient):
    day = client.get("/api/day/today").json()
    rev_topic = day["revision_topic"]
    assert rev_topic

    # Refreshing should keep the exact same revision topic
    day_again = client.get("/api/day/today").json()
    assert day_again["revision_topic"] == rev_topic

    q1 = next(t for t in day["tasks"] if t["task_key"] == "dsa_q1")
    rev = next(t for t in day["tasks"] if t["task_key"] == "dsa_revision")

    # Edit DSA question fields
    upd = client.patch(
        f"/api/dsa/questions/{q1['id']}",
        json={
            "topic": "Graphs",
            "question_name": "200. Number of Islands",
            "leetcode_url": "https://leetcode.com/problems/number-of-islands/",
            "difficulty": "Medium",
            "time_spent_minutes": 35,
            "notes": "BFS grid traversal",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["question_name"] == "200. Number of Islands"

    # Complete both q1 and revision task
    assert client.patch(f"/api/tasks/{q1['id']}", json={"status": "completed"}).status_code == 200
    assert client.patch(f"/api/tasks/{rev['id']}", json={"status": "completed"}).status_code == 200

    # Completing revision task must NOT change today's revision topic
    day_after_complete = client.get("/api/day/today").json()
    assert day_after_complete["revision_topic"] == rev_topic
    assert day_after_complete["completed_tasks_count"] == 2

    # Regenerate topic explicitly
    regen = client.post(f"/api/day/{day['date']}/revision-topic/regenerate")
    assert regen.status_code == 200
    new_topic = regen.json()["revision_topic"]
    assert new_topic != rev_topic


def test_timer_lifecycle_persistence_and_subject_switching(client: TestClient):
    from app.database import db_session
    from app.time_utils import utc_now

    # Start DSA timer
    res = client.post("/api/timers/dsa/start", json={})
    assert res.status_code == 200
    assert res.json()["conflict"] is False

    # Simulate 25 minutes elapsed by backdating started_at in DB
    past_start = (utc_now() - timedelta(minutes=25)).isoformat()
    with db_session() as conn:
        conn.execute(
            "UPDATE timer_state SET started_at = ? WHERE timer_key = 'dsa'",
            (past_start,),
        )

    # Attempt to start Deep Learning Session 1 without force_switch -> conflict!
    conflict = client.post("/api/timers/dl_s1/start", json={})
    assert conflict.status_code == 200
    assert conflict.json()["conflict"] is True
    assert conflict.json()["active_timer"]["timer_key"] == "dsa"

    # Force switch -> pauses DSA and starts dl_s1
    switched = client.post("/api/timers/dl_s1/start", json={"force_switch": True})
    assert switched.status_code == 200
    assert switched.json()["conflict"] is False

    timers = {t["timer_key"]: t for t in switched.json()["timers"]}
    assert timers["dsa"]["status"] == "paused"
    assert timers["dsa"]["accumulated_seconds"] >= 1495
    assert timers["dl_s1"]["status"] == "running"

    # Simulate pause on dl_s1 -> paused time should NOT accumulate
    assert client.post("/api/timers/dl_s1/pause", json={}).status_code == 200
    paused_state = client.get("/api/timers").json()["timers"]
    dl_paused = next(t for t in paused_state if t["timer_key"] == "dl_s1")
    acc_before = dl_paused["current_elapsed_seconds"]

    # Stop DSA timer (flushes to study_sessions)
    assert client.post("/api/timers/dsa/stop", json={}).status_code == 200

    # Daily total time should include DSA's ~25 mins + dl_s1's paused time
    day = client.get("/api/day/today").json()
    assert day["subject_seconds"]["dsa"] >= 1495
    assert day["studied_seconds"] >= 1495 + acc_before


def test_backlog_transfer_completion_and_no_duplicates(client: TestClient):
    from app.database import db_session
    from app.services import ensure_day_initialized

    # Initialize Day 1 (2026-12-03) and complete only 1 task
    with db_session() as conn:
        ensure_day_initialized(conn, "2026-12-03")
        first_task = conn.execute(
            "SELECT id FROM daily_tasks WHERE date = '2026-12-03' AND task_key = 'dsa_q1'"
        ).fetchone()
        conn.execute(
            "UPDATE daily_tasks SET status = 'completed' WHERE id = ?",
            (first_task["id"],),
        )

    # Transition to Day 2 (2026-12-04)
    with db_session() as conn:
        ensure_day_initialized(conn, "2026-12-04")
        # Calling ensure again must not duplicate backlog entries
        ensure_day_initialized(conn, "2026-12-04")

    backlog = client.get("/api/backlog?status=pending").json()["items"]
    # 10 total tasks on 2026-12-03 minus 1 completed = 9 backlog items
    assert len(backlog) == 9
    assert all(item["origin_date"] == "2026-12-03" for item in backlog)

    # Historical record of 2026-12-03 must remain intact (1 completed, 9 pending)
    hist_day1 = client.get("/api/day/2026-12-03").json()
    assert hist_day1["completed_tasks_count"] == 1
    assert hist_day1["pending_tasks_count"] == 9

    # Complete one backlog item & skip another
    complete_res = client.post(f"/api/backlog/{backlog[0]['id']}/complete", json={})
    assert complete_res.status_code == 200
    assert complete_res.json()["status"] == "completed"

    skip_res = client.post(f"/api/backlog/{backlog[1]['id']}/skip", json={})
    assert skip_res.status_code == 200
    assert skip_res.json()["status"] == "skipped"

    # Transition to Day 3 (2026-12-05): 7 remaining from Dec 3 + 10 unfinished from Dec 4 = 17
    with db_session() as conn:
        ensure_day_initialized(conn, "2026-12-05")

    pending_day3 = client.get("/api/backlog?status=pending").json()["items"]
    assert len(pending_day3) == 17
    assert sum(1 for item in pending_day3 if item["origin_date"] == "2026-12-03") == 7
    assert sum(1 for item in pending_day3 if item["origin_date"] == "2026-12-04") == 10


def test_sql_10_day_auto_disable_and_midnight_timer_split(client: TestClient):
    from app.database import db_session
    from app.services import ensure_day_initialized
    from app.time_utils import get_zone

    # Day 11 (2026-12-13) -> SQL should not be auto-generated as a compulsory daily task
    with db_session() as conn:
        ensure_day_initialized(conn, "2026-12-13")
        day11_keys = {
            r["task_key"]
            for r in conn.execute(
                "SELECT task_key FROM daily_tasks WHERE date = '2026-12-13'"
            ).fetchall()
        }
        assert "sql_s1" not in day11_keys

        # Check midnight interval split in Asia/Kolkata
        tz = get_zone("Asia/Kolkata")
        start_ist = datetime(2026, 12, 3, 23, 50, 0, tzinfo=tz).astimezone(timezone.utc)
        end_ist = datetime(2026, 12, 4, 0, 15, 0, tzinfo=tz).astimezone(timezone.utc)
        from app.time_utils import split_interval_by_local_date

        segs = split_interval_by_local_date(start_ist, end_ist, "Asia/Kolkata")
        assert len(segs) == 2
        assert segs[0][0] == "2026-12-03" and segs[0][3] == 600
        assert segs[1][0] == "2026-12-04" and segs[1][3] == 900


def test_settings_countdown_analytics_history_and_exports(client: TestClient):
    # Set semester start date & theme
    upd = client.put(
        "/api/settings",
        json={"semester_start_date": "2027-01-15", "theme": "light"},
    )
    assert upd.status_code == 200
    assert upd.json()["theme"] == "light"

    day = client.get("/api/day/today").json()
    assert day["days_until_sem4"] is not None

    # Analytics & History endpoints
    analytics = client.get("/api/analytics")
    assert analytics.status_code == 200
    assert "lifetime" in analytics.json()
    assert "weekly" in analytics.json()
    assert "calendar" in analytics.json()

    history = client.get("/api/history")
    assert history.status_code == 200
    assert len(history.json()["days"]) >= 1

    # Exports
    csv_res = client.get("/api/export?format=csv")
    assert csv_res.status_code == 200
    assert "Total Study Minutes" in csv_res.text

    json_res = client.get("/api/export?format=json")
    assert json_res.status_code == 200
    assert "days" in json_res.json()

    # Reset requires exact confirmation
    bad_reset = client.post("/api/reset", json={"confirmation": "no"})
    assert bad_reset.status_code == 400

    good_reset = client.post("/api/reset", json={"confirmation": "RESET"})
    assert good_reset.status_code == 200
    assert good_reset.json()["reset"] is True

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

DEFAULT_TIMEZONE = "Asia/Kolkata"
DEFAULT_START_DATE = "2026-12-03"


def get_zone(tz_name: str | None = None) -> ZoneInfo:
    return ZoneInfo(tz_name or DEFAULT_TIMEZONE)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_iso() -> str:
    return utc_now().isoformat()


def parse_iso(dt_str: str) -> datetime:
    dt = datetime.fromisoformat(dt_str)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def local_now(tz_name: str | None = None) -> datetime:
    return utc_now().astimezone(get_zone(tz_name))


def local_today(tz_name: str | None = None) -> date:
    return local_now(tz_name).date()


def local_today_str(tz_name: str | None = None) -> str:
    return local_today(tz_name).isoformat()


def split_interval_by_local_date(
    start_utc: datetime,
    end_utc: datetime,
    tz_name: str | None = None,
) -> list[tuple[str, datetime, datetime, int]]:
    """Split a UTC [start_utc, end_utc] interval across local calendar days.

    Returns list of (local_date_str, seg_start_utc, seg_end_utc, duration_seconds).
    """
    if end_utc <= start_utc:
        return []

    tz = get_zone(tz_name)
    start_local = start_utc.astimezone(tz)
    end_local = end_utc.astimezone(tz)

    segments: list[tuple[str, datetime, datetime, int]] = []
    cur_date = start_local.date()
    last_date = end_local.date()

    while cur_date <= last_date:
        day_start_local = datetime.combine(cur_date, time.min, tzinfo=tz)
        next_day_start_local = datetime.combine(
            cur_date + timedelta(days=1), time.min, tzinfo=tz
        )

        seg_start = max(start_local, day_start_local)
        seg_end = min(end_local, next_day_start_local)
        seconds = int((seg_end - seg_start).total_seconds())
        if seconds > 0:
            segments.append(
                (
                    cur_date.isoformat(),
                    seg_start.astimezone(timezone.utc),
                    seg_end.astimezone(timezone.utc),
                    seconds,
                )
            )
        cur_date += timedelta(days=1)

    return segments

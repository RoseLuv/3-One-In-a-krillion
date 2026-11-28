"""Time handling. Stored times are UTC; managers type wall-clock times in the event's zone."""

import re
from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo, available_timezones

from app.models import Session, utcnow

LOCAL_FORMAT = "%Y-%m-%dT%H:%M"
_LOCAL_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$")

# Changing any of these changes what a calendar app shows.
CALENDAR_FIELDS = frozenset(
    {"title", "description", "speakers", "room_id", "room_label_raw", "starts_at", "ends_at"}
)


class LocalTimeError(ValueError):
    pass


def is_valid_timezone(name: str) -> bool:
    return name in available_timezones()


def parse_local(value: str) -> datetime:
    if not _LOCAL_PATTERN.match(value):
        raise LocalTimeError(f"'{value}' is not in the form YYYY-MM-DDTHH:MM")
    try:
        return datetime.strptime(value, LOCAL_FORMAT)
    except ValueError as exc:
        raise LocalTimeError(f"'{value}' is not a real date and time") from exc


def local_to_utc(value: str, tz_name: str) -> datetime:
    """Convert a wall-clock time to UTC.

    A time skipped by a daylight-saving change is rejected. A time that happens
    twice resolves to the first occurrence.
    """
    naive = parse_local(value)
    zone = ZoneInfo(tz_name)
    as_utc = naive.replace(tzinfo=zone).astimezone(UTC)
    if as_utc.astimezone(zone).replace(tzinfo=None) != naive:
        raise LocalTimeError(f"'{value}' does not exist in {tz_name} (clocks skip it)")
    return as_utc


def utc_to_local(value: datetime, tz_name: str) -> str:
    return value.astimezone(ZoneInfo(tz_name)).strftime(LOCAL_FORMAT)


def day_bounds_utc(day: date, tz_name: str) -> tuple[datetime, datetime]:
    zone = ZoneInfo(tz_name)
    start = datetime.combine(day, time.min, tzinfo=zone)
    end = datetime.combine(day + timedelta(days=1), time.min, tzinfo=zone)
    return start.astimezone(UTC), end.astimezone(UTC)


def touch(session: Session) -> None:
    """Bump iCalendar SEQUENCE and LAST-MODIFIED so calendar apps pick up the change."""
    session.sequence = (session.sequence or 0) + 1
    session.updated_at = utcnow()


def apply_session_changes(session: Session, changes: dict[str, Any]) -> None:
    calendar_changed = False
    for field, value in changes.items():
        if getattr(session, field) != value:
            setattr(session, field, value)
            calendar_changed = calendar_changed or field in CALENDAR_FIELDS
    if calendar_changed:
        touch(session)


def shift_to_timezone(value: datetime, old_tz: str, new_tz: str) -> datetime:
    """Keep the wall-clock time when a manager corrects the event's time zone."""
    wall = value.astimezone(ZoneInfo(old_tz)).replace(tzinfo=None)
    return wall.replace(tzinfo=ZoneInfo(new_tz)).astimezone(UTC)

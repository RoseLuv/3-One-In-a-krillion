"""iCalendar output."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, timedelta
from urllib.parse import quote

from icalendar import Alarm, Calendar
from icalendar import Event as CalendarEvent

from app.config import Settings
from app.models import Event, Room, Session


@dataclass
class CalendarItem:
    session: Session
    event: Event
    room: Room | None


def location_for(item: CalendarItem) -> str:
    """"Room name (CODE), location text, venue"."""
    parts: list[str] = []
    if item.room is not None:
        parts.append(f"{item.room.name} ({item.room.code})")
        parts.append(item.room.location_text)
    else:
        parts.append(item.session.room_label_raw)
    parts.append(item.event.venue_name)
    return ", ".join(p for p in parts if p)


def page_url(item: CalendarItem, settings: Settings) -> str:
    base = f"{settings.public_base_url.rstrip('/')}/e/{item.event.slug}"
    if item.room is None:
        return f"{base}/schedule"
    return f"{base}/rooms/{quote(item.room.code, safe='')}"


def _description(item: CalendarItem, url: str) -> str:
    parts = [item.session.description]
    if item.session.speakers:
        parts.append("Speakers: " + ", ".join(item.session.speakers))
    if item.session.ends_at is None:
        parts.append("End time not announced.")
    parts.append(url)
    return "\n\n".join(p for p in parts if p)


def _vevent(item: CalendarItem, settings: Settings, alarm_minutes: int | None) -> CalendarEvent:
    session = item.session
    url = page_url(item, settings)
    modified = session.updated_at.astimezone(UTC)

    vevent = CalendarEvent()
    vevent.add("uid", f"session-{session.id}@{settings.ics_domain}")
    vevent.add("dtstamp", modified)
    vevent.add("last-modified", modified)
    vevent.add("sequence", session.sequence)
    vevent.add("dtstart", session.starts_at.astimezone(UTC))
    # No DTEND when the end is unknown: inventing a duration would mislead.
    if session.ends_at is not None:
        vevent.add("dtend", session.ends_at.astimezone(UTC))
    vevent.add("summary", session.title)
    vevent.add("location", location_for(item))
    vevent.add("description", _description(item, url))
    vevent.add("url", url)

    if alarm_minutes is not None:
        alarm = Alarm()
        alarm.add("action", "DISPLAY")
        alarm.add("description", session.title)
        alarm.add("trigger", timedelta(minutes=-alarm_minutes))
        vevent.add_component(alarm)
    return vevent


def build_calendar(
    items: Iterable[CalendarItem],
    settings: Settings,
    *,
    name: str,
    alarm_minutes: int | None = None,
) -> bytes:
    calendar = Calendar()
    calendar.add("prodid", "-//event-venue-app//EN")
    calendar.add("version", "2.0")
    calendar.add("calscale", "GREGORIAN")
    calendar.add("method", "PUBLISH")
    calendar.add("x-wr-calname", name)
    calendar.add("x-published-ttl", "PT1H")
    for item in items:
        calendar.add_component(_vevent(item, settings, alarm_minutes))
    return calendar.to_ical()

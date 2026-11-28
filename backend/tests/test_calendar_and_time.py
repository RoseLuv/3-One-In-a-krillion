from datetime import UTC, datetime

import pytest
from icalendar import Calendar

from app.config import get_settings
from app.models import Event, Room, Session
from app.services.ics import CalendarItem, build_calendar
from app.services.scheduling import (
    LocalTimeError,
    apply_session_changes,
    local_to_utc,
    utc_to_local,
)


def make_item(**session_fields):
    event = Event(slug="conf", name="Conf", venue_name="City Hall", timezone="Europe/Bratislava")
    room = Room(code="HALL-A", name="Main hall", location_text="2nd floor")
    session = Session(
        id=7,
        title="Keynote",
        description="",
        speakers=[],
        room_label_raw="",
        starts_at=datetime(2027, 3, 1, 8, 0, tzinfo=UTC),
        ends_at=datetime(2027, 3, 1, 9, 0, tzinfo=UTC),
        sequence=0,
        updated_at=datetime(2027, 1, 1, tzinfo=UTC),
    )
    for key, value in session_fields.items():
        setattr(session, key, value)
    return CalendarItem(session, event, room)


def parse_event(item, **kwargs):
    raw = build_calendar([item], get_settings(), name="Test", **kwargs)
    return next(iter(Calendar.from_ical(raw).walk("VEVENT")))


def test_ics_round_trip():
    vevent = parse_event(make_item(), alarm_minutes=15)

    assert str(vevent["uid"]).startswith("session-7@")
    assert vevent.decoded("dtstart") == datetime(2027, 3, 1, 8, 0, tzinfo=UTC)
    assert str(vevent["location"]) == "Main hall (HALL-A), 2nd floor, City Hall"
    assert "/e/conf/rooms/HALL-A" in str(vevent["description"])
    assert [c.name for c in vevent.subcomponents] == ["VALARM"]


def test_changed_time_keeps_uid_and_bumps_sequence():
    item = make_item()
    before = parse_event(item)

    apply_session_changes(item.session, {"starts_at": datetime(2027, 3, 1, 8, 30, tzinfo=UTC)})
    after = parse_event(item)

    assert str(after["uid"]) == str(before["uid"])
    assert int(after["sequence"]) == int(before["sequence"]) + 1
    assert after.decoded("dtstart") != before.decoded("dtstart")


def test_unknown_end_has_no_dtend():
    assert "dtend" not in parse_event(make_item(ends_at=None))


def test_local_times_follow_daylight_saving():
    assert local_to_utc("2027-01-15T10:00", "Europe/Bratislava").hour == 9
    assert local_to_utc("2027-07-15T10:00", "Europe/Bratislava").hour == 8
    utc = local_to_utc("2027-07-15T10:00", "Europe/Bratislava")
    assert utc_to_local(utc, "Europe/Bratislava") == "2027-07-15T10:00"


def test_skipped_local_time_is_rejected():
    with pytest.raises(LocalTimeError):
        local_to_utc("2027-03-28T02:30", "Europe/Bratislava")

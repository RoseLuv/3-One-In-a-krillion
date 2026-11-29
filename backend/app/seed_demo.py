"""A demo event filled with test data, created fresh on every run.

Rows are built through the same pydantic schemas the admin API uses, so seeded
data always satisfies the app's own validation rules. Run it with:

    python -m app.cli seed-demo
"""

from datetime import date, timedelta
from typing import Any

from pydantic import TypeAdapter
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Event, FloorPlan, Material, Room, Session, Speaker, utcnow
from app.schemas.admin import EventCreate, RoomIn, SessionIn
from app.schemas.layout import LayoutItem, RoomLayout
from app.schemas.materials import MaterialIn, SpeakerIn, speaker_key
from app.services.layout import RoomFrame, check_layout, room_frame, seat_count
from app.services.mock_plan import MockPlan, build_mock_first_floor, build_mock_plan
from app.services.storage import get_storage, new_key
from app.services.scheduling import local_to_utc

TIMEZONE = "Europe/Prague"
VENUE_NAME = "Clarion Congress Hotel Prague"
VENUE_ADDRESS = "Freyova 33, 190 00 Prague 9, Czechia"
# In the future even months from now, so favorites and reminders can be tested.
DAYS_AHEAD = 14

DESCRIPTION = """Two days of talks and hands-on workshops about building software for real
venues: schedules that shift at the last minute, rooms that change shape, and
maps people can actually read. This event exists to fill every field with test
data, so no screen in the app is ever empty.

What to try: browse the schedule without an account, favorite a talk, find a
room on the map, open a room QR code, add the calendar feed to a phone, and
check the on-site reminders."""

KEYNOTE = "Opening keynote: one event, a krillion rooms"
ICAL_WORKSHOP = "Workshop: iCalendar feeds done right"


def _at(day: date, time: str) -> str:
    return f"{day.isoformat()}T{time}"


def _rooms() -> list[RoomIn]:
    specs = [
        ("HALL-A", "Grand Hall A", "Ground floor, left of the main entrance", 350, "#0e7490", "lecture"),
        ("HALL-B", "Hall B", "Ground floor, right of the main entrance", 180, "#a16207", "lecture"),
        ("WS-1", "Workshop Room 1", "First floor, room 114; lift and stairs by the foyer", 40, "#15803d", "workshop"),
        ("WS-2", "Workshop Room 2", "First floor, below the lounge", 40, "#0f766e", "workshop"),
        ("MEET-1", "Meeting Room 1", "First floor, foyer island", 12, "#475569", "meeting"),
        ("MEET-2", "Meeting Room 2", "First floor, foyer island", 12, "#7c3aed", "meeting"),
        ("LOUNGE", "Speakers' Lounge", "First floor, above the foyer", 25, "#6d28d9", "lounge"),
        ("GAMES", "Games Corner", "First floor, foyer island", 35, "#16a34a", "games"),
        ("EXPO", "Expo Area", "Ground floor, end of the corridor past the stairs", 120, "#be123c", "expo"),
        ("FOOD", "Food Court", "Ground floor, beside Hall B", 150, "#ea580c", "food"),
        ("CAFE", "Coffee Bar", "Ground floor, in the corridor by the main entrance", 30, "#b45309", "coffee"),
        ("INFO", "Info Desk", "Ground floor, by the main entrance", None, "#1d4ed8", "info"),
        ("WARDROBE", "Wardrobe", "Ground floor, opposite the info desk", None, "#334155", "wardrobe"),
        ("FIRST-AID", "First Aid Room", "First floor, foyer island", 4, "#dc2626", "first_aid"),
        ("WC-1", "Toilets", "First floor, foyer island", None, "#64748b", "wc"),
    ]
    return [
        RoomIn(
            code=code, name=name, location_text=location, capacity=capacity, color=color, icon=icon
        )
        for code, name, location, capacity, color, icon in specs
    ]


def _sessions(first_day: date, second_day: date) -> list[dict[str, Any]]:
    return [
        {
            "title": KEYNOTE,
            "description": "Why venue software is mostly a data-modelling problem, and what we "
            "learned shipping schedules for events with one room and with five hundred.",
            "speakers": ["Ada Lovelace"],
            "track": "Keynote",
            "room_code": "HALL-A",
            "room_label": "Grand Hall A",
            "starts": _at(first_day, "09:00"),
            "ends": _at(first_day, "09:45"),
        },
        {
            "title": "Postgres in anger: partitions, pools and pagers",
            "description": "War stories from keeping a multi-tenant event platform fast while "
            "every customer publishes at the same time on the same morning.",
            "speakers": ["Grace Hopper", "Edsger Dijkstra"],
            "track": "Database",
            "room_code": "HALL-B",
            "room_label": "Hall B",
            "starts": _at(first_day, "10:00"),
            "ends": _at(first_day, "11:00"),
        },
        {
            "title": "Vector search without the hype",
            "description": "Where embeddings genuinely help an event app (finding the right "
            "room from a scribbled label) and where a plain LIKE query still wins.",
            "speakers": ["Ada Lovelace"],
            "track": "Database",
            "room_code": "HALL-A",
            "room_label": "Grand Hall A",
            "starts": _at(first_day, "11:15"),
            "ends": _at(first_day, "12:15"),
        },
        {
            "title": "Workshop: async SQLAlchemy from zero",
            "description": "Bring a laptop. We build a small async service together: sessions, "
            "engine setup, lazy-loading traps and the N+1 queries that follow.",
            "speakers": ["Radia Perlman"],
            "track": "Workshop",
            "room_code": "WS-1",
            "room_label": "Workshop Room 1",
            "starts": _at(first_day, "13:30"),
            "ends": _at(first_day, "15:00"),
        },
        {
            "title": "Lights, camera, latency: streaming the keynote",
            "description": "How to push a single stage to fifty overflow rooms with under two "
            "seconds of delay, and what fails first when the venue Wi-Fi melts.",
            "speakers": ["Linus Torvalds"],
            "track": "Infrastructure",
            "room_code": "HALL-B",
            "room_label": "Hall B",
            "starts": _at(first_day, "15:15"),
            "ends": _at(first_day, "16:00"),
        },
        {
            "title": "React 19 in production: what actually changed",
            "description": "A calm tour of what React 19 means for a codebase that is mostly "
            "forms and lists: actions, transitions and the new ref handling.",
            "speakers": ["Linus Torvalds"],
            "track": "Frontend",
            "room_code": "HALL-B",
            "room_label": "Hall B",
            "starts": _at(second_day, "09:30"),
            "ends": _at(second_day, "10:30"),
        },
        {
            "title": "Three.js floor maps people can actually read",
            "description": "Turning an uploaded floor plan into a 2D and 3D map without lying "
            "about the geometry, and the label-placement tricks that made it legible.",
            "speakers": ["Ada Lovelace", "Linus Torvalds"],
            "track": "Frontend",
            "room_code": "HALL-A",
            "room_label": "Grand Hall A",
            "starts": _at(second_day, "11:00"),
            "ends": _at(second_day, "12:00"),
        },
        {
            "title": ICAL_WORKSHOP,
            "description": "Calendar feeds look easy until an event moves. We cover SEQUENCE, "
            "LAST-MODIFIED and time zones, and debug three broken feeds live.",
            "speakers": ["Radia Perlman"],
            "track": "Workshop",
            "room_code": "WS-1",
            "room_label": "Workshop Room 1",
            "starts": _at(second_day, "13:00"),
            "ends": _at(second_day, "14:30"),
        },
        {
            "title": "Lightning demos from the hallway track",
            "description": "Five-minute demos from attendees, sign-up sheet at the info desk. "
            "The room is intentionally unbooked: this slot is decided on-site.",
            "speakers": [],
            "track": "Misc",
            "room_code": None,
            "room_label": "To be announced",
            "starts": _at(second_day, "15:15"),
            "ends": _at(second_day, "16:00"),
        },
        {
            "title": "Closing panel: ask us anything",
            "description": "All speakers back on stage. Questions collected through the event "
            "app and from the floor; the awkward ones go first.",
            "speakers": [
                "Ada Lovelace",
                "Grace Hopper",
                "Edsger Dijkstra",
                "Radia Perlman",
                "Linus Torvalds",
            ],
            "track": "Keynote",
            "room_code": "HALL-A",
            "room_label": "Grand Hall A",
            "starts": _at(second_day, "16:00"),
            "ends": _at(second_day, "17:00"),
        },        # Parallel sessions: these run at the same time as a session in another room.
        # Day 1 10:00 has three at once; later slots vary (two, or a single talk).
        {
            "title": "Schedules that survive the day",
            "description": "What happens to a carefully planned agenda after the first speaker runs late, and how to show changes without confusing anyone.",
            "speakers": ["Radia Perlman"],
            "track": "Product",
            "room_code": "HALL-A",
            "room_label": "Grand Hall A",
            "starts": _at(first_day, "10:00"),
            "ends": _at(first_day, "11:00"),
        },
        {
            "title": "Hands-on: QR codes that people actually scan",
            "description": "Size, contrast, placement and the short link underneath. We print, stick and test codes around the venue.",
            "speakers": ["Linus Torvalds"],
            "track": "Workshop",
            "room_code": "WS-2",
            "room_label": "Workshop Room 2",
            "starts": _at(first_day, "10:00"),
            "ends": _at(first_day, "11:00"),
        },
        {
            "title": "Accessible venue maps",
            "description": "Colour, contrast, icons and text alternatives: making a 3D map useful for everyone, including screen-reader users.",
            "speakers": ["Grace Hopper"],
            "track": "Frontend",
            "room_code": "HALL-B",
            "room_label": "Hall B",
            "starts": _at(first_day, "11:15"),
            "ends": _at(first_day, "12:15"),
        },
        {
            "title": "AI that proposes, humans that approve",
            "description": "Using language models to read messy PDFs and lay out rooms, without letting them invent a single session.",
            "speakers": ["Ada Lovelace"],
            "track": "AI",
            "room_code": "HALL-A",
            "room_label": "Grand Hall A",
            "starts": _at(first_day, "13:30"),
            "ends": _at(first_day, "14:30"),
        },
        {
            "title": "Morning keynote: life after the PDF agenda",
            "description": "Why printed programmes still exist, and what it takes for organisers to finally let them go.",
            "speakers": ["Grace Hopper"],
            "track": "Keynote",
            "room_code": "HALL-A",
            "room_label": "Grand Hall A",
            "starts": _at(second_day, "09:30"),
            "ends": _at(second_day, "10:30"),
        },
        {
            "title": "Shortest paths through a conference venue",
            "description": "Graph search meets floor plans: finding the quickest way from the keynote to the coffee before the queue forms.",
            "speakers": ["Edsger Dijkstra"],
            "track": "Database",
            "room_code": "HALL-B",
            "room_label": "Hall B",
            "starts": _at(second_day, "11:00"),
            "ends": _at(second_day, "12:00"),
        },
    ]


def _materials() -> list[dict[str, Any]]:
    return [
        {"kind": "link", "title": "Conference website", "url": "https://example.com/devdays", "session_title": None},
        {"kind": "document", "title": "Venue guide (PDF)", "url": "https://example.com/venue-guide", "session_title": None},
        {"kind": "photos", "title": "Day 1 photo album", "url": "https://example.com/photos/day-1", "session_title": None},
        {"kind": "presentation", "title": "Keynote slides", "url": "https://example.com/slides/keynote.pdf", "session_title": KEYNOTE},
        {"kind": "recording", "title": "Keynote recording", "url": "https://example.com/recordings/keynote", "session_title": KEYNOTE},
        {"kind": "presentation", "title": "Workshop notes", "url": "https://example.com/slides/ical-workshop.pdf", "session_title": ICAL_WORKSHOP},
    ]


# A hand-made interior for exactly one room, Grand Hall A. Coordinates are metres
# in the room's frame (see app/schemas/layout.py): the frame's width is the room's
# real width, and seating blocks expand into seats the same way the admin API
# saves them, so the seat count matches the capacity shown in the organiser area.
HALL_A_LAYOUT = RoomLayout(
    width_m=34.0,
    source="manual",
    items=[
        LayoutItem(id="stage", kind="stage", x=17.0, y=4.0, w=14.0, d=6.0, label="Stage"),
        LayoutItem(id="screen", kind="screen", x=17.0, y=0.6, w=12.0, d=0.5, label="Screen"),
        LayoutItem(
            id="seating", kind="seating", style="theater", aisle_every=6,
            x=17.0, y=17.5, w=26.0, d=13.0, label="Theatre seating",
        ),
        LayoutItem(id="lectern", kind="lectern", x=17.0, y=8.0, w=1.0, d=0.8, label="Lectern"),
        LayoutItem(id="bar", kind="bar", x=31.5, y=16.0, w=2.5, d=4.0, label="Bar"),
        LayoutItem(id="sofa", kind="sofa", x=31.5, y=23.5, w=2.5, d=4.0, label="Lounge sofa"),
        LayoutItem(id="plant-1", kind="plant", x=3.0, y=4.0, w=1.2, d=1.2, label="Plant"),
        LayoutItem(id="plant-2", kind="plant", x=3.0, y=24.5, w=1.2, d=1.2, label="Plant"),
    ],
)


def _hall_a_frame(mock: MockPlan, width_m: float) -> RoomFrame:
    """Grand Hall A's shape in metres, from the mock plan's built outline."""
    return room_frame(mock.outlines["HALL-A"], mock.width, mock.height, width_m)


def _hall_a_layout(mock: MockPlan) -> RoomLayout:
    """Validate the seeded interior against the room's real frame, like the admin API."""
    frame = _hall_a_frame(mock, HALL_A_LAYOUT.width_m)
    layout, problems = check_layout(HALL_A_LAYOUT, frame)
    if problems:
        raise RuntimeError(f"The seeded Grand Hall A interior does not fit the room: {problems}")
    seats = seat_count(layout, frame)
    if seats < 300:
        raise RuntimeError(f"The seeded Grand Hall A interior seats only {seats}.")
    return layout


def _speakers() -> list[SpeakerIn]:
    return [
        SpeakerIn(
            name="Ada Lovelace",
            headline="Chief architect, Analytical Engines Ltd.",
            bio="Ada designs scheduling systems for venues of every size and maintains the "
            "open-source floor-plan toolkit behind this event's map.",
            photo_url="https://picsum.photos/seed/ada/200",
            link_url="https://example.com/speakers/ada",
        ),
        SpeakerIn(
            name="Grace Hopper",
            headline="Database reliability lead, COBOL Corp.",
            bio="Grace keeps a multi-tenant Postgres fleet fast and has strong opinions about "
            "connection pools. She has never lost a publication morning.",
            photo_url="https://picsum.photos/seed/grace/200",
            link_url="https://example.com/speakers/grace",
        ),
        SpeakerIn(
            name="Edsger Dijkstra",
            headline="Professor emeritus of shortest paths",
            bio="Edsger studies the routes people actually take through buildings, which are "
            "rarely the shortest ones.",
            photo_url="https://picsum.photos/seed/edsger/200",
            link_url="https://example.com/speakers/edsger",
        ),
        SpeakerIn(
            name="Radia Perlman",
            headline="Network engineer; workshop teacher",
            bio="Radia invents protocols that survive bad networks and teaches hands-on "
            "workshops that survive bad projectors.",
            photo_url="https://picsum.photos/seed/radia/200",
            link_url="https://example.com/speakers/radia",
        ),
        SpeakerIn(
            name="Linus Torvalds",
            headline="Frontend engineer and map maker",
            bio="Linus builds the 2D and 3D venue maps for this event and will tell you "
            "exactly which parts of Three.js he does not use.",
            photo_url="https://picsum.photos/seed/linus/200",
            link_url="https://example.com/speakers/linus",
        ),
    ]


async def seed_demo(db: AsyncSession, owner_id: int, *, publish: bool = True) -> dict[str, Any]:
    from app.routers.admin.events import _unique_slug  # keeps the other CLI commands light

    # Validate the interior first: a seed run must not start writing when its
    # own test data is broken.
    mock = build_mock_plan()
    layout = _hall_a_layout(mock)

    first_day = date.today() + timedelta(days=DAYS_AHEAD)
    second_day = first_day + timedelta(days=1)
    event_in = EventCreate(
        name="Krillion Tech Days (demo)",
        timezone=TIMEZONE,
        description=DESCRIPTION,
        starts_on=first_day,
        ends_on=second_day,
        venue_name=VENUE_NAME,
        venue_address=VENUE_ADDRESS,
    )
    event = Event(
        owner_id=owner_id,
        slug=await _unique_slug(db, event_in.name),
        is_published=publish,
        details_pdf_key=None,
        **event_in.model_dump(),
    )
    db.add(event)
    await db.flush()

    rooms = [
        Room(event_id=event.id, floor_plan_id=None, outline=None, **room_in.model_dump())
        for room_in in _rooms()
    ]
    db.add_all(rooms)
    await db.flush()
    room_by_code = {room.code: room for room in rooms}

    # Mockup floors: PNG + map drawing + tagged outlines + built geometry, all
    # derived from the same rectangles, so the maps work without an AI provider.
    # The plans are a bonus; if anything fails, the seeded event must still survive.
    plan = None
    try:
        storage = get_storage()
        floors: list[tuple[int, str, MockPlan]] = [
            (0, "Ground floor (mockup)", mock),
            (1, "First floor (mockup)", build_mock_first_floor()),
        ]
        plans: list[FloorPlan] = []
        for level, label, floor_mock in floors:
            source_key = new_key(event.id, "plans/source", "png")
            image_key = new_key(event.id, "plans/rendered", "png")
            await storage.save(source_key, floor_mock.png, "image/png")
            await storage.save(image_key, floor_mock.png, "image/png")
            plans.append(
                FloorPlan(
                    event_id=event.id,
                    level=level,
                    label=label,
                    source_key=source_key,
                    image_key=image_key,
                    image_w=floor_mock.width,
                    image_h=floor_mock.height,
                    status="ready",
                    geometry=floor_mock.geometry,
                    meters_per_px=floor_mock.meters_per_px,
                    drawing=floor_mock.drawing,
                )
            )
        db.add_all(plans)
        await db.flush()
        plan = plans[0]
        # Tag each floor's rooms onto its plan, like the admin tagging step does.
        for (_level, _label, floor_mock), floor_plan in zip(floors, plans, strict=True):
            for code, outline in floor_mock.outlines.items():
                room = room_by_code[code]
                room.floor_plan_id = floor_plan.id
                room.outline = outline
        # Interior for exactly one room, Grand Hall A; mirrors PUT /rooms/{id}/layout
        # (same schemas, same checks), so the 3D interior view works out of the box.
        hall_a = room_by_code["HALL-A"]
        hall_a.layout = layout.model_dump(mode="json")
        hall_a.capacity = seat_count(
            layout, _hall_a_frame(mock, layout.width_m)
        )
    except Exception as exc:  # the plan is a bonus; the seeded event must still survive
        if plan is not None:
            await db.rollback_nested()
        print(f"Skipping the mock floor plan: {exc}")
        plan = None

    sessions = []
    for spec in _sessions(first_day, second_day):
        session_in = SessionIn(
            title=spec["title"],
            description=spec["description"],
            speakers=spec["speakers"],
            track=spec["track"],
            room_id=None,
            room_label_raw=spec["room_label"],
            starts_at_local=spec["starts"],
            ends_at_local=spec["ends"],
        )
        room = room_by_code.get(spec["room_code"]) if spec["room_code"] else None
        sessions.append(
            Session(
                event_id=event.id,
                room_id=room.id if room else None,
                room_label_raw=session_in.room_label_raw,
                title=session_in.title,
                description=session_in.description,
                speakers=session_in.speakers,
                track=session_in.track,
                starts_at=local_to_utc(session_in.starts_at_local, event.timezone),
                ends_at=local_to_utc(session_in.ends_at_local, event.timezone)
                if session_in.ends_at_local
                else None,
                link_confirmed=room is not None,
                link_confidence=None,
                sequence=0,
                updated_at=utcnow(),
            )
        )
    db.add_all(sessions)
    await db.flush()
    session_by_title = {s.title: s for s in sessions}

    materials = []
    for spec in _materials():
        material_in = MaterialIn(kind=spec["kind"], title=spec["title"], url=spec["url"])
        linked = session_by_title.get(spec["session_title"]) if spec["session_title"] else None
        materials.append(
            Material(
                event_id=event.id,
                session_id=linked.id if linked else None,
                kind=material_in.kind,
                title=material_in.title,
                url=material_in.url,
            )
        )
    db.add_all(materials)

    speakers = [
        Speaker(event_id=event.id, name_key=speaker_key(speaker_in.name), **speaker_in.model_dump())
        for speaker_in in _speakers()
    ]
    db.add_all(speakers)

    return {
        "event": event,
        "rooms": len(rooms),
        "sessions": len(sessions),
        "materials": len(materials),
        "speakers": len(speakers),
        "floor_plan": ", ".join(p.label for p in plans) if plans else None,
        "interior": "Grand Hall A" if plan else None,
        "seats": seat_count(layout, room_frame(mock.outlines["HALL-A"], mock.width, mock.height, layout.width_m))
        if plan
        else 0,
    }

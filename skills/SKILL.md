---
name: event-venue-app
description: Build or extend the event venue web app: React+Vite+Tailwind frontend with 2D/3D floor-plan map and schedules, Python+Postgres backend, AI PDF/floor-plan processing, favorites, notifications and calendar feeds.
---

# Event Venue App

A web app for a single event or many events. Event managers log in, upload a PDF with event details (sent to an AI for extraction), upload a floor plan, mark and ID the rooms/stages on it, and the AI turns the plan into a 2D/3D model with the schedule attached to each room. Participants browse without an account: they see the map, the full schedule and each room's schedule, favorite sessions or rooms, get on-site notifications when something starts, and can add favorites to their own calendar.

Use this skill for any part of that app: scaffolding, a single feature, the data model, the AI pipeline, or a fix.

## Ground rules (read before writing code)

These come straight from the product owner. Each has a reason; keep the reason in mind when a case isn't covered.

1. **Never fake a floor plan.** No placeholder, sample, procedurally generated or "temporary" venue geometry, not even for development or demo seeding. The map shows real geometry produced from a real uploaded plan, or it doesn't show at all. Reason: a made-up map sends real people to the wrong place.
2. **No floor plan → room list mode.** If the event has no plan (or the model build hasn't succeeded yet), participants see each room as a card with its name, ID, written location (e.g. "2nd floor, east wing") and its schedule. The map tab is hidden, not empty-stated with fake shapes.
3. **The AI layer is a skeleton with a real contract, not a mock.** Build the request/response envelope, prompts, output schemas, validation and job tracking. Leave the provider adapter as a clearly marked integration point. When no provider is configured, jobs fail with `ai_not_configured` — they never return invented data.
4. **Room IDs set by the manager are the join key.** The AI may refine a room's shape and assign sessions to rooms, but it may never create, rename or drop a room ID. The validator enforces this.
5. **Participants are anonymous; managers authenticate.** Every public read works with no login. Anything that creates or changes event data requires a logged-in manager who owns that event.
6. **Times are stored as `timestamptz`, displayed in the event's IANA time zone**, not the viewer's browser zone (people check the schedule from home before travelling).

## Stack

| Layer | Choice |
|---|---|
| Frontend | React + TypeScript, Vite, Tailwind CSS v4 (`@tailwindcss/vite` plugin, `@import "tailwindcss";`), React Router, TanStack Query |
| 2D map | SVG over the plan image (pan/zoom with a small hook or `react-zoom-pan-pinch`) |
| 3D map | `three` + `@react-three/fiber` + `@react-three/drei` (OrbitControls, Html labels) |
| Backend | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (async) + `asyncpg`, Alembic |
| DB | PostgreSQL 16+ (JSONB for geometry, `timestamptz` for times) |
| Auth | Email + password for managers, `argon2` hashing (`pwdlib`), short-lived JWT access token + refresh token (httpOnly cookie) |
| Files | `storage.py` abstraction; local disk in dev, S3-compatible in prod |
| PDF handling | `pymupdf` to render floor-plan PDF pages to PNG and to pull text as a fallback |
| Background jobs | Start with FastAPI `BackgroundTasks` + an `ai_jobs` table; swap to a queue (arq/Celery) without changing the job contract |
| Calendar | `icalendar` library |

If a tool's setup command fails (Tailwind and Vite move quickly), check the current docs rather than pinning an old major version.

## Repository layout

```
event-app/
├── frontend/
│   ├── src/
│   │   ├── api/            # typed fetch client, query hooks
│   │   ├── features/
│   │   │   ├── map/        # Map2D.tsx, Map3D.tsx, MapToggle.tsx, geometry.ts
│   │   │   ├── schedule/   # EventSchedule.tsx, RoomSchedule.tsx, SessionCard.tsx
│   │   │   ├── rooms/      # RoomList.tsx (no-floor-plan mode), RoomPanel.tsx
│   │   │   ├── favorites/  # useParticipant.ts, useFavorites.ts, FavoriteButton.tsx
│   │   │   ├── notify/     # useUpcomingNotifier.ts, Toasts.tsx
│   │   │   └── admin/      # login, event wizard, PdfUpload, FloorPlanTagger, ReviewSchedule
│   │   ├── routes/
│   │   └── lib/time.ts     # formatting in event tz (Intl.DateTimeFormat with timeZone)
│   └── vite.config.ts
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── db.py
│   │   ├── models/         # SQLAlchemy models
│   │   ├── schemas/        # Pydantic API models
│   │   ├── routers/        # public.py, participants.py, calendar.py, admin/*.py, auth.py
│   │   ├── services/       # scheduling, linking, ics, storage
│   │   └── ai/
│   │       ├── envelope.py   # AIRequest / AIResponse
│   │       ├── provider.py   # AIProvider protocol + registry
│   │       ├── adapters/     # one file per provider; empty until one is chosen
│   │       ├── prompts/      # versioned prompt templates (extract_event_v1.md, build_venue_v1.md)
│   │       ├── outputs.py    # Pydantic output schemas per task
│   │       ├── validate.py   # task-specific checks beyond the schema
│   │       └── jobs.py       # create/run/record jobs
│   ├── alembic/
│   └── pyproject.toml
└── docker-compose.yml       # postgres + backend + frontend dev
```

## Data model

```
managers(id, email UNIQUE, password_hash, created_at)

events(id, owner_id→managers, slug UNIQUE, name, description,
       timezone TEXT /* IANA */, starts_on DATE, ends_on DATE,
       venue_name, venue_address, is_published BOOL DEFAULT false,
       details_pdf_key, created_at, updated_at)

floor_plans(id, event_id→events, level INT DEFAULT 0, label,  -- one per floor
            source_key, image_key /* rendered PNG */, image_w, image_h,
            status TEXT CHECK IN ('uploaded','tagging','building','ready','failed'),
            geometry JSONB NULL /* validated build output, see below */,
            meters_per_px NUMERIC NULL, created_at)

rooms(id, event_id→events, code TEXT /* manager-set ID, e.g. "HALL-A" */,
      name, location_text, floor_plan_id→floor_plans NULL,
      outline JSONB NULL /* manager-drawn polygon, normalized 0..1 */,
      capacity INT NULL,
      UNIQUE(event_id, code))

sessions(id, event_id→events, room_id→rooms NULL,
         room_label_raw TEXT /* as written in the PDF */,
         title, description, speakers JSONB, track,
         starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ,
         link_confidence NUMERIC NULL, link_confirmed BOOL DEFAULT false)

ai_jobs(id, event_id, task TEXT, prompt_version, status TEXT
        CHECK IN ('queued','running','succeeded','failed'),
        request JSONB /* envelope minus file bytes */, output JSONB NULL,
        error_code TEXT NULL, error_detail TEXT NULL,
        provider TEXT NULL, model TEXT NULL, usage JSONB NULL,
        created_by→managers, created_at, finished_at)

participants(id UUID, token_hash TEXT UNIQUE, notify_minutes_before INT DEFAULT 10,
             created_at, last_seen_at)

favorites(id, participant_id→participants, event_id,
          session_id→sessions NULL, room_id→rooms NULL, created_at,
          CHECK ((session_id IS NULL) <> (room_id IS NULL)),
          UNIQUE(participant_id, session_id), UNIQUE(participant_id, room_id))
```

Normalized coordinates (0..1 of the plan image width/height) keep geometry independent of the resolution the plan was rendered at.

## Manager flow

A wizard at `/admin/events/:id` with these steps; each step can be revisited.

1. **Event details PDF.** Upload → validate (`%PDF` magic bytes, size limit, e.g. 25 MB) → store → create `ai_jobs` row with task `extract_event_details`. The UI polls the job. On success, show the extracted name, dates, time zone, venue and sessions as an editable draft. Nothing goes into `events`/`sessions` until the manager clicks Save, because extraction is a suggestion.
2. **Floor plan (optional).** Upload PDF/PNG/JPG per floor. PDFs are rendered to PNG with `pymupdf` (≈200 DPI, choose page if multi-page). If the manager skips this step, the event runs in room list mode and they add rooms by hand (code, name, location text).
3. **Tag rooms.** `FloorPlanTagger` shows the plan image with an SVG overlay. Manager draws a rectangle (drag) or polygon (click vertices, double-click/Enter to close), then enters the room **code** (required, unique per event), name and optional location text. Store the outline normalized. Allow edit, move vertex, delete. Show a list of tagged rooms beside the plan.
4. **Build model.** Button enabled once at least one room is tagged. Creates task `build_venue_model` (inputs below). On success: write validated geometry to `floor_plans.geometry`, set status `ready`, apply session→room assignments with their confidence. On failure: status `failed`, show error, allow retry. Manager-drawn outlines remain the fallback shape if the AI output is rejected for a room.
5. **Review schedule links.** Table of sessions with the room each is linked to. Highlight unlinked sessions and those under a confidence threshold (e.g. < 0.8) for manual choice; manager confirms.
6. **Publish.** Sets `is_published`. Unpublished events are invisible to participants.

## AI request skeleton

Every AI call goes through one envelope so prompts, providers and storage can change independently.

```python
# app/ai/envelope.py
from typing import Any, Literal
from pydantic import BaseModel

Task = Literal["extract_event_details", "build_venue_model"]

class Attachment(BaseModel):
    kind: Literal["pdf", "image"]
    media_type: str          # application/pdf, image/png
    storage_key: str         # resolved to bytes by the adapter, never stored inline in ai_jobs

class AIRequest(BaseModel):
    task: Task
    prompt_version: str      # e.g. "build_venue_v1"
    instructions: str        # rendered from app/ai/prompts/<prompt_version>.md
    inputs: dict[str, Any]   # structured, task-specific (see below)
    attachments: list[Attachment] = []
    output_schema: dict[str, Any]   # JSON Schema from the task's Pydantic output model
    metadata: dict[str, Any] # job_id, event_id — for tracing only

class AIResponse(BaseModel):
    status: Literal["ok", "error"]
    output: dict[str, Any] | None = None
    error_code: str | None = None    # ai_not_configured, provider_error, invalid_output, timeout
    error_detail: str | None = None
    provider: str | None = None
    model: str | None = None
    usage: dict[str, Any] | None = None
```

```python
# app/ai/provider.py
from typing import Protocol
from .envelope import AIRequest, AIResponse

class AIProvider(Protocol):
    name: str
    async def run(self, req: AIRequest) -> AIResponse: ...

class NotConfiguredProvider:
    name = "none"
    async def run(self, req: AIRequest) -> AIResponse:
        return AIResponse(status="error", error_code="ai_not_configured",
                          error_detail="Set AI_PROVIDER and its credentials in config.")

def get_provider(settings) -> AIProvider:
    # Register real adapters here, e.g. {"anthropic": AnthropicAdapter, ...}
    registry: dict[str, type] = {}
    cls = registry.get(settings.ai_provider)
    return cls(settings) if cls else NotConfiguredProvider()
```

An adapter's job: load attachment bytes from storage, send `instructions` + `inputs` (as JSON) + attachments to the model, ask for JSON matching `output_schema` (use the provider's structured-output/tool feature if it has one), and return the parsed object. It must not post-process or fill gaps.

`jobs.py` runs: build request → `provider.run` → parse `output` with the task's Pydantic model → `validate.py` checks → persist. Any failure marks the job `failed` with an error code; the raw output is kept in `ai_jobs.output` for debugging.

### Task: `extract_event_details`

Inputs: `{ "event_timezone_hint": str | null }`; attachment: the details PDF.

Output model:
```
{ event: { name, description?, timezone?, starts_on?, ends_on?, venue_name?, venue_address? },
  rooms_mentioned: [ { label, location_text? } ],
  sessions: [ { title, description?, speakers: [str], track?, room_label?,
                starts_at_local: "YYYY-MM-DDTHH:MM", ends_at_local?: "..." } ],
  warnings: [str] }
```
Local times + event time zone are converted to UTC on save. If an end time is missing, leave it null and flag it in the review rather than guessing a duration.

### Task: `build_venue_model`

Inputs:
```
{ floor_plan: { level, image_w, image_h },
  rooms: [ { code, name, outline: [[x,y],...] } ],          // manager-tagged, normalized
  sessions: [ { id, title, room_label_raw } ] }
```
Attachment: the rendered plan PNG.

Output model:
```
{ coordinate_space: "normalized_image",
  meters_per_unit: number | null,           // only if a scale bar/dimension is legible
  rooms: [ { code, polygon: [[x,y],...], label_anchor: [x,y],
             ceiling_height_m: number | null } ],
  walls: [ { points: [[x,y],...], thickness: number } ],
  doors: [ { position: [x,y], width: number, room_codes: [str] } ],
  session_assignments: [ { session_id, room_code: str | null, confidence: 0..1 } ],
  warnings: [str] }
```

`validate.py` rejects or trims output when: a room code isn't in the input set; an input room is missing (fall back to the manager outline and add a warning); a polygon has < 3 points, self-intersects, or leaves 0..1; a refined polygon's centroid falls outside the manager's outline (it's probably a different room); `session_assignments` references unknown sessions or codes. Walls and doors are optional decoration; drop invalid ones rather than failing the whole build.

## Participant experience

Routes: `/` (published events), `/e/:slug` (tabs: Map · Schedule · Rooms · My favorites), `/e/:slug/rooms/:code`.

- **Map tab** appears only if at least one floor plan is `ready`. Toggle 2D / 3D; floor selector when there are several levels. Selecting a room opens `RoomPanel`: name, code, location text, "now" and "next" sessions, full room schedule, favorite-room button. Rooms with a session happening now get a highlight.
- **2D:** plan image as background, room polygons as SVG paths (scaled by image size), labels at `label_anchor`.
- **3D:** extrude each room polygon into a floor slab plus low translucent walls; extrude `walls` to a fixed height; Html labels; OrbitControls with limited polar angle so users can't flip under the floor. Optionally lay the plan image as a texture on the ground plane. Use `ceiling_height_m` only when present, otherwise a constant visual height (that's styling, not invented data).

```tsx
// features/map/Room3D.tsx — polygon normalized 0..1 → world units
const shape = useMemo(() => {
  const s = new THREE.Shape();
  polygon.forEach(([x, y], i) => (i ? s.lineTo(x * W, -y * H) : s.moveTo(x * W, -y * H)));
  s.closePath();
  return s;
}, [polygon]);
return (
  <mesh rotation-x={-Math.PI / 2} onClick={() => onSelect(code)}>
    <extrudeGeometry args={[shape, { depth: height, bevelEnabled: false }]} />
    <meshStandardMaterial color={active ? "#f59e0b" : "#94a3b8"} transparent opacity={0.6} />
  </mesh>
);
```

- **Schedule tab:** whole event grouped by day, filterable by room and track, with a "Now" marker. Also a per-room timeline view (rooms as columns) on wide screens.
- **Rooms tab / no-plan mode:** `RoomList` cards with code, name, location text and that room's schedule. This is the primary view when there is no ready plan.

## Favorites, notifications and calendar

Participants have no account, but favorites live on the server so a calendar feed can serve them.

1. On first favorite, the frontend calls `POST /api/participants` → `{ participant_id, token }`. Store the token in `localStorage`; send it as `X-Participant-Token`. Store only a hash server-side. Offer "copy my favorites link" (`/e/:slug/favorites?t=…`) so users can move to another device.
2. Favorite a **session** or a **room**. A room favorite means "all sessions in this room", resolved at query time so schedule changes flow through.
3. **On-site notifications:** `useUpcomingNotifier` polls `GET /api/participants/me/upcoming?within=30` every 60 s (or subscribe via SSE) while the site is open. When a favorited session is `notify_minutes_before` away, show an in-app toast and, if permission was granted, a browser `Notification`. Ask for permission when the user first favorites something, not on page load. Remember fired notifications in `localStorage` so reloads don't repeat them. (Web Push via a service worker + VAPID is the upgrade path for when the tab is closed; build it behind a flag.)
4. **Calendar outside the web:**
   - Per session: "Add to calendar" → `GET /api/sessions/{id}.ics` download, plus a Google Calendar template link.
   - Personal feed: `GET /api/calendar/{token}.ics` (`text/calendar`) containing every favorited session (including room favorites) with a `VALARM` at `notify_minutes_before`. Show it as a `webcal://` subscribe button. Subscribing beats one-off downloads because the calendar app re-fetches it when times or rooms change.
   - Each `VEVENT` gets a stable `UID` (`session-{id}@{domain}`), `DTSTART/DTEND` in UTC, `LOCATION` = "Room name (CODE), location text, venue", `DESCRIPTION` with a link back to the room page, and `SEQUENCE`/`LAST-MODIFIED` bumped on edits.

## API surface

Public (no auth):
`GET /api/events` · `GET /api/events/{slug}` · `GET /api/events/{slug}/rooms` · `GET /api/events/{slug}/rooms/{code}` (with sessions) · `GET /api/events/{slug}/sessions?room=&day=&track=` · `GET /api/events/{slug}/floor-plans` (only `ready` ones, with geometry and image URL) · `GET /api/sessions/{id}.ics`

Participant (token header):
`POST /api/participants` · `GET|PATCH /api/participants/me` · `GET|POST|DELETE /api/participants/me/favorites` · `GET /api/participants/me/upcoming` · `GET /api/calendar/{token}.ics` (token in path because calendar apps can't send headers)

Auth: `POST /api/auth/login` · `POST /api/auth/refresh` · `POST /api/auth/logout`

Manager (JWT + ownership check on every event-scoped route):
`POST|PATCH|DELETE /api/admin/events[/{id}]` · `POST /api/admin/events/{id}/details-pdf` · `POST /api/admin/events/{id}/floor-plans` · `PUT /api/admin/floor-plans/{id}/rooms` (bulk save tags) · `POST /api/admin/floor-plans/{id}/build` · `GET /api/admin/ai-jobs/{id}` · `POST /api/admin/events/{id}/apply-extraction` · `PATCH /api/admin/sessions/{id}` · `POST /api/admin/events/{id}/publish`

Public routes return only published events; a 404 (not 403) for unpublished ones avoids leaking their existence.

## Build order

When scaffolding from scratch, work in this order so each step is testable:

1. docker-compose Postgres, FastAPI app, Alembic migration for all tables.
2. Manager auth + event CRUD; Vite/Tailwind frontend with admin login and event list.
3. Manual rooms + sessions CRUD and the participant schedule + room list views (this is the complete no-floor-plan product).
4. Participant token, favorites, upcoming notifier, `.ics` downloads and the feed.
5. AI skeleton (envelope, provider registry, jobs, outputs, validators) + PDF upload/extraction review UI. With no provider configured, confirm jobs fail cleanly with `ai_not_configured`.
6. Floor plan upload/render, `FloorPlanTagger`, build job, schedule link review.
7. 2D map, then 3D map, wired to `RoomPanel`.

## Checks before calling a piece done

- No file anywhere contains sample/fake venue geometry or seeded floor plans. Seed data, if any, is rooms + sessions only.
- An event without a ready plan shows Rooms/Schedule and no Map tab.
- Every `/api/admin/*` route returns 401 without a token and 404/403 for another manager's event.
- Validator unit tests: unknown room code rejected, missing room falls back to manager outline, out-of-range polygon rejected.
- ICS feed opens in a calendar app (or validates with `icalendar` round-trip) and updates when a session time changes.
- Times render in the event's time zone regardless of the browser's zone.

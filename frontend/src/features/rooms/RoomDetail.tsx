import { Link } from "react-router-dom";
import { RoomKindChip } from "../../components/roomIcons";
import type { Room, Session } from "../../api/types";
import { ArrowLeftIcon, CalendarIcon, PinIcon } from "../../components/icons";
import { Orbit } from "../../components/Decor";
import { Badge, EmptyState } from "../../components/ui";
import {
  dayKey,
  formatShortDay,
  formatTimeRange,
  groupByDay,
  isLive,
  isPast,
  zoneAbbreviation,
} from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { sessionIcsUrl } from "../schedule/calendarLinks";
import { useEventData } from "../schedule/eventData";
import { CalendarLinks, ExpandableTitle } from "../schedule/SessionCard";

const byline = (session: Session) =>
  [session.speakers.join(", "), session.track && `${session.track} track`]
    .filter(Boolean)
    .join(" · ");

function LiveCard({ session, now }: { session: Session; now: Date }) {
  const { event } = useEventData();
  // Only sessions with a known end are ever "live", so progress is never guessed.
  const start = Date.parse(session.starts_at);
  const end = Date.parse(session.ends_at!);
  const percent = Math.round(((now.getTime() - start) / (end - start)) * 100);
  const left = Math.ceil((end - now.getTime()) / 60_000);

  return (
    <article className="card space-y-2 border-[1.5px] border-magenta">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="live">Live now</Badge>
        <p className="text-xs text-muted">
          {formatTimeRange(session.starts_at, session.ends_at, event.timezone)} · {left} min left
        </p>
      </div>
      <h2 className="text-[17px] leading-snug font-bold">{session.title}</h2>
      {byline(session) && <p className="text-[12.5px] text-muted">{byline(session)}</p>}
      <div
        role="progressbar"
        aria-label="Session progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-magenta-tint"
      >
        <div className="h-full bg-magenta" style={{ width: `${percent}%` }} />
      </div>
      <div className="flex items-center gap-2">
        <a href={sessionIcsUrl(session.id)} download className="btn-secondary flex-1">
          <CalendarIcon className="size-4" />
          Add to calendar
        </a>
        <FavoriteButton target={{ session_id: session.id }} name={session.title} variant="tile" />
      </div>
    </article>
  );
}

function Timeline({ room, sessions, now }: { room: Room; sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  const nextStart = sessions.find((s) => new Date(s.starts_at) > now)?.starts_at;

  return (
    <ol>
      {sessions.map((session, index) => {
        const live = isLive(session, now);
        const next = session.starts_at === nextStart;
        const past = !live && isPast(session, now);
        const upcoming = new Date(session.starts_at) > now;
        const state = live ? "Now" : next ? "Next" : past ? "Ended" : upcoming ? "Later" : null;
        return (
          <li key={session.id} className="flex gap-3">
            <div aria-hidden className="flex w-3 shrink-0 flex-col items-center pt-1">
              <span
                className={`size-3 shrink-0 rounded-full border-2 ${
                  live
                    ? "border-magenta bg-magenta"
                    : next
                      ? "border-violet bg-violet"
                      : "border-[#cdb8cf] bg-white"
                }`}
              />
              {index < sessions.length - 1 && <span className="w-px flex-1 bg-line" />}
            </div>
            <div className={`min-w-0 flex-1 space-y-0.5 pb-4 ${past ? "opacity-60" : ""}`}>
              <p
                className={`text-xs ${
                  live
                    ? "font-bold text-magenta-700"
                    : next
                      ? "font-bold text-violet-700"
                      : "text-muted"
                }`}
              >
                {formatTimeRange(session.starts_at, session.ends_at, event.timezone)}
                {state && ` · ${state}`}
              </p>
              <ExpandableTitle title={session.title}>
                {session.description && (
                  <p className="text-[13px] leading-normal whitespace-pre-line">
                    {session.description}
                  </p>
                )}
                {session.track && <span className="chip chip-track">{session.track}</span>}
                <CalendarLinks session={session} room={room} />
                <FavoriteButton target={{ session_id: session.id }} name={session.title} />
              </ExpandableTitle>
              {session.speakers.length > 0 && (
                <p className="text-[12.5px] text-muted">{session.speakers.join(", ")}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Today's timeline, or the nearest day with sessions. Other days are folded away. */
function RoomDays({ room, sessions, now }: { room: Room; sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  const days = groupByDay(sessions, event.timezone);
  const today = dayKey(now, event.timezone);
  const [day, items] = days.find(([key]) => key >= today) ?? days[days.length - 1];
  const others = days.filter(([key]) => key !== day);

  return (
    <section className="space-y-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">
          {day === today ? "Today in this room" : "In this room"}
        </h2>
        <p className="text-xs text-muted">
          {formatShortDay(day)} · {zoneAbbreviation(items[0].starts_at, event.timezone)}
        </p>
      </header>
      <Timeline room={room} sessions={items} now={now} />
      {others.length > 0 && (
        <details>
          <summary className="py-3 text-sm font-semibold text-violet-700">Other days</summary>
          {others.map(([key, list]) => (
            <div key={key}>
              <h3 className="eyebrow mb-2">{formatShortDay(key)}</h3>
              <Timeline room={room} sessions={list} now={now} />
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

/** The room page, with its own plum header. */
export function RoomDetail({ room }: { room: Room }) {
  const { event, sessions } = useEventData();
  const now = useNow();
  const own = sessions.filter((s) => s.room_id === room.id);
  const location = [room.location_text, room.capacity !== null ? `${room.capacity} seats` : ""]
    .filter(Boolean)
    .join(" · ");
  const back = event.has_map
    ? { to: `/e/${event.slug}/map?room=${encodeURIComponent(room.code)}`, label: "Map" }
    : { to: `/e/${event.slug}/rooms`, label: "Rooms" };

  return (
    <>
      <header className="on-plum relative overflow-hidden rounded-b-[28px] bg-plum-900 text-white shadow-lift">
        <Orbit className="-top-10 -right-10 size-44" />
        <div className="relative mx-auto max-w-3xl animate-rise space-y-3 px-5 pt-3 pb-6">
          <Link
            to={back.to}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-plum-800 pr-4 pl-3 text-sm font-semibold text-white hover:bg-plum-line"
          >
            <ArrowLeftIcon className="size-4" />
            {back.label}
          </Link>
          <p className="flex flex-wrap items-center gap-2">
            <span className="chip bg-pink-on-dark text-plum-900">{room.code}</span>
            <RoomKindChip icon={room.icon} className="bg-white/15 text-white" />
          </p>
          <h1 className="screen-title">{room.name}</h1>
          {location && (
            <p className="flex items-center gap-1.5 text-[13px] text-on-dark-muted">
              <PinIcon className="size-4 shrink-0" />
              {location}
            </p>
          )}
          <FavoriteButton target={{ room_id: room.id }} name={room.name} variant="room-on-plum" />
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-4 px-5 py-4">
        {own
          .filter((s) => isLive(s, now))
          .map((session) => (
            <LiveCard key={session.id} session={session} now={now} />
          ))}
        {own.length === 0 ? (
          <EmptyState>No sessions scheduled.</EmptyState>
        ) : (
          <RoomDays room={room} sessions={own} now={now} />
        )}
      </div>
    </>
  );
}

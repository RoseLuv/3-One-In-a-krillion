import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { ArrowLeftIcon, CalendarIcon } from "../../components/icons";
import { Badge, EmptyState } from "../../components/ui";
import {
  formatDay,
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
import { CalendarLinks } from "../schedule/SessionCard";

function LiveCard({ session, now }: { session: Session; now: Date }) {
  const { event } = useEventData();
  // Only sessions with a known end are ever "live", so progress is never guessed.
  const start = Date.parse(session.starts_at);
  const end = Date.parse(session.ends_at!);
  const percent = Math.round(((now.getTime() - start) / (end - start)) * 100);

  return (
    <article className="card space-y-2 border-[1.5px] border-magenta">
      <Badge tone="live">Live now</Badge>
      <h2 className="section-title">{session.title}</h2>
      {session.speakers.length > 0 && (
        <p className="text-[12.5px] text-muted">{session.speakers.join(", ")}</p>
      )}
      <p className="text-[13px] font-semibold">
        {formatTimeRange(session.starts_at, session.ends_at, event.timezone)}
      </p>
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
        <FavoriteButton target={{ session_id: session.id }} name={session.title} />
      </div>
    </article>
  );
}

function Timeline({ room, sessions, now }: { room: Room; sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  const nextStart = sessions.find((s) => new Date(s.starts_at) > now)?.starts_at;

  return (
    <>
      {groupByDay(sessions, event.timezone).map(([day, items]) => (
        <section key={day}>
          <h2 className="section-title mb-2">{formatDay(day)}</h2>
          <ol>
            {items.map((session, index) => {
              const live = isLive(session, now);
              const next = session.starts_at === nextStart;
              const state = live ? "On now" : next ? "Next" : null;
              return (
                <li key={session.id} className="flex gap-3">
                  <div aria-hidden className="flex w-3 shrink-0 flex-col items-center pt-1.5">
                    <span
                      className={`size-3 shrink-0 rounded-full border-2 ${
                        live
                          ? "border-magenta bg-magenta"
                          : next
                            ? "border-violet bg-violet"
                            : "border-muted bg-white"
                      }`}
                    />
                    {index < items.length - 1 && <span className="w-px flex-1 bg-line" />}
                  </div>
                  <div
                    className={`flex min-w-0 flex-1 items-start gap-2 pb-4 ${
                      isPast(session, now) ? "opacity-60" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[12.5px] text-muted">
                        {state && (
                          <strong className={live ? "text-magenta-700" : "text-violet-700"}>
                            {state} ·{" "}
                          </strong>
                        )}
                        {formatTimeRange(session.starts_at, session.ends_at, event.timezone)}
                      </p>
                      <h3 className="text-[15px] leading-[1.3] font-semibold">{session.title}</h3>
                      {session.speakers.length > 0 && (
                        <p className="text-[12.5px] text-muted">{session.speakers.join(", ")}</p>
                      )}
                      {session.track && <span className="chip chip-track">{session.track}</span>}
                      {session.description && (
                        <details className="text-[13px] leading-normal">
                          <summary className="py-1 text-muted">Details</summary>
                          <p className="whitespace-pre-line">{session.description}</p>
                        </details>
                      )}
                      <CalendarLinks session={session} room={room} />
                    </div>
                    <FavoriteButton target={{ session_id: session.id }} name={session.title} />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}

/** The room page, with its own plum header. */
export function RoomDetail({ room }: { room: Room }) {
  const { event, sessions } = useEventData();
  const now = useNow();
  const own = sessions.filter((s) => s.room_id === room.id);
  const location = [
    room.location_text,
    room.capacity !== null ? `capacity ${room.capacity}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const zone = zoneAbbreviation(own[0]?.starts_at ?? now, event.timezone);

  return (
    <>
      <header className="on-plum bg-plum-900 text-white">
        <div className="mx-auto max-w-2xl space-y-2.5 px-5 pt-2 pb-5">
          <Link
            to={`/e/${event.slug}/rooms`}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-pink-on-dark"
          >
            <ArrowLeftIcon className="size-4" />
            All rooms
          </Link>
          <p>
            <span className="chip bg-pink-on-dark text-plum-900">{room.code}</span>
          </p>
          <h1 className="screen-title">{room.name}</h1>
          <p className="text-[13px] text-on-dark-muted">
            {location && `${location} · `}times shown in {zone} (event time)
          </p>
          <FavoriteButton target={{ room_id: room.id }} name={room.name} variant="room-on-plum" />
        </div>
      </header>
      <div className="mx-auto max-w-2xl space-y-4 px-5 py-4">
        {own
          .filter((s) => isLive(s, now))
          .map((session) => (
            <LiveCard key={session.id} session={session} now={now} />
          ))}
        {own.length === 0 ? (
          <EmptyState>No sessions scheduled.</EmptyState>
        ) : (
          <Timeline room={room} sessions={own} now={now} />
        )}
      </div>
    </>
  );
}

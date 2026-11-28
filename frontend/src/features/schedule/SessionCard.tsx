import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { Badge } from "../../components/ui";
import { dayKey, formatDay, formatTime, isLive, isPast } from "../../lib/time";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { useFavorites } from "../favorites/useFavorites";
import { googleCalendarUrl, sessionIcsUrl } from "./calendarLinks";
import { roomPath, useEventData } from "./eventData";

export function RoomChip({ room }: { room: Room }) {
  const { event } = useEventData();
  return (
    // The ::after enlarges the tap target without making the chip taller.
    <Link
      to={roomPath(event.slug, room.code)}
      className="chip chip-room relative after:absolute after:inset-x-0 after:-inset-y-2.5"
    >
      {room.code} · {room.name}
    </Link>
  );
}

export function CalendarLinks({ session, room }: { session: Session; room: Room | undefined }) {
  const { event } = useEventData();
  const link = "py-1 font-semibold text-violet-700 hover:underline";
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
      <span>Add to calendar:</span>
      <a href={sessionIcsUrl(session.id)} download className={link}>
        Download .ics
      </a>
      <a
        href={googleCalendarUrl(session, event, room)}
        target="_blank"
        rel="noreferrer"
        className={link}
      >
        Google Calendar
      </a>
    </p>
  );
}

export function SessionCard({ session, now }: { session: Session; now: Date }) {
  const { event, rooms } = useEventData();
  const { roomIds } = useFavorites();
  const room = rooms.find((r) => r.id === session.room_id);
  const live = isLive(session, now);
  const endDay = session.ends_at ? dayKey(session.ends_at, event.timezone) : null;
  const endsLaterDay = endDay !== null && endDay !== dayKey(session.starts_at, event.timezone);

  return (
    <article
      className={`card flex items-start gap-3 ${live ? "border-[1.5px] border-magenta" : ""} ${
        isPast(session, now) ? "opacity-60" : ""
      }`}
    >
      <p className="w-[46px] shrink-0 text-[15px] leading-tight">
        <time dateTime={session.starts_at} className="block font-bold">
          {formatTime(session.starts_at, event.timezone)}
        </time>
        {session.ends_at ? (
          <time dateTime={session.ends_at} className="block text-[13px] text-muted">
            {formatTime(session.ends_at, event.timezone)}
            {endsLaterDay && (
              <span className="block text-[11px]">ends {formatDay(endDay)}</span>
            )}
          </time>
        ) : (
          <span className="block text-[11px] text-muted">end TBA</span>
        )}
      </p>

      <div className="min-w-0 flex-1 space-y-1.5">
        {live && <Badge tone="live">Live now</Badge>}
        <h3 className="text-[15px] leading-[1.3] font-semibold">{session.title}</h3>
        {session.speakers.length > 0 && (
          <p className="text-[12.5px] text-muted">{session.speakers.join(", ")}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {room ? (
            <RoomChip room={room} />
          ) : (
            <span className="chip border border-line text-muted">
              {session.room_label_raw || "Room to be announced"}
            </span>
          )}
          {session.track && <span className="chip chip-track">{session.track}</span>}
          {room && roomIds.has(room.id) && (
            <span className="text-xs text-muted">Followed room</span>
          )}
        </div>
        {session.description && (
          <details className="text-[13px] leading-normal">
            <summary className="py-1 text-muted">Details</summary>
            <p className="whitespace-pre-line">{session.description}</p>
          </details>
        )}
        <CalendarLinks session={session} room={room} />
      </div>

      <FavoriteButton target={{ session_id: session.id }} name={session.title} />
    </article>
  );
}

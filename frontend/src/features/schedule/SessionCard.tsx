import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { CalendarIcon } from "../../components/icons";
import { Badge } from "../../components/ui";
import { dayKey, formatShortDay, formatTime, isLive, isPast } from "../../lib/time";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { useFavorites } from "../favorites/useFavorites";
import { googleCalendarUrl, sessionIcsUrl } from "./calendarLinks";
import { roomPath, useEventData } from "./eventData";

/** How close a start must be before the card counts down to it. */
const SOON_MIN = 60;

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

/** A session title that opens its details when tapped, so cards stay compact. */
export function ExpandableTitle({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <h3 className="text-[15px] leading-[1.3] font-semibold">
        <button
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="relative text-left after:absolute after:inset-x-0 after:-inset-y-2"
        >
          {title}
        </button>
      </h3>
      {open && <div className="space-y-1.5 pt-1">{children}</div>}
    </>
  );
}

/**
 * "schedule" has chips and a heart. "favorite" is the My favorites row: plain room
 * text and a button that downloads this session's calendar file.
 */
export function SessionCard({
  session,
  now,
  variant = "schedule",
}: {
  session: Session;
  now: Date;
  variant?: "schedule" | "favorite";
}) {
  const { event, rooms } = useEventData();
  const { sessionIds } = useFavorites();
  const room = rooms.find((r) => r.id === session.room_id);
  const live = isLive(session, now);
  const minutesAway = Math.ceil((Date.parse(session.starts_at) - now.getTime()) / 60_000);
  const soon = variant === "favorite" && minutesAway > 0 && minutesAway <= SOON_MIN;
  const endDay = session.ends_at ? dayKey(session.ends_at, event.timezone) : null;
  const endsLaterDay = endDay !== null && endDay !== dayKey(session.starts_at, event.timezone);
  const roomText = room
    ? `${room.code} · ${room.name}`
    : session.room_label_raw || "Room to be announced";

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
              <span className="block text-[11px]">{formatShortDay(endDay)}</span>
            )}
          </time>
        ) : (
          <span className="block text-[11px] text-muted">end TBA</span>
        )}
      </p>

      <div className="min-w-0 flex-1 space-y-1.5">
        {live && <Badge tone="live">Live now</Badge>}
        {soon && <Badge tone="amber">In {minutesAway} min</Badge>}
        <ExpandableTitle title={session.title}>
          {session.description && (
            <p className="text-[13px] leading-normal whitespace-pre-line">
              {session.description}
            </p>
          )}
          <CalendarLinks session={session} room={room} />
          {variant === "favorite" &&
            (sessionIds.has(session.id) ? (
              <p className="flex items-center gap-1 text-xs text-muted">
                <FavoriteButton target={{ session_id: session.id }} name={session.title} />
                Saved session
              </p>
            ) : (
              <p className="text-xs text-muted">Included because you follow this room.</p>
            ))}
        </ExpandableTitle>
        {session.speakers.length > 0 && (
          <p className="text-[12.5px] text-muted">{session.speakers.join(", ")}</p>
        )}
        {variant === "favorite" ? (
          <p className="text-[12.5px] text-muted">{roomText}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {room ? (
              <RoomChip room={room} />
            ) : (
              <span className="chip border border-line text-muted">{roomText}</span>
            )}
            {session.track && <span className="chip chip-track">{session.track}</span>}
          </div>
        )}
      </div>

      {variant === "favorite" ? (
        <a
          href={sessionIcsUrl(session.id)}
          download
          aria-label={`Add to calendar: ${session.title}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-control bg-violet-tint text-violet-700"
        >
          <CalendarIcon />
        </a>
      ) : (
        <FavoriteButton target={{ session_id: session.id }} name={session.title} />
      )}
    </article>
  );
}

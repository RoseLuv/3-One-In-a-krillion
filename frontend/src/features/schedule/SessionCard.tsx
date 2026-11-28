import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { Badge } from "../../components/ui";
import { formatTimeRange, isLive, isPast } from "../../lib/time";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { useFavorites } from "../favorites/useFavorites";
import { googleCalendarUrl, sessionIcsUrl } from "./calendarLinks";
import { roomPath, useEventData } from "./eventData";

export function SessionCard({
  session,
  now,
  hideRoom = false,
}: {
  session: Session;
  now: Date;
  hideRoom?: boolean;
}) {
  const { event, rooms } = useEventData();
  const { roomIds } = useFavorites();
  const room = rooms.find((r) => r.id === session.room_id);
  const live = isLive(session, now);

  return (
    <article
      className={`card ${live ? "border-emerald-400 ring-1 ring-emerald-300" : ""} ${
        isPast(session, now) ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <time dateTime={session.starts_at}>
              {formatTimeRange(session.starts_at, session.ends_at, event.timezone)}
            </time>
            {live && <Badge tone="green">Live now</Badge>}
            {session.track && <Badge tone="indigo">{session.track}</Badge>}
            {room && roomIds.has(room.id) && <Badge tone="amber">Favorite room</Badge>}
          </p>
          <h3 className="mt-0.5 font-semibold">{session.title}</h3>
          {session.speakers.length > 0 && (
            <p className="text-sm text-slate-600">{session.speakers.join(", ")}</p>
          )}
          {!hideRoom && (
            <p className="text-sm">
              {room ? (
                <Link to={roomPath(event.slug, room.code)} className="text-indigo-700 hover:underline">
                  {room.name} ({room.code})
                </Link>
              ) : (
                <span className="text-slate-500">
                  {session.room_label_raw || "Room to be announced"}
                </span>
              )}
            </p>
          )}
          {session.description && (
            <details className="mt-1 text-sm text-slate-700">
              <summary className="cursor-pointer text-slate-500">Details</summary>
              <p className="mt-1 whitespace-pre-line">{session.description}</p>
            </details>
          )}
          <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-slate-500">
            <span>Add to calendar:</span>
            <a href={sessionIcsUrl(session.id)} download className="text-indigo-700 hover:underline">
              Download .ics
            </a>
            <a
              href={googleCalendarUrl(session, event, room)}
              target="_blank"
              rel="noreferrer"
              className="text-indigo-700 hover:underline"
            >
              Google Calendar
            </a>
          </p>
        </div>
        <FavoriteButton target={{ session_id: session.id }} name={session.title} />
      </div>
    </article>
  );
}

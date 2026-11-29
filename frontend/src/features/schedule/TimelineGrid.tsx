import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { dayKey, formatTimeRange, isLive, minutesIntoDay } from "../../lib/time";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { roomPath, useEventData } from "./eventData";

const PX_PER_MINUTE = 1.8;
// Drawing height for a session whose end is unknown. The card is labelled "TBA".
const UNKNOWN_END_BLOCK_MIN = 45;

interface Placed {
  session: Session;
  start: number;
  end: number;
  lane: number;
}

/** Put overlapping sessions in the same room side by side. */
function place(sessions: Session[], timeZone: string): { items: Placed[]; lanes: number } {
  const laneEnds: number[] = [];
  const items = sessions.map((session) => {
    const start = minutesIntoDay(session.starts_at, timeZone);
    const duration = session.ends_at
      ? (Date.parse(session.ends_at) - Date.parse(session.starts_at)) / 60_000
      : UNKNOWN_END_BLOCK_MIN;
    const end = start + duration;
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    return { session, start, end, lane };
  });
  return { items, lanes: Math.max(1, laneEnds.length) };
}

/** One day with rooms as columns. `sessions` must be sorted by start time. */
export function TimelineGrid({
  day,
  sessions,
  now,
}: {
  day: string;
  sessions: Session[];
  now: Date;
}) {
  const { event, rooms } = useEventData();
  const columns = [
    ...rooms
      .filter((room) => sessions.some((s) => s.room_id === room.id))
      .map((room) => ({
        id: room.id as number | null,
        title: `${room.name} (${room.code})`,
        href: roomPath(event.slug, room.code) as string | null,
      })),
    ...(sessions.some((s) => s.room_id === null)
      ? [{ id: null, title: "Room to be announced", href: null }]
      : []),
  ].map((column) => ({
    ...column,
    ...place(
      sessions.filter((s) => s.room_id === column.id),
      event.timezone,
    ),
  }));

  const all = columns.flatMap((c) => c.items);
  const first = Math.floor(Math.min(...all.map((i) => i.start)) / 60) * 60;
  const last = Math.ceil(Math.max(...all.map((i) => i.end)) / 60) * 60;
  const height = (last - first) * PX_PER_MINUTE;
  const hours = Array.from({ length: (last - first) / 60 }, (_, i) => first + i * 60);
  const nowMinute = minutesIntoDay(now, event.timezone);
  const showNow = dayKey(now, event.timezone) === day && nowMinute >= first && nowMinute <= last;
  const template = `3.5rem repeat(${columns.length}, minmax(12rem, 1fr))`;
  const top = (minute: number) => (minute - first) * PX_PER_MINUTE;

  return (
    <div className="overflow-x-auto rounded-card border border-line bg-white">
      <div className="grid min-w-max" style={{ gridTemplateColumns: template }}>
        <div className="border-b border-line" />
        {columns.map((column) => (
          <div
            key={column.id ?? "none"}
            className="border-b border-l border-line p-2 text-sm font-semibold"
          >
            {column.href ? <Link to={column.href}>{column.title}</Link> : column.title}
          </div>
        ))}

        <div className="relative" style={{ height }}>
          {hours.map((minute) => (
            <span
              key={minute}
              className="absolute right-2 text-xs text-muted"
              style={{ top: top(minute) }}
            >
              {String(Math.floor(minute / 60) % 24).padStart(2, "0")}:00
            </span>
          ))}
        </div>

        {columns.map((column) => (
          <div
            key={column.id ?? "none"}
            className="relative border-l border-line"
            style={{ height }}
          >
            {hours.map((minute) => (
              <div
                key={minute}
                className="absolute inset-x-0 border-t border-line-soft"
                style={{ top: top(minute) }}
              />
            ))}
            {column.items.map(({ session, start, end, lane }) => (
              <div
                key={session.id}
                title={session.title}
                // Only slightly rounded: a pill shape this tall would clip the text.
                className={`absolute overflow-hidden rounded-[10px] border px-2.5 py-1.5 text-xs ${
                  isLive(session, now)
                    ? "border-[1.5px] border-magenta bg-magenta-tint"
                    : "border-violet-line bg-violet-tint"
                } ${session.ends_at ? "" : "border-dashed"}`}
                style={{
                  top: top(start),
                  height: Math.max(24, (end - start) * PX_PER_MINUTE - 2),
                  // 3px either side keeps neighbouring blocks apart.
                  left: `calc(${(lane / column.lanes) * 100}% + 3px)`,
                  width: `calc(${100 / column.lanes}% - 6px)`,
                }}
              >
                <div className="flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{session.title}</p>
                    <p className="text-muted-2">
                      {formatTimeRange(session.starts_at, session.ends_at, event.timezone)}
                    </p>
                  </div>
                  <FavoriteButton target={{ session_id: session.id }} name={session.title} />
                </div>
              </div>
            ))}
            {showNow && (
              <div
                className="pointer-events-none absolute inset-x-0 border-t-2 border-magenta"
                style={{ top: top(nowMinute) }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

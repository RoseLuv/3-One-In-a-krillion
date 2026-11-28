import { useState } from "react";
import type { Session } from "../../api/types";
import { EmptyState } from "../../components/ui";
import { dayKey, formatDay, groupByDay } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { useEventData } from "./eventData";
import { SessionCard } from "./SessionCard";
import { TimelineGrid } from "./TimelineGrid";

const NOW_ID = "schedule-now";

function NowMarker() {
  return (
    <div id={NOW_ID} className="flex scroll-mt-20 items-center gap-2 text-xs font-bold text-rose-600">
      <span>NOW</span>
      <span className="h-0.5 flex-1 bg-rose-500" />
    </div>
  );
}

function DayList({ day, sessions, now }: { day: string; sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  const isToday = dayKey(now, event.timezone) === day;
  // The marker sits before the first session that has not started yet.
  const next = isToday ? sessions.findIndex((s) => new Date(s.starts_at) > now) : -1;
  return (
    <div className="space-y-2">
      {sessions.map((session, index) => (
        <div key={session.id} className="space-y-2">
          {index === next && <NowMarker />}
          <SessionCard session={session} now={now} />
        </div>
      ))}
      {isToday && next === -1 && <NowMarker />}
    </div>
  );
}

export function EventSchedule() {
  const { event, rooms, sessions } = useEventData();
  const now = useNow();
  const [room, setRoom] = useState("");
  const [track, setTrack] = useState("");
  const [view, setView] = useState<"list" | "timeline">("list");

  const filtered = sessions.filter(
    (s) => (!room || s.room_code === room) && (!track || s.track === track),
  );
  const days = groupByDay(filtered, event.timezone);
  const today = dayKey(now, event.timezone);
  const hasToday = days.some(([day]) => day === today);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by room"
          className="input w-auto"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
        >
          <option value="">All rooms</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.code}>
              {r.name} ({r.code})
            </option>
          ))}
        </select>
        {event.tracks.length > 0 && (
          <select
            aria-label="Filter by track"
            className="input w-auto"
            value={track}
            onChange={(e) => setTrack(e.target.value)}
          >
            <option value="">All tracks</option>
            {event.tracks.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
        {hasToday && view === "list" && (
          <button
            className="btn-secondary"
            onClick={() => document.getElementById(NOW_ID)?.scrollIntoView({ behavior: "smooth" })}
          >
            Jump to now
          </button>
        )}
        <div className="ml-auto hidden gap-1 lg:flex">
          {(["list", "timeline"] as const).map((option) => (
            <button
              key={option}
              aria-pressed={view === option}
              className={view === option ? "btn-primary" : "btn-secondary"}
              onClick={() => setView(option)}
            >
              {option === "list" ? "List" : "Rooms timeline"}
            </button>
          ))}
        </div>
      </div>

      {days.length === 0 && (
        <EmptyState>
          {sessions.length === 0 ? "The schedule is not published yet." : "No sessions match."}
        </EmptyState>
      )}

      {days.map(([day, items]) => (
        <section key={day}>
          <h2 className="mb-2 text-lg font-semibold">{formatDay(day)}</h2>
          {view === "timeline" ? (
            <>
              <div className="hidden lg:block">
                <TimelineGrid day={day} sessions={items} now={now} />
              </div>
              <div className="lg:hidden">
                <DayList day={day} sessions={items} now={now} />
              </div>
            </>
          ) : (
            <DayList day={day} sessions={items} now={now} />
          )}
        </section>
      ))}
    </div>
  );
}

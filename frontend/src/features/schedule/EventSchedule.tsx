import { useState } from "react";
import { Link } from "react-router-dom";
import type { EventDetail, Session } from "../../api/types";
import { AppHeader } from "../../components/AppHeader";
import { ShareIcon } from "../../components/icons";
import { EmptyState } from "../../components/ui";
import {
  dayKey,
  dayParts,
  formatDay,
  formatShortRange,
  formatTime,
  groupByDay,
  isLive,
  zoneAbbreviation,
} from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { useEventData } from "./eventData";
import { SessionCard } from "./SessionCard";
import { TimelineGrid } from "./TimelineGrid";

const NOW_ID = "schedule-now";

function ShareButton({ event }: { event: EventDetail }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    // The event's own address only: the current one may carry a favorites token.
    const url = `${window.location.origin}/e/${event.slug}`;
    try {
      if (navigator.share) await navigator.share({ title: event.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Cancelled, or sharing is unavailable. The address bar still works.
    }
  };
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        onClick={() => void share()}
        aria-label="Share event"
        className="flex size-11 items-center justify-center rounded-full border border-plum-line hover:bg-plum-800"
      >
        <ShareIcon />
      </button>
      <span role="status" className="text-xs text-on-dark-muted">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  );
}

function NowMarker({ now }: { now: Date }) {
  const { event } = useEventData();
  return (
    <div id={NOW_ID} className="flex scroll-mt-24 items-center gap-2">
      <span className="text-[11px] font-bold text-magenta">
        NOW · {formatTime(now, event.timezone)}
      </span>
      <span className="h-0.5 flex-1 bg-magenta" />
    </div>
  );
}

function DayList({ day, sessions, now }: { day: string; sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  const isToday = dayKey(now, event.timezone) === day;
  // The marker sits before the first session that has not started yet.
  const next = isToday ? sessions.findIndex((s) => new Date(s.starts_at) > now) : -1;
  return (
    <div className="space-y-2.5">
      {sessions.map((session, index) => (
        <div key={session.id} className="space-y-2.5">
          {index === next && <NowMarker now={now} />}
          <SessionCard session={session} now={now} />
        </div>
      ))}
      {isToday && next === -1 && <NowMarker now={now} />}
    </div>
  );
}

function DayPills({
  days,
  selected,
  onSelect,
}: {
  days: string[];
  selected: string;
  onSelect: (day: string) => void;
}) {
  return (
    <div role="tablist" aria-label="Day" className="flex gap-2 overflow-x-auto p-0.5">
      {days.map((day) => {
        const active = day === selected;
        const { weekday, date } = dayParts(day);
        return (
          <button
            key={day}
            role="tab"
            aria-selected={active}
            aria-label={formatDay(day)}
            onClick={() => onSelect(day)}
            className={`flex min-h-[52px] min-w-14 flex-1 flex-col items-center justify-center rounded-[14px] border ${
              active ? "border-magenta bg-magenta text-white" : "border-line bg-white"
            }`}
          >
            <span className="text-[11px] font-semibold uppercase">{weekday}</span>
            <span className="text-base font-bold">{date}</span>
          </button>
        );
      })}
    </div>
  );
}

export function EventSchedule() {
  const { event, rooms, sessions } = useEventData();
  const now = useNow();
  const [room, setRoom] = useState("");
  const [track, setTrack] = useState("");
  const [liveOnly, setLiveOnly] = useState(false);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "timeline">("list");

  const filtered = sessions.filter(
    (s) => (!room || s.room_code === room) && (!track || s.track === track),
  );
  const days = groupByDay(filtered, event.timezone);
  const keys = days.map(([day]) => day);
  const today = dayKey(now, event.timezone);
  // Default to today, then the next day with sessions, then the last one.
  const fallback = keys.find((day) => day >= today) ?? keys[keys.length - 1] ?? "";
  const day = pickedDay !== null && keys.includes(pickedDay) ? pickedDay : fallback;
  // "Happening now" ignores the day pills: a live session may have started yesterday.
  const live = filtered.filter((s) => isLive(s, now));
  const items = days.find(([key]) => key === day)?.[1] ?? [];

  const toggleChip = (active: boolean) =>
    `filter-chip ${active ? "border-violet bg-violet-tint text-violet-700" : ""}`;

  const zone = zoneAbbreviation(items[0]?.starts_at ?? now, event.timezone);
  const eyebrow = [formatShortRange(event.starts_on, event.ends_on), event.venue_address]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <AppHeader
        eyebrow={eyebrow}
        title={event.name}
        meta={[event.venue_name, `times shown in ${zone} (event time)`]
          .filter(Boolean)
          .join(" · ")}
        action={<ShareButton event={event} />}
        width={view === "timeline" ? "max-w-7xl" : "max-w-3xl"}
      />
      <div
        className={`mx-auto space-y-3 px-5 pt-3 ${
          view === "timeline" ? "max-w-7xl" : "max-w-3xl"
        }`}
      >
        {keys.length > 0 && (
          <DayPills
            days={keys}
            selected={liveOnly ? "" : day}
            onSelect={(next) => {
              setPickedDay(next);
              setLiveOnly(false);
            }}
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by room"
            className="filter-chip max-w-48"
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
              className="filter-chip max-w-48"
              value={track}
              onChange={(e) => setTrack(e.target.value)}
            >
              <option value="">All tracks</option>
              {event.tracks.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          <button
            aria-pressed={liveOnly}
            onClick={() => setLiveOnly(!liveOnly)}
            className={`filter-chip inline-flex items-center gap-1.5 border-violet-line bg-violet-tint text-violet-700 ${
              liveOnly ? "border-violet font-bold" : ""
            }`}
          >
            <span className="size-2 rounded-full bg-magenta" />
            Happening now
          </button>
          <div className="ml-auto hidden gap-2 lg:flex">
            {(["list", "timeline"] as const).map((option) => (
              <button
                key={option}
                aria-pressed={view === option}
                className={toggleChip(view === option)}
                onClick={() => setView(option)}
              >
                {option === "list" ? "List" : "Rooms timeline"}
              </button>
            ))}
          </div>
        </div>

        {liveOnly ? (
          live.length === 0 ? (
            <EmptyState>Nothing is happening right now.</EmptyState>
          ) : (
            <div className="mx-auto max-w-3xl space-y-2.5">
              {live.map((session) => (
                <SessionCard key={session.id} session={session} now={now} />
              ))}
            </div>
          )
        ) : days.length === 0 ? (
          <EmptyState>
            {sessions.length === 0 ? "The schedule is not published yet." : "No sessions match."}
          </EmptyState>
        ) : (
          <section>
            <h2 className="sr-only">{formatDay(day)}</h2>
            {view === "timeline" && (
              <div className="hidden lg:block">
                <TimelineGrid day={day} sessions={items} now={now} />
              </div>
            )}
            <div className={`mx-auto max-w-3xl ${view === "timeline" ? "lg:hidden" : ""}`}>
              <DayList day={day} sessions={items} now={now} />
            </div>
          </section>
        )}

        <p className="text-center">
          <Link to="/" className="inline-flex min-h-11 items-center text-xs text-muted">
            All events
          </Link>
        </p>
      </div>
    </>
  );
}

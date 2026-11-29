import { useEffect, useState } from "react";
import { RoomKindChip } from "../../components/roomIcons";
import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { AppHeader } from "../../components/AppHeader";
import { PinIcon, SearchIcon } from "../../components/icons";
import { Badge, EmptyState } from "../../components/ui";
import {
  dayKey,
  dayParts,
  formatShortDay,
  formatTime,
  isLive,
  isPast,
  zoneAbbreviation,
} from "../../lib/time";
import { markDone } from "../../lib/readiness";
import { useNow } from "../../lib/useNow";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { roomPath, useEventData } from "../schedule/eventData";
import { NowNextBar } from "../schedule/NowNextBar";

type SlotState = "ended" | "now" | "next" | "later";

/** At most two rows: what is on and what comes next, padded with what just ended. */
function slotsFor(sessions: Session[], now: Date) {
  const current = sessions
    .filter((s) => isLive(s, now))
    .map((session) => ({ session, state: "now" as SlotState }));
  const upcoming = sessions
    .filter((s) => new Date(s.starts_at) > now)
    .map((session, index) => ({
      session,
      state: (index === 0 ? "next" : "later") as SlotState,
    }));
  const slots = [...current, ...upcoming].slice(0, 2);
  const ended = sessions.filter((s) => !isLive(s, now) && isPast(s, now)).pop();
  if (slots.length < 2 && ended) slots.unshift({ session: ended, state: "ended" });
  return slots;
}

function RoomCard({ room, sessions, now }: { room: Room; sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  const today = dayKey(now, event.timezone);
  const live = sessions.some((s) => isLive(s, now));
  const slots = slotsFor(sessions, now);
  const label = { ended: "Ended", now: "Now", next: "Next", later: "Later" };
  const color = {
    ended: "text-muted",
    now: "font-bold text-magenta-700",
    next: "font-bold text-violet-700",
    later: "text-muted",
  };

  return (
    <article
      className={`card card-link relative ${live ? "border-[1.5px] border-magenta" : ""}`}
    >
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="chip chip-room">{room.code}</span>
            <RoomKindChip icon={room.icon} className="bg-ground text-ink" />
            {live && <Badge tone="live">Live</Badge>}
          </p>
          <h2 className="text-[17px] font-bold">
            <Link to={roomPath(event.slug, room.code)} className="stretched">
              {room.name}
            </Link>
          </h2>
          {room.location_text && (
            <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
              <PinIcon className="size-3.5 shrink-0" />
              {room.location_text}
            </p>
          )}
        </div>
        <div className="relative z-10">
          <FavoriteButton target={{ room_id: room.id }} name={room.name} variant="tile" />
        </div>
      </header>

      <div className="mt-3 border-t border-line-soft pt-2">
        {slots.length === 0 ? (
          <p className="text-[13px] text-muted">No sessions scheduled.</p>
        ) : (
          <ul className="space-y-1">
            {slots.map(({ session, state }) => {
              const day = dayKey(session.starts_at, event.timezone);
              // On another day, the weekday says more than "Next" or "Ended".
              const prefix =
                state === "now" || day === today ? label[state] : dayParts(day).weekday;
              return (
                <li key={session.id} className="flex gap-2 text-[13px] leading-normal">
                  <span className={`w-[76px] shrink-0 ${color[state]}`}>
                    {prefix} {formatTime(session.starts_at, event.timezone)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{session.title}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </article>
  );
}

/** Rooms as cards. This is the primary view when there is no floor plan. */
export function RoomList() {
  const { event, rooms, sessions } = useEventData();
  const now = useNow();
  const [search, setSearch] = useState("");
  useEffect(() => {
    if (!event.has_map) markDone(event.slug, "route");
  }, [event.slug, event.has_map]);

  const needle = search.trim().toLocaleLowerCase();
  const visible = rooms.filter((room) =>
    [room.code, room.name, room.location_text].some((text) =>
      text.toLocaleLowerCase().includes(needle),
    ),
  );
  const summary = [
    `${rooms.length} ${rooms.length === 1 ? "room" : "rooms"}`,
    formatShortDay(dayKey(now, event.timezone)),
    `times in ${zoneAbbreviation(now, event.timezone)}`,
  ].join(" · ");

  return (
    <>
      <AppHeader
        eyebrow={[event.name, event.venue_name].filter(Boolean).join(" · ")}
        title="Rooms"
        width="max-w-5xl"
      >
        <label className="relative mt-3 block max-w-md">
          <span className="sr-only">Search rooms</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            className="input pl-10 text-ink"
            placeholder="Find a room by name or code"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </AppHeader>
      <div className="mx-auto max-w-5xl space-y-3 px-5 pt-3">
        <NowNextBar now={now} />
        {rooms.length === 0 ? (
          <EmptyState>No rooms have been added yet.</EmptyState>
        ) : (
          <>
            <p className="text-xs text-muted">{summary}</p>
            {visible.length === 0 && <EmptyState>No rooms match.</EmptyState>}
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {visible.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  sessions={sessions.filter((s) => s.room_id === room.id)}
                  now={now}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

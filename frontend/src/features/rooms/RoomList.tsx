import { useState } from "react";
import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { PinIcon, SearchIcon } from "../../components/icons";
import { Badge, EmptyState } from "../../components/ui";
import { dayKey, dayParts, formatTime, isLive } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { roomPath, useEventData } from "../schedule/eventData";

function RoomCard({ room, sessions, now }: { room: Room; sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  const today = dayKey(now, event.timezone);
  const live = sessions.filter((s) => isLive(s, now));
  const upcoming = sessions.filter((s) => new Date(s.starts_at) > now);
  // At most two rows: what is on now, then what comes next.
  const slots = [
    ...live.map((session) => ({ session, state: "now" as const })),
    ...upcoming.map((session, index) => ({
      session,
      state: index === 0 ? ("next" as const) : ("later" as const),
    })),
  ].slice(0, 2);
  const label = { now: "Now", next: "Next", later: "Later" };
  const color = { now: "text-magenta-700", next: "text-violet-700", later: "text-muted" };

  return (
    <article className={`card ${live.length > 0 ? "border-[1.5px] border-magenta" : ""}`}>
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="chip chip-room">{room.code}</span>
            {live.length > 0 && <Badge tone="live">Live</Badge>}
          </p>
          <h2 className="text-[17px] font-bold">
            <Link to={roomPath(event.slug, room.code)} className="block py-1 hover:underline">
              {room.name}
            </Link>
          </h2>
          {room.location_text && (
            <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
              <PinIcon className="size-4 shrink-0" />
              {room.location_text}
            </p>
          )}
        </div>
        <FavoriteButton target={{ room_id: room.id }} name={room.name} />
      </header>

      <div className="mt-3 border-t border-line-soft pt-2">
        {slots.length === 0 ? (
          <p className="text-[13px] text-muted">
            {sessions.length === 0 ? "No sessions scheduled." : "No more sessions."}
          </p>
        ) : (
          <ul className="space-y-1">
            {slots.map(({ session, state }) => {
              const day = dayKey(session.starts_at, event.timezone);
              const { weekday, date } = dayParts(day);
              return (
                <li key={session.id} className="flex gap-2 text-[13px] leading-normal">
                  <span className={`w-10 shrink-0 font-bold ${color[state]}`}>{label[state]}</span>
                  <span className="shrink-0 font-semibold">
                    {/* A running session needs no day; others do when not today. */}
                    {state !== "now" && day !== today && `${weekday} ${date} `}
                    {formatTime(session.starts_at, event.timezone)}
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

  if (rooms.length === 0) return <EmptyState>No rooms have been added yet.</EmptyState>;

  const needle = search.trim().toLocaleLowerCase();
  const visible = rooms.filter((room) =>
    [room.code, room.name, room.location_text].some((text) =>
      text.toLocaleLowerCase().includes(needle),
    ),
  );

  return (
    <div className="space-y-3">
      <label className="relative block max-w-md">
        <span className="sr-only">Search rooms</span>
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          className="input pl-10"
          placeholder="Search rooms"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <p className="text-xs text-muted">Times are in {event.timezone}.</p>
      {visible.length === 0 && <EmptyState>No rooms match.</EmptyState>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            sessions={sessions.filter((s) => s.room_id === room.id)}
            now={now}
          />
        ))}
      </div>
    </div>
  );
}

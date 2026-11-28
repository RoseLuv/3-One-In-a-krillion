import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { Badge } from "../../components/ui";
import { dayKey, formatDay, formatTimeRange, isLive } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { roomPath, useEventData } from "../schedule/eventData";
import { RoomSchedule } from "../schedule/RoomSchedule";

function Highlight({ label, sessions, empty }: { label: string; sessions: Session[]; empty: string }) {
  const { event } = useEventData();
  const now = useNow();
  const today = dayKey(now, event.timezone);
  return (
    <div className="rounded-lg bg-slate-100 p-3">
      <p className="text-xs font-bold text-slate-500 uppercase">{label}</p>
      {sessions.length === 0 && <p className="text-sm text-slate-500">{empty}</p>}
      {sessions.map((s) => {
        const day = dayKey(s.starts_at, event.timezone);
        return (
          <p key={s.id} className="text-sm">
            <span className="font-semibold">{s.title}</span>
            <br />
            <span className="text-slate-600">
              {day !== today && `${formatDay(day)}, `}
              {formatTimeRange(s.starts_at, s.ends_at, event.timezone)}
            </span>
          </p>
        );
      })}
    </div>
  );
}

export function RoomPanel({ room, onClose }: { room: Room; onClose?: () => void }) {
  const { event, sessions } = useEventData();
  const now = useNow();
  const own = sessions.filter((s) => s.room_id === room.id);
  const current = own.filter((s) => isLive(s, now));
  const upcoming = own.filter((s) => new Date(s.starts_at) > now);
  // Sessions that start at the same time are all "next".
  const next = upcoming.filter((s) => s.starts_at === upcoming[0]?.starts_at);

  return (
    <section aria-label={`Room ${room.name}`} className="space-y-3">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Badge>{room.code}</Badge>
          <h2 className="mt-1 text-xl font-bold">{room.name}</h2>
          {room.location_text && <p className="text-sm text-slate-600">📍 {room.location_text}</p>}
          {room.capacity !== null && (
            <p className="text-sm text-slate-500">Capacity {room.capacity}</p>
          )}
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="Close room panel" className="p-1 text-slate-400">
            ✕
          </button>
        )}
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <FavoriteButton target={{ room_id: room.id }} name={room.name} label="Favorite room" />
        {onClose && (
          <Link to={roomPath(event.slug, room.code)} className="text-sm text-indigo-700 hover:underline">
            Open room page
          </Link>
        )}
      </div>
      <Highlight label="Now" sessions={current} empty="Nothing on right now." />
      <Highlight label="Next" sessions={next} empty="Nothing else scheduled." />
      <RoomSchedule sessions={own} now={now} />
    </section>
  );
}

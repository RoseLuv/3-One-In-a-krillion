import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { ChevronRightIcon, PinIcon } from "../../components/icons";
import { dayKey, formatShortDay, formatTimeRange, isLive } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { roomPath, useEventData } from "../schedule/eventData";

function Highlight({
  label,
  tone,
  sessions,
  empty,
  now,
}: {
  label: string;
  tone: "now" | "next";
  sessions: Session[];
  empty: string;
  now: Date;
}) {
  const { event } = useEventData();
  const today = dayKey(now, event.timezone);
  const heading = `text-[11px] font-bold uppercase ${
    tone === "now" ? "text-magenta-700" : "text-violet-700"
  }`;
  return (
    <div
      className={`space-y-2 rounded-[14px] p-3 ${
        tone === "now" ? "bg-magenta-tint" : "bg-violet-tint"
      }`}
    >
      {sessions.length === 0 && (
        <div>
          <p className={heading}>{label}</p>
          <p className="mt-1 text-[13px] text-muted-2">{empty}</p>
        </div>
      )}
      {sessions.map((s) => {
        const day = dayKey(s.starts_at, event.timezone);
        return (
          <div key={s.id}>
            <p className={heading}>
              {label} · {day !== today && `${formatShortDay(day)} `}
              {formatTimeRange(s.starts_at, s.ends_at, event.timezone)}
            </p>
            <p className="mt-1 text-[13px] leading-snug font-semibold">{s.title}</p>
          </div>
        );
      })}
    </div>
  );
}

/** The selected room on the map: a bottom sheet on phones, a side panel on desktop. */
export function RoomPanel({ room, onClose }: { room: Room; onClose: () => void }) {
  const { event, sessions } = useEventData();
  const now = useNow();
  const own = sessions.filter((s) => s.room_id === room.id);
  const current = own.filter((s) => isLive(s, now));
  const upcoming = own.filter((s) => new Date(s.starts_at) > now);
  // Sessions that start at the same time are all "next".
  const next = upcoming.filter((s) => s.starts_at === upcoming[0]?.starts_at);

  return (
    <section aria-label={`Room ${room.name}`} className="space-y-3">
      {/* The drag handle closes the sheet. */}
      <button
        onClick={onClose}
        aria-label="Close room panel"
        className="mx-auto -mt-3 flex h-8 w-24 items-center justify-center"
      >
        <span className="h-1 w-10 rounded-full bg-[#cdb8cf]" />
      </button>
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <span className="chip chip-room">{room.code}</span>
          <h2 className="font-display text-[22px] leading-tight font-extrabold">{room.name}</h2>
          {room.location_text && (
            <p className="flex items-center gap-1.5 text-[13px] text-muted">
              <PinIcon className="size-4 shrink-0" />
              {room.location_text}
            </p>
          )}
        </div>
        <FavoriteButton target={{ room_id: room.id }} name={room.name} variant="tile" />
      </header>
      <div className="grid grid-cols-2 gap-2">
        <Highlight
          label="Now"
          tone="now"
          sessions={current}
          empty="Nothing on right now."
          now={now}
        />
        <Highlight
          label="Next"
          tone="next"
          sessions={next}
          empty="Nothing else scheduled."
          now={now}
        />
      </div>
      <Link to={roomPath(event.slug, room.code)} className="btn-dark min-h-12 w-full">
        Full room schedule
        <ChevronRightIcon className="size-4" />
      </Link>
    </section>
  );
}

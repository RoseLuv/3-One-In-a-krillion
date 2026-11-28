import { Link } from "react-router-dom";
import { Badge, EmptyState } from "../../components/ui";
import { formatDay, formatTimeRange, groupByDay, isLive, isPast } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { roomPath, useEventData } from "../schedule/eventData";

/** Rooms as cards. This is the primary view when there is no floor plan. */
export function RoomList() {
  const { event, rooms, sessions } = useEventData();
  const now = useNow();

  if (rooms.length === 0) return <EmptyState>No rooms have been added yet.</EmptyState>;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rooms.map((room) => {
        const own = sessions.filter((s) => s.room_id === room.id);
        return (
          <article key={room.id} className="card flex flex-col gap-2">
            <header className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Badge>{room.code}</Badge>
                <h2 className="mt-1 text-lg font-semibold">
                  <Link to={roomPath(event.slug, room.code)} className="hover:underline">
                    {room.name}
                  </Link>
                </h2>
                {room.location_text && (
                  <p className="text-sm text-slate-600">📍 {room.location_text}</p>
                )}
              </div>
              <FavoriteButton target={{ room_id: room.id }} name={room.name} />
            </header>

            {own.length === 0 ? (
              <p className="text-sm text-slate-500">No sessions scheduled.</p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {groupByDay(own, event.timezone).map(([day, items]) => (
                  <section key={day}>
                    <h3 className="text-xs font-semibold text-slate-500 uppercase">
                      {formatDay(day)}
                    </h3>
                    <ul className="divide-y divide-slate-100">
                      {items.map((session) => (
                        <li
                          key={session.id}
                          className={`flex items-start gap-2 py-1.5 text-sm ${
                            isPast(session, now) ? "opacity-60" : ""
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-slate-500">
                              {formatTimeRange(session.starts_at, session.ends_at, event.timezone)}{" "}
                              {isLive(session, now) && <Badge tone="green">Live</Badge>}
                            </p>
                            <p className="font-medium">{session.title}</p>
                          </div>
                          <FavoriteButton
                            target={{ session_id: session.id }}
                            name={session.title}
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

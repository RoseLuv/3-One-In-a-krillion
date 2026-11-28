import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { useEvent, useRooms, useSessions } from "../api/public";
import { ErrorNote, Loading } from "../components/ui";
import { EventDataContext } from "../features/schedule/eventData";
import { formatDateRange } from "../lib/time";

/** Shared header, tabs and data for /e/:slug/*. */
export function EventPage() {
  const { slug = "" } = useParams();
  const event = useEvent(slug);
  const rooms = useRooms(slug);
  const sessions = useSessions(slug);
  const error = event.error ?? rooms.error ?? sessions.error;

  if (!event.data || !rooms.data || !sessions.data) {
    return (
      <main className="mx-auto max-w-3xl p-4">
        {error ? <ErrorNote error={error} /> : <Loading />}
        <Link to="/" className="text-sm text-indigo-700 hover:underline">
          All events
        </Link>
      </main>
    );
  }

  const tabs = [
    // The Map tab exists only when a real, built floor plan does.
    ...(event.data.has_map ? [["map", "Map"]] : []),
    ["schedule", "Schedule"],
    ["rooms", "Rooms"],
    ["favorites", "My favorites"],
  ];

  return (
    <EventDataContext value={{ event: event.data, rooms: rooms.data, sessions: sessions.data }}>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 pt-3">
          <Link to="/" className="text-xs text-slate-500 hover:underline">
            ← All events
          </Link>
          <h1 className="text-2xl font-bold">{event.data.name}</h1>
          <p className="text-sm text-slate-600">
            {[
              formatDateRange(event.data.starts_on, event.data.ends_on),
              event.data.venue_name,
              event.data.venue_address,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-xs text-slate-500">Times are shown in {event.data.timezone}.</p>
          <nav className="mt-2 flex gap-1 overflow-x-auto">
            {tabs.map(([path, label]) => (
              <NavLink
                key={path}
                to={`/e/${slug}/${path}`}
                className={({ isActive }) =>
                  `border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${
                    isActive
                      ? "border-indigo-600 text-indigo-700"
                      : "border-transparent text-slate-600 hover:text-slate-900"
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4">
        {error && <p className="mb-3 text-sm text-amber-800">Could not refresh. Retrying…</p>}
        <Outlet />
      </main>
    </EventDataContext>
  );
}

import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { useEvent, useRooms, useSessions } from "../api/public";
import { CalendarIcon, GridIcon, HeartIcon, MapIcon } from "../components/icons";
import { ErrorNote, Loading } from "../components/ui";
import { EventDataContext } from "../features/schedule/eventData";

/** Shared navigation and data for /e/:slug/*. Each screen draws its own header. */
export function EventPage() {
  const { slug = "" } = useParams();
  const event = useEvent(slug);
  const rooms = useRooms(slug);
  const sessions = useSessions(slug);
  const error = event.error ?? rooms.error ?? sessions.error;

  if (!event.data || !rooms.data || !sessions.data) {
    return (
      <main className="mx-auto max-w-3xl space-y-3 p-4">
        {error ? <ErrorNote error={error} /> : <Loading />}
        <Link to="/" className="btn-outline">
          All events
        </Link>
      </main>
    );
  }

  const tabs = [
    // The Map tab exists only when a real, built floor plan does.
    ...(event.data.has_map ? [{ path: "map", label: "Map", Icon: MapIcon }] : []),
    { path: "schedule", label: "Schedule", Icon: CalendarIcon },
    { path: "rooms", label: "Rooms", Icon: GridIcon },
    { path: "favorites", label: "Favorites", Icon: HeartIcon },
  ];

  return (
    <EventDataContext value={{ event: event.data, rooms: rooms.data, sessions: sessions.data }}>
      {/* Bottom bar on phones; on wider screens it sits at the top. */}
      <nav
        aria-label="Event"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:bottom-auto md:border-t-0 md:border-b"
      >
        <div className="mx-auto flex max-w-md gap-1 px-2 py-1.5">
          {tabs.map(({ path, label, Icon }) => (
            <NavLink
              key={path}
              to={`/e/${slug}/${path}`}
              className={({ isActive }) =>
                `flex min-h-[54px] flex-1 flex-col items-center justify-center gap-1 rounded-[14px] text-[11px] ${
                  isActive
                    ? "bg-magenta-tint font-bold text-magenta"
                    : "font-semibold text-muted hover:text-ink"
                }`
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
      <main className="pb-24 md:pb-8">
        {error && (
          <p role="status" className="bg-amber-50 px-5 py-2 text-sm text-amber-900">
            Could not refresh. Retrying…
          </p>
        )}
        <Outlet />
      </main>
    </EventDataContext>
  );
}

import { useState } from "react";
import { Link, NavLink, Outlet, useMatch, useParams } from "react-router-dom";
import { useEvent, useRooms, useSessions } from "../api/public";
import type { EventDetail } from "../api/types";
import { CalendarIcon, GridIcon, HeartIcon, MapIcon, ShareIcon } from "../components/icons";
import { ErrorNote, Loading } from "../components/ui";
import { EventDataContext } from "../features/schedule/eventData";
import { formatDateRange, zoneAbbreviation } from "../lib/time";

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

function EventHeader({ event, compact }: { event: EventDetail; compact: boolean }) {
  const eyebrow = [formatDateRange(event.starts_on, event.ends_on), event.venue_name]
    .filter(Boolean)
    .join(" · ");
  const zone = zoneAbbreviation(
    event.starts_on ? `${event.starts_on}T12:00:00Z` : new Date(),
    event.timezone,
  );
  return (
    <header className="on-plum bg-plum-900 text-white">
      <div className={`mx-auto max-w-7xl px-5 ${compact ? "py-2" : "pt-2 pb-4"}`}>
        {!compact && (
          <Link to="/" className="inline-flex min-h-11 items-center text-xs text-on-dark-muted">
            All events
          </Link>
        )}
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            {!compact && eyebrow && <p className="eyebrow text-pink-on-dark">{eyebrow}</p>}
            <h1 className={compact ? "section-title" : "screen-title"}>{event.name}</h1>
            <p className="text-[13px] text-on-dark-muted">
              {!compact && event.venue_address && `${event.venue_address} · `}
              times shown in {zone} (event time)
            </p>
          </div>
          <ShareButton event={event} />
        </div>
      </div>
    </header>
  );
}

/** Shared header, navigation and data for /e/:slug/*. */
export function EventPage() {
  const { slug = "" } = useParams();
  const event = useEvent(slug);
  const rooms = useRooms(slug);
  const sessions = useSessions(slug);
  const error = event.error ?? rooms.error ?? sessions.error;
  const onMap = useMatch("/e/:slug/map") !== null;
  // The room page draws its own header.
  const onRoom = useMatch("/e/:slug/rooms/:code") !== null;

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
      {/* Bottom bar on phones; on wider screens it sits under the header. */}
      <div className="flex min-h-dvh flex-col">
        {!onRoom && <EventHeader event={event.data} compact={onMap} />}
        <nav
          aria-label="Event"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:order-none md:border-t-0 md:border-b"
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
        <main
          className={`w-full pb-24 md:pb-8 ${onRoom ? "" : "mx-auto max-w-7xl px-5 pt-4"}`}
        >
          {error && (
            <p role="status" className="mb-3 text-sm text-amber-800">
              Could not refresh. Retrying…
            </p>
          )}
          <Outlet />
        </main>
      </div>
    </EventDataContext>
  );
}

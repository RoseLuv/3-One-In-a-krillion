import { Link, NavLink, Outlet, useLocation, useParams } from "react-router-dom";
import { useEvent, useMaterials, useRooms, useSessions, useSpeakers } from "../api/public";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import {
  ArrowLeftIcon,
  CalendarIcon,
  GridIcon,
  HeartIcon,
  HomeIcon,
  MapIcon,
} from "../components/icons";
import { ErrorNote, Loading } from "../components/ui";
import { EventDataContext } from "../features/schedule/eventData";
import { useI18n } from "../lib/i18n";
import { eventUrl, usePageMeta } from "../lib/pageMeta";
import { formatDateRange } from "../lib/time";
import { useOfflineView } from "../api/offlineCache";

/** Shared navigation and data for /e/:slug/*. Each screen draws its own header. */
export function EventPage() {
  const { slug = "" } = useParams();
  const event = useEvent(slug);
  const rooms = useRooms(slug);
  const sessions = useSessions(slug);
  // Extras: the event is usable without them, so they never hold the page back.
  const materials = useMaterials(slug);
  const speakers = useSpeakers(slug);
  const { pathname } = useLocation();
  const { t } = useI18n();
  const error = event.error ?? rooms.error ?? sessions.error;
  const offline = useOfflineView();

  // Every screen under /e/:slug is named here, so the tab title never goes stale.
  const section = pathname.split("/")[3] ?? "";
  const roomCode = section === "rooms" ? decodeURIComponent(pathname.split("/")[4] ?? "") : "";
  const room = rooms.data?.find((r) => r.code === roomCode);
  const sessionId = section === "sessions" ? pathname.split("/")[4] : "";
  const session = sessions.data?.find((s) => String(s.id) === sessionId);
  const sectionNames: Record<string, string> = {
    "": t("nav.home"),
    map: t("map.title"),
    rooms: t("nav.rooms"),
    favorites: t("fav.title"),
    materials: t("materials.title"),
  };
  const label = room?.name ?? session?.title ?? sectionNames[section] ?? t("nav.schedule");
  const eventName = event.data?.name ?? "";
  const description =
    event.data?.description ||
    [eventName, formatDateRange(event.data?.starts_on ?? null, event.data?.ends_on ?? null)]
      .filter(Boolean)
      .join(" · ");
  const jsonLd =
    event.data === undefined
      ? undefined
      : {
          "@context": "https://schema.org",
          "@type": "Event",
          name: event.data.name,
          description: event.data.description || undefined,
          startDate: event.data.starts_on || undefined,
          endDate: event.data.ends_on || undefined,
          timeZone: event.data.timezone,
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          eventStatus: "https://schema.org/EventScheduled",
          url: eventUrl(slug),
          location: {
            "@type": "Place",
            name: event.data.venue_name || event.data.name,
            address: event.data.venue_address || undefined,
          },
        };

  usePageMeta({
    // While the event loads, the plain site title is better than a half-built one.
    title: eventName ? `${label} · ${eventName}` : t("common.loading"),
    description: description || undefined,
    url: eventUrl(slug),
    noIndex: !event.data,
    jsonLd,
  });

  if (!event.data || !rooms.data || !sessions.data) {
    return (
      <main className="mx-auto max-w-3xl space-y-3 p-4">
        {error ? <ErrorNote error={error} /> : <Loading label={t("common.loading")} />}
        <Link to="/" className="btn-outline">
          {t("common.allEvents")}
        </Link>
      </main>
    );
  }

  // `mobileHidden` keeps the phone bar to four items; Rooms is then reached from the map.
  const tabs = [
    { path: "", label: t("nav.home"), Icon: HomeIcon },
    { path: "schedule", label: t("nav.schedule"), Icon: CalendarIcon },
    // The Map tab exists only when a real, built floor plan does.
    ...(event.data.has_map ? [{ path: "map", label: t("nav.map"), Icon: MapIcon }] : []),
    { path: "rooms", label: t("nav.rooms"), Icon: GridIcon, mobileHidden: event.data.has_map },
    { path: "favorites", label: t("nav.saved"), Icon: HeartIcon },
  ];

  return (
    <EventDataContext
      value={{
        event: event.data,
        rooms: rooms.data,
        sessions: sessions.data,
        materials: materials.data ?? [],
        speakers: speakers.data ?? [],
      }}
    >
      <div className="md:flex md:min-h-dvh">
        {/* A floating bar on phones; a sidebar on the left on wider screens. */}
        <nav
          aria-label={t("nav.event")}
          className="on-plum fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-[22px] bg-plum-900 text-white shadow-[0_14px_34px_rgba(42,11,51,.35)] md:sticky md:inset-auto md:top-0 md:mx-0 md:h-dvh md:w-56 md:max-w-none md:shrink-0 md:self-start md:overflow-y-auto md:rounded-none md:shadow-none"
        >
          <div className="hidden space-y-2 border-b border-plum-line px-5 pt-3 pb-4 md:block">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-on-dark-muted hover:text-white"
            >
              <ArrowLeftIcon className="size-4" />
              {t("common.allEvents")}
            </Link>
            <p className="section-title">{event.data.name}</p>
            <LanguageSwitcher />
          </div>
          <div className="flex gap-1 p-2 md:flex-col md:p-3">
            {tabs.map(({ path, label: tabLabel, Icon, ...tab }) => (
              <NavLink
                key={path}
                to={path ? `/e/${slug}/${path}` : `/e/${slug}`}
                end={path === ""}
                className={({ isActive }) =>
                  `min-h-[54px] flex-1 flex-col items-center justify-center gap-1 rounded-[16px] text-[11px] transition-all duration-200 active:scale-95 md:flex md:min-h-12 md:flex-none md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm ${
                    "mobileHidden" in tab && tab.mobileHidden ? "hidden" : "flex"
                  } ${
                    isActive
                      ? "bg-magenta font-bold text-white shadow-magenta"
                      : "font-semibold text-on-dark-muted hover:bg-plum-800 hover:text-white"
                  }`
                }
              >
                <Icon className="size-5" />
                {tabLabel}
              </NavLink>
            ))}
          </div>
        </nav>
        {/* The map is sized to the screen, so it needs no room to scroll past the bar. */}
        <main className={`min-w-0 flex-1 pb-28 ${section === "map" ? "md:pb-0" : "md:pb-8"}`}>
          {offline && (
            <p role="status" className="bg-amber-50 px-5 py-2 text-sm text-amber-900">
              {t("common.offline")}
            </p>
          )}
          {error && !offline && (
            <p role="status" className="bg-amber-50 px-5 py-2 text-sm text-amber-900">
              {t("common.refreshFailed")}
            </p>
          )}
          <Outlet />
        </main>
      </div>
    </EventDataContext>
  );
}

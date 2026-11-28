import { Link, useParams } from "react-router-dom";
import type { Speaker } from "../../api/types";
import { AppHeader } from "../../components/AppHeader";
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  HeartIcon,
  NavigationIcon,
  PinIcon,
} from "../../components/icons";
import { Badge, EmptyState } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { speakerKey } from "../../lib/speakers";
import { dayKey, formatDay, formatTimeRange, isLive, zoneAbbreviation } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { useFavorites } from "../favorites/useFavorites";
import { askForNotificationsOnce } from "../notify/permission";
import { MaterialList } from "../materials/MaterialList";
import { roomPath, useEventData, wayPath } from "./eventData";
import { CalendarLinks } from "./SessionCard";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase())
    .join("");

/** A speaker with a profile opens to show it; without one, only the name is shown. */
function SpeakerRow({ name, profile }: { name: string; profile: Speaker | undefined }) {
  const { t } = useI18n();
  const avatar = profile?.photo_url ? (
    <img
      src={profile.photo_url}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      className="size-12 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="flex size-12 shrink-0 items-center justify-center rounded-full bg-violet text-sm font-bold text-white"
    >
      {initials(name)}
    </span>
  );
  const heading = (
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-semibold">{name}</span>
      {profile?.headline && (
        <span className="block text-[12.5px] text-muted">{profile.headline}</span>
      )}
    </span>
  );

  if (!profile?.bio && !profile?.link_url) {
    return (
      <li className="card flex items-center gap-3">
        {avatar}
        {heading}
      </li>
    );
  }
  return (
    <li className="card">
      <details>
        <summary className="flex items-center gap-3">
          {avatar}
          {heading}
          <span className="shrink-0 text-xs font-semibold text-violet-700">
            {t("today.details")}
          </span>
        </summary>
        <div className="space-y-2 pt-3">
          {profile.bio && (
            <p className="text-[13px] leading-normal whitespace-pre-line">{profile.bio}</p>
          )}
          {profile.link_url && (
            <a
              href={profile.link_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-violet-700 hover:underline"
            >
              {t("speaker.link", { name })}
            </a>
          )}
        </div>
      </details>
    </li>
  );
}

export function SessionPage() {
  const { id } = useParams();
  const { event, rooms, sessions, materials, speakers } = useEventData();
  const { sessionIds, toggle } = useFavorites();
  const now = useNow();
  const { t } = useI18n();
  const session = sessions.find((s) => String(s.id) === id);
  const back = (
    <Link
      to={`/e/${event.slug}/schedule`}
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-violet-700"
    >
      <ArrowLeftIcon className="size-4" />
      {t("nav.schedule")}
    </Link>
  );

  if (!session) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-4">
        {back}
        <EmptyState>{t("session.missing")}</EmptyState>
      </div>
    );
  }

  const room = rooms.find((r) => r.id === session.room_id);
  const saved = sessionIds.has(session.id);
  const own = materials.filter((m) => m.session_id === session.id);
  const profiles = new Map(speakers.map((s) => [speakerKey(s.name), s]));
  const day = formatDay(dayKey(session.starts_at, event.timezone));
  const time = formatTimeRange(
    session.starts_at,
    session.ends_at,
    event.timezone,
    t("schedule.endTimeTba"),
  );

  return (
    <>
      <AppHeader
        back={{ to: `/e/${event.slug}/schedule`, label: t("nav.schedule") }}
        eyebrow={`${day} · ${time}`}
        title={session.title}
        meta={t("schedule.timesIn", {
          zone: zoneAbbreviation(session.starts_at, event.timezone),
        })}
      />
      <div className="mx-auto max-w-3xl space-y-4 px-5 pt-3">
        {(isLive(session, now) || session.track) && (
          <div className="flex flex-wrap items-center gap-2">
            {isLive(session, now) && <Badge tone="live">{t("common.liveNow")}</Badge>}
            {session.track && <span className="chip chip-track">{session.track}</span>}
          </div>
        )}
        <div className={`card relative flex items-center gap-3 ${room ? "card-link" : ""}`}>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-magenta-tint text-magenta-700">
            <PinIcon />
          </span>
          <p className="min-w-0 flex-1 text-sm font-semibold">
            {room ? (
              <Link to={roomPath(event.slug, room.code)} className="stretched">
                {room.code} · {room.name}
              </Link>
            ) : (
              session.room_label_raw || t("schedule.roomTba")
            )}
            {room?.location_text && (
              <span className="block text-[12.5px] font-normal text-muted">
                {room.location_text}
              </span>
            )}
          </p>
          {room && <ChevronRightIcon className="size-5 shrink-0 text-muted" />}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <button
            aria-pressed={saved}
            disabled={toggle.isPending}
            className={`${saved ? "btn-primary" : "btn-outline"} min-h-12`}
            onClick={() => {
              if (!saved) askForNotificationsOnce();
              toggle.mutate({ target: { session_id: session.id }, on: !saved });
            }}
          >
            <HeartIcon className={`size-5 ${saved ? "fill-current" : ""}`} />
            {saved ? t("session.saved") : t("session.save")}
          </button>
          {room && (
            <Link
              to={event.has_map ? wayPath(event.slug, room.code) : roomPath(event.slug, room.code)}
              className="btn-dark min-h-12"
            >
              <NavigationIcon className="size-4" />
              {event.has_map ? t("common.showOnMap") : t("common.viewRoom")}
            </Link>
          )}
        </div>
        {session.description && (
          <p className="text-sm leading-relaxed whitespace-pre-line">{session.description}</p>
        )}
        <CalendarLinks session={session} room={room} />
        {session.speakers.length > 0 && (
          <section className="space-y-2">
            <h2 className="section-title">{t("session.speakers")}</h2>
            <ul className="space-y-2">
              {session.speakers.map((name, index) => (
                <SpeakerRow
                  key={`${index}-${name}`}
                  name={name}
                  profile={profiles.get(speakerKey(name))}
                />
              ))}
            </ul>
          </section>
        )}
        {own.length > 0 && (
          <section className="space-y-2">
            <h2 className="section-title">{t("materials.session")}</h2>
            <MaterialList materials={own} />
          </section>
        )}
      </div>
    </>
  );
}

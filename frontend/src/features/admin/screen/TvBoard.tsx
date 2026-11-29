import type { ReactNode } from "react";
import { useRooms, useSessions } from "../../../api/public";
import type { EventDetail, Room, Session } from "../../../api/types";
import { PinIcon } from "../../../components/icons";
import { qrUrl } from "../../../components/QrCode";
import { ErrorNote, Loading } from "../../../components/ui";
import { useI18n } from "../../../lib/i18n";
import { eventUrl } from "../../../lib/pageMeta";
import {
  dayKey,
  formatDay,
  formatDuration,
  formatTime,
  formatTimeRange,
  isLive,
  zoneAbbreviation,
} from "../../../lib/time";
import { useNow } from "../../../lib/useNow";
import { homeState } from "../../home/phase";

// Nobody can scroll a TV, so each list is cut to what fits on one screen.
const MAX_LIVE = 3;
const MAX_NEXT = 3;

function SessionRow({
  session,
  rooms,
  zone,
  note,
  live = false,
}: {
  session: Session;
  rooms: Room[];
  zone: string;
  /** Shown at the end of the line, such as a countdown. */
  note?: string;
  live?: boolean;
}) {
  const { t } = useI18n();
  const room =
    rooms.find((r) => r.id === session.room_id)?.name ??
    (session.room_label_raw || t("schedule.roomTba"));

  return (
    <li
      className={`rounded-[0.6em] px-[0.9em] py-[0.55em] ${
        live ? "bg-white text-ink" : "bg-plum-800 text-white"
      }`}
    >
      <div
        className={`flex items-baseline justify-between gap-[1em] text-[0.75em] font-bold ${
          live ? "text-magenta-700" : "text-pink-on-dark"
        }`}
      >
        <p>{formatTimeRange(session.starts_at, session.ends_at, zone, t("schedule.endTba"))}</p>
        {note && <p>{note}</p>}
      </div>
      <h3 className="line-clamp-2 font-display text-[1.25em] leading-[1.15] font-extrabold">
        {session.title}
      </h3>
      <p
        className={`flex items-center gap-[0.35em] text-[0.8em] ${
          live ? "text-muted" : "text-on-dark-muted"
        }`}
      >
        <PinIcon className="size-[1em] shrink-0" />
        <span className="truncate">{[room, session.speakers.join(", ")].filter(Boolean).join(" · ")}</span>
      </p>
    </li>
  );
}

function Section({ title, hidden, children }: { title: string; hidden: number; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <section className="space-y-[0.45em]">
      <h2 className="flex items-baseline justify-between gap-[1em] text-[0.8em] font-bold tracking-[0.08em] text-pink-on-dark uppercase">
        {title}
        {hidden > 0 && (
          <span className="text-on-dark-muted">{t("screen.more", { count: hidden })}</span>
        )}
      </h2>
      <ul className="space-y-[0.45em]">{children}</ul>
    </section>
  );
}

/** What is on now and next. */
function Agenda({ event, now }: { event: EventDetail; now: Date }) {
  const sessions = useSessions(event.slug);
  const rooms = useRooms(event.slug);
  const { t } = useI18n();
  const zone = event.timezone;

  if (!sessions.data || !rooms.data) {
    const error = sessions.error ?? rooms.error;
    return error ? <ErrorNote error={error} /> : <Loading label={t("common.loading")} />;
  }

  const { phase } = homeState(event, sessions.data, now);
  if (phase === "after") {
    return <p className="font-display text-[2em] font-extrabold">{t("today.thanks")}</p>;
  }

  const live = sessions.data.filter((s) => isLive(s, now));
  const upcoming = sessions.data.filter((s) => Date.parse(s.starts_at) > now.getTime());
  const today = dayKey(now, zone);
  /** A countdown for later today, otherwise the day it starts. */
  const when = (session: Session) => {
    const day = dayKey(session.starts_at, zone);
    if (day !== today) return formatDay(day);
    const minutes = Math.ceil((Date.parse(session.starts_at) - now.getTime()) / 60_000);
    return t("nowNext.startsIn", { time: formatDuration(minutes) });
  };

  return (
    <div className="space-y-[1em]">
      {phase === "before" && event.description && (
        <p className="line-clamp-3 text-[0.9em] text-on-dark-muted">{event.description}</p>
      )}
      {sessions.data.length === 0 && <p>{t("schedule.notPublished")}</p>}
      {live.length > 0 && (
        <Section title={t("schedule.happeningNow")} hidden={live.length - MAX_LIVE}>
          {live.slice(0, MAX_LIVE).map((session) => (
            <SessionRow key={session.id} session={session} rooms={rooms.data} zone={zone} live />
          ))}
        </Section>
      )}
      {/* Between sessions, say so rather than leave a gap people have to interpret. */}
      {phase === "during" && live.length === 0 && (
        <p className="text-on-dark-muted">{t("schedule.nothingNow")}</p>
      )}
      {upcoming.length > 0 && (
        <Section title={t("screen.upNext")} hidden={0}>
          {upcoming.slice(0, MAX_NEXT).map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              rooms={rooms.data}
              zone={zone}
              note={when(session)}
            />
          ))}
        </Section>
      )}
    </div>
  );
}

/** The picture people see on the TV: the event on one side, its QR code on the other. */
export function TvBoard({ event }: { event: EventDetail }) {
  const now = useNow(10_000);
  const { t } = useI18n();
  const url = eventUrl(event.slug);

  return (
    // Everything is sized in em from this one value, so it scales with the screen.
    <div className="flex min-h-0 flex-1 flex-col gap-[1em] p-[1.5em] text-[max(14px,min(1.6vw,2.6vh))]">
      <header className="flex items-start justify-between gap-[1.5em]">
        <div className="min-w-0">
          <p className="text-[0.8em] font-bold tracking-[0.08em] text-pink-on-dark uppercase">
            {t("screen.welcome")}
          </p>
          <h1 className="line-clamp-2 font-display text-[2.2em] leading-[1.05] font-extrabold break-words">
            {event.name}
          </h1>
          {event.venue_name && <p className="text-on-dark-muted">{event.venue_name}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-[2.2em] leading-[1.05] font-extrabold tabular-nums">
            {formatTime(now, event.timezone)}
          </p>
          <p className="text-[0.8em] text-on-dark-muted">
            {formatDay(dayKey(now, event.timezone))} · {zoneAbbreviation(now, event.timezone)}
          </p>
        </div>
      </header>

      {/* Side by side on a TV; stacked on a screen turned upright. */}
      <div className="grid min-h-0 flex-1 items-start gap-[1.5em] landscape:grid-cols-[minmax(0,1fr)_auto]">
        <div className="max-h-full min-h-0 overflow-hidden">
          <Agenda event={event} now={now} />
        </div>
        <aside className="w-[15em] justify-self-center rounded-[0.9em] bg-white p-[1em] text-center text-ink">
          <img src={qrUrl(url, 10)} alt={t("qr.title")} className="aspect-square w-full" />
          <p className="mt-[0.5em] font-display text-[1.2em] leading-tight font-extrabold">
            {t("screen.scan")}
          </p>
          <p className="text-[0.75em] text-muted">
            {event.has_map ? t("screen.scanMap") : t("screen.scanRooms")}
          </p>
          {/* For anyone who cannot scan. */}
          <p className="mt-[0.6em] text-[0.6em] break-all text-muted">{url}</p>
        </aside>
      </div>
    </div>
  );
}

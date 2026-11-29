import type { ReactNode } from "react";
import { useRooms, useSessions } from "../../../api/public";
import type { EventDetail, Room, Session } from "../../../api/types";
import { PinIcon } from "../../../components/icons";
import { ErrorNote, Loading } from "../../../components/ui";
import { useI18n } from "../../../lib/i18n";
import { eventUrl } from "../../../lib/pageMeta";
import { qrUrl } from "../../../lib/qr";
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
const MAX_CURRENT = 4; // shared by the live sessions and those with no known end
const MAX_NEXT_SLOTS = 2; // start times shown under "Up next"
const MAX_NEXT = 4; // sessions shown under "Up next", over all its start times

/** Parallel sessions sit side by side, as many columns as the screen fits. */
const PARALLEL_GRID = "grid grid-cols-[repeat(auto-fill,minmax(14em,1fr))] gap-[0.45em]";

/** Upcoming sessions grouped by start time; sessions that start together run in parallel. */
function startSlots(upcoming: Session[]): Session[][] {
  const slots: Session[][] = [];
  for (const session of upcoming) {
    const last = slots[slots.length - 1];
    if (last && last[0].starts_at === session.starts_at) last.push(session);
    else slots.push([session]);
  }
  return slots;
}

const sameRoom = (a: Session, b: Session) =>
  a.room_id !== null
    ? a.room_id === b.room_id
    : a.room_label_raw !== "" && b.room_id === null && a.room_label_raw === b.room_label_raw;

/**
 * Today's sessions that have started and have no end time, newest first. They may or
 * may not still be running, so each is listed until another one starts in its room.
 */
function startedWithoutEnd(sessions: Session[], now: Date, zone: string): Session[] {
  const hasStarted = (s: Session) => Date.parse(s.starts_at) <= now.getTime();
  const today = dayKey(now, zone);
  return sessions
    .filter((s) => !s.ends_at && hasStarted(s) && dayKey(s.starts_at, zone) === today)
    .filter(
      (s) =>
        !sessions.some(
          (other) =>
            sameRoom(s, other) &&
            hasStarted(other) &&
            Date.parse(other.starts_at) > Date.parse(s.starts_at),
        ),
    )
    .reverse();
}

type Tone = "live" | "started" | "next";

const TONES: Record<Tone, { box: string; time: string; place: string }> = {
  live: { box: "bg-white text-ink", time: "text-magenta-700", place: "text-muted" },
  started: {
    box: "border border-pink-on-dark bg-plum-800 text-white",
    time: "text-pink-on-dark",
    place: "text-on-dark-muted",
  },
  next: {
    box: "bg-plum-800 text-white",
    time: "text-pink-on-dark",
    place: "text-on-dark-muted",
  },
};

function SessionRow({
  session,
  rooms,
  zone,
  note,
  tone,
}: {
  session: Session;
  rooms: Room[];
  zone: string;
  /** Shown at the end of the line, such as a countdown. */
  note?: string;
  tone: Tone;
}) {
  const { t } = useI18n();
  const style = TONES[tone];
  const time =
    tone === "started"
      ? t("screen.startedAt", { time: formatTime(session.starts_at, zone) })
      : formatTimeRange(session.starts_at, session.ends_at, zone, t("schedule.endTba"));
  const room =
    rooms.find((r) => r.id === session.room_id)?.name ??
    (session.room_label_raw || t("schedule.roomTba"));

  return (
    <li className={`rounded-[0.6em] px-[0.9em] py-[0.55em] ${style.box}`}>
      <div
        className={`flex items-baseline justify-between gap-[1em] text-[0.75em] font-bold ${style.time}`}
      >
        <p>{time}</p>
        {note && <p>{note}</p>}
      </div>
      <h3 className="line-clamp-2 font-display text-[1.25em] leading-[1.15] font-extrabold">
        {session.title}
      </h3>
      <p className={`flex items-center gap-[0.35em] text-[0.8em] ${style.place}`}>
        <PinIcon className="size-[1em] shrink-0" />
        <span className="truncate">{[room, session.speakers.join(", ")].filter(Boolean).join(" · ")}</span>
      </p>
    </li>
  );
}

function Section({
  title,
  hidden,
  parallel = 0,
  children,
}: {
  title: string;
  hidden: number;
  /** How many sessions run at once; from 2 up they are laid out side by side. */
  parallel?: number;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <section className="space-y-[0.45em]">
      <h2 className="flex items-baseline justify-between gap-[1em] text-[0.8em] font-bold tracking-[0.08em] text-pink-on-dark uppercase">
        <span>
          {title}
          {parallel > 1 && (
            <span className="ml-[0.6em] rounded-full bg-pink-on-dark px-[0.6em] py-[0.1em] text-plum-900">
              {t("screen.parallel", { count: parallel })}
            </span>
          )}
        </span>
        {hidden > 0 && (
          <span className="text-on-dark-muted">{t("screen.more", { count: hidden })}</span>
        )}
      </h2>
      <ul className={parallel > 1 ? PARALLEL_GRID : "space-y-[0.45em]"}>{children}</ul>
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
  const started = startedWithoutEnd(sessions.data, now, zone);
  const upcoming = sessions.data.filter((s) => Date.parse(s.starts_at) > now.getTime());

  const shownLive = live.slice(0, MAX_CURRENT);
  const shownStarted = started.slice(0, MAX_CURRENT - shownLive.length);
  // Counted once, in the heading of the last of the two lists that is on screen.
  const hiddenCurrent = live.length + started.length - shownLive.length - shownStarted.length;

  const today = dayKey(now, zone);
  const isToday = (session: Session) => dayKey(session.starts_at, zone) === today;
  const timeUntil = (session: Session) =>
    formatDuration(Math.ceil((Date.parse(session.starts_at) - now.getTime()) / 60_000));
  /** A countdown for later today, otherwise the day it starts. */
  const when = (session: Session) =>
    isToday(session)
      ? t("nowNext.startsIn", { time: timeUntil(session) })
      : formatDay(dayKey(session.starts_at, zone));
  const inBreak = phase === "during" && live.length === 0 && started.length === 0;

  // The next start times. The first always shows (cut to fit); a later one only if all
  // of its parallel sessions fit, so a row never shows part of what runs at that time.
  const nextSlots: Session[][] = [];
  const nextShown: number[] = [];
  let room = MAX_NEXT;
  for (const slot of startSlots(upcoming).slice(0, MAX_NEXT_SLOTS)) {
    if (nextSlots.length > 0 && slot.length > room) break;
    const shown = Math.min(slot.length, room);
    nextSlots.push(slot);
    nextShown.push(shown);
    room -= shown;
  }

  return (
    <div className="space-y-[1em]">
      {phase === "before" && event.description && (
        <p className="line-clamp-3 text-[0.9em] text-on-dark-muted">{event.description}</p>
      )}
      {sessions.data.length === 0 && <p>{t("schedule.notPublished")}</p>}
      {shownLive.length > 0 && (
        <Section
          title={t("schedule.happeningNow")}
          hidden={shownStarted.length > 0 ? 0 : hiddenCurrent}
          parallel={live.length}
        >
          {shownLive.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              rooms={rooms.data}
              zone={zone}
              tone="live"
            />
          ))}
        </Section>
      )}
      {shownStarted.length > 0 && (
        <Section title={t("screen.startedEarlier")} hidden={hiddenCurrent}>
          {shownStarted.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              rooms={rooms.data}
              zone={zone}
              tone="started"
            />
          ))}
        </Section>
      )}
      {/* In a break, say how long the wait is. */}
      {inBreak && upcoming[0] && isToday(upcoming[0]) && (
        <p className="font-display text-[1.6em] leading-tight font-extrabold">
          {t("screen.nextStartsIn", { time: timeUntil(upcoming[0]) })}
        </p>
      )}
      {/* One block per start time, so sessions that run in parallel are seen together. */}
      {nextSlots.map((slot, i) => (
        <Section
          key={slot[0].starts_at}
          title={`${i === 0 ? t("screen.upNext") : formatTime(slot[0].starts_at, zone)} · ${when(slot[0])}`}
          hidden={slot.length - nextShown[i]}
          parallel={slot.length}
        >
          {slot.slice(0, nextShown[i]).map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              rooms={rooms.data}
              zone={zone}
              tone="next"
            />
          ))}
        </Section>
      ))}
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
            {event.has_map ? t("screen.scanMap") : t("screen.scanRooms")}
          </p>
          <p className="text-[0.75em] text-muted">{t("screen.onPhone")}</p>
          {/* For anyone who cannot scan. */}
          <p className="mt-[0.6em] text-[0.6em] break-all text-muted">{url}</p>
        </aside>
      </div>
    </div>
  );
}

import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { ArrowLeftIcon, CheckIcon, NavigationIcon, PinIcon } from "../../components/icons";
import { EmptyState, ErrorNote } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { useDone } from "../../lib/readiness";
import {
  dayKey,
  formatDay,
  formatShortRange,
  formatTime,
  isLive,
  minutesIntoDay,
  zoneAbbreviation,
} from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { useFavorites } from "../favorites/useFavorites";
import { MaterialList } from "../materials/MaterialList";
import { roomPath, sessionPath, useEventData, wayPath } from "../schedule/eventData";
import { groupByStart, siblings } from "../schedule/slots";
import { MiniMap } from "./MiniMap";
import { homeState, isOver } from "./phase";

function useRoomText() {
  const { rooms } = useEventData();
  const { t } = useI18n();
  return (session: Session) =>
    rooms.find((r) => r.id === session.room_id)?.name ??
    (session.room_label_raw || t("schedule.roomTba"));
}

function TopBar({ onPlum = false, live }: { onPlum?: boolean; live?: string }) {
  const { event } = useEventData();
  const { t } = useI18n();
  return (
    <div className="space-y-1">
      <Link
        to="/"
        className={`inline-flex min-h-11 items-center gap-1.5 text-sm md:hidden ${
          onPlum ? "text-on-dark-muted" : "text-muted"
        }`}
      >
        <ArrowLeftIcon className="size-4" />
        {t("common.allEvents")}
      </Link>
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-sm font-bold tracking-[0.04em] uppercase">
          <span aria-hidden className={onPlum ? "text-pink-on-dark" : "text-magenta"}>
            »{" "}
          </span>
          {event.name}
        </p>
        {live && (
          <span className="shrink-0 rounded-full bg-magenta px-3 py-1.5 text-[11px] font-bold text-white uppercase">
            {live}
          </span>
        )}
        <div className="md:hidden">
          <LanguageSwitcher variant={onPlum ? "on-plum" : "light"} />
        </div>
      </div>
    </div>
  );
}

function Hero({ day, sessions }: { day: string; sessions: Session[] }) {
  const { event } = useEventData();
  const { t } = useI18n();
  const first = sessions[0];
  // Only claim a closing time when every session of the day has one.
  const end =
    first && sessions.every((s) => s.ends_at)
      ? new Date(Math.max(...sessions.map((s) => Date.parse(s.ends_at!))))
      : null;
  const date =
    event.starts_on && event.ends_on && event.ends_on !== event.starts_on
      ? formatShortRange(event.starts_on, event.ends_on)
      : formatDay(event.starts_on ?? day);

  return (
    <section className="relative overflow-hidden rounded-panel bg-plum-900 p-5 text-white">
      <svg
        aria-hidden
        viewBox="0 0 120 120"
        className="pointer-events-none absolute -top-8 -right-8 size-40"
      >
        <circle cx="60" cy="60" r="58" fill="#c8137a" />
        <circle
          cx="60"
          cy="60"
          r="42"
          fill="none"
          stroke="#ff8fcb"
          strokeWidth="1.5"
          strokeDasharray="2 5"
        />
      </svg>
      <div className="relative space-y-3">
        <p className="eyebrow text-pink-on-dark">{t("today.yourEvent")}</p>
        <h1 className="max-w-[75%] font-display text-[34px] leading-[1.02] font-extrabold break-words">
          {event.name}
        </h1>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 pt-1">
          <div>
            <dt className="text-[10px] font-bold text-on-dark-muted uppercase">
              {t("today.date")}
            </dt>
            <dd className="text-sm font-bold">{date}</dd>
          </div>
          {first && (
            <div>
              <dt className="text-[10px] font-bold text-on-dark-muted uppercase">
                {t("today.time")}
              </dt>
              <dd className="text-sm font-bold">
                {formatTime(first.starts_at, event.timezone)}
                {end && ` – ${formatTime(end, event.timezone)}`}{" "}
                {zoneAbbreviation(first.starts_at, event.timezone)}
              </dd>
            </div>
          )}
        </dl>
        {event.venue_name && (
          <p className="flex items-center gap-1.5 text-[13px] text-on-dark-muted">
            <PinIcon className="size-4 shrink-0" />
            {event.venue_name}
          </p>
        )}
      </div>
    </section>
  );
}

function GetReady() {
  const { event, sessions } = useEventData();
  const { sessionIds } = useFavorites();
  const { t } = useI18n();
  const now = useNow();
  const calendar = useDone(event.slug, "calendar");
  const route = useDone(event.slug, "route");
  const choices = groupByStart(sessions.filter((s) => !isOver(s, now, event.timezone))).filter(
    (slot) => slot.length > 1,
  );

  const steps = [
    ...(choices.length > 0
      ? [
          {
            label: t("today.pickSessions"),
            to: "schedule",
            done: choices.every((slot) => slot.some((s) => sessionIds.has(s.id))),
          },
        ]
      : []),
    { label: t("today.addCalendar"), to: "favorites", done: calendar },
    {
      label: event.has_map ? t("today.checkRoute") : t("today.checkRooms"),
      to: event.has_map ? "map" : "rooms",
      done: route,
    },
  ];

  return (
    <section className="space-y-2">
      <header className="flex items-baseline justify-between">
        <h2 className="section-title">{t("today.getReady")}</h2>
        <p className="text-xs font-semibold text-magenta-700">
          {steps.filter((s) => s.done).length} / {steps.length}
        </p>
      </header>
      <ol className="flex gap-2">
        {steps.map((step, index) => (
          <li key={step.to} className="flex flex-1">
            <Link
              to={`/e/${event.slug}/${step.to}`}
              className={`flex min-h-28 flex-1 flex-col justify-between gap-2 rounded-card border p-3 ${
                step.done ? "border-violet-line bg-violet-tint" : "border-line bg-white"
              }`}
            >
              <span
                aria-hidden
                className={`flex size-8 items-center justify-center rounded-full text-sm font-bold ${
                  step.done ? "bg-violet text-white" : "bg-magenta-tint text-magenta-700"
                }`}
              >
                {step.done ? <CheckIcon className="size-4" /> : index + 1}
              </span>
              <span className="text-[13px] leading-snug font-semibold">
                {step.label}
                {step.done && <span className="sr-only">, {t("today.done")}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function DayOverview({ day, sessions }: { day: string; sessions: Session[] }) {
  const { event } = useEventData();
  const { sessionIds } = useFavorites();
  const { t } = useI18n();
  const roomText = useRoomText();

  return (
    <section className="space-y-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="section-title">{t("schedule.title")}</h2>
        <Link
          to={`/e/${event.slug}/schedule`}
          className="inline-flex min-h-11 items-center text-[13px] font-semibold text-violet-700 underline"
        >
          {t("today.fullSchedule")}
        </Link>
      </header>
      <h3 className="sr-only">{formatDay(day)}</h3>
      <ol className="card divide-y divide-line-soft py-1">
        {groupByStart(sessions).map((slot) => {
          const picked = slot.filter((s) => sessionIds.has(s.id));
          const single = slot.length === 1 ? slot[0] : picked.length === 1 ? picked[0] : null;
          return (
            <li key={slot[0].id}>
              <Link
                to={single ? sessionPath(event.slug, single.id) : `/e/${event.slug}/schedule`}
                className="flex min-h-12 gap-3 py-2.5"
              >
                <span className="w-12 shrink-0 text-[13px] font-bold text-magenta-700">
                  {formatTime(slot[0].starts_at, event.timezone)}
                </span>
                {single ? (
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{single.title}</span>
                    <span className="block text-xs text-muted">
                      {roomText(single)}
                      {slot.length > 1 && ` · ${t("parallel.yourPick")}`}
                    </span>
                  </span>
                ) : (
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block text-sm font-semibold">{t("parallel.pickOne")}</span>
                    <span className="flex flex-wrap gap-1.5">
                      {slot.map((s) => (
                        <span key={s.id} className="chip chip-track">
                          {roomText(s)}
                        </span>
                      ))}
                    </span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function SharedFiles() {
  const { event, materials } = useEventData();
  const { t } = useI18n();
  return (
    <section className="space-y-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="section-title">{t("materials.title")}</h2>
        {materials.length > 0 && (
          <Link
            to={`/e/${event.slug}/materials`}
            className="inline-flex min-h-11 items-center text-[13px] font-semibold text-violet-700 underline"
          >
            {t("materials.all")} ({materials.length})
          </Link>
        )}
      </header>
      {materials.length === 0 ? (
        <p className="rounded-card border border-violet-line bg-violet-tint p-3.5 text-[13px] text-muted-2">
          {t("materials.empty")}
        </p>
      ) : (
        // The newest first: that is what people come back for.
        <MaterialList materials={materials.slice(-3).reverse()} />
      )}
    </section>
  );
}

function ProgressRing({ session, now }: { session: Session; now: Date }) {
  const { t } = useI18n();
  // Only live sessions get a ring, and a live session has a known end.
  const start = Date.parse(session.starts_at);
  const end = Date.parse(session.ends_at!);
  const done = Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
  const left = Math.ceil((end - now.getTime()) / 60_000);
  const length = 2 * Math.PI * 28;
  return (
    <div className="relative size-[72px] shrink-0">
      <svg aria-hidden viewBox="0 0 64 64" className="size-full -rotate-90">
        <circle cx="32" cy="32" r="28" fill="none" stroke="#fce4f1" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r="28"
          fill="none"
          stroke="#c8137a"
          strokeWidth="6"
          strokeDasharray={`${done * length} ${length}`}
        />
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg leading-none font-extrabold">{left}</span>
        <span className="text-[9px] leading-tight text-muted">{t("today.minLeft")}</span>
      </p>
    </div>
  );
}

function During({ now }: { now: Date }) {
  const { event, rooms, sessions } = useEventData();
  const { sessionIds, choose } = useFavorites();
  const { t } = useI18n();
  const roomText = useRoomText();

  const saved = (s: Session) => sessionIds.has(s.id);
  const live = sessions.filter((s) => isLive(s, now));
  const current = live.find(saved) ?? live[0];
  const others = live.filter((s) => s !== current);
  const nextSlot = groupByStart(sessions.filter((s) => Date.parse(s.starts_at) > +now))[0] ?? [];
  // With several to choose from and none picked, no single one is "next".
  const next = nextSlot.find(saved) ?? (nextSlot.length === 1 ? nextSlot[0] : undefined);
  const nextRoom = rooms.find((r) => r.id === next?.room_id);
  const fromRoom = rooms.find((r) => r.id === current?.room_id);
  const today = dayKey(now, event.timezone);
  const hour = minutesIntoDay(now, event.timezone) / 60;
  const greeting = hour < 12 ? "today.morning" : hour < 18 ? "today.afternoon" : "today.evening";
  const minutesToNext = nextSlot[0]
    ? Math.ceil((Date.parse(nextSlot[0].starts_at) - now.getTime()) / 60_000)
    : 0;

  const switchTo = (session: Session) =>
    choose.mutate({
      pick: session.id,
      drop: siblings(session, sessions)
        .map((s) => s.id)
        .filter((id) => sessionIds.has(id)),
    });

  // Only sessions with no known end are left: nothing can be called "now" or "next".
  if (!current && nextSlot.length === 0) {
    return (
      <>
        <h1 className="font-display text-[28px] leading-[1.08] font-extrabold">{t(greeting)}</h1>
        <DayOverview
          day={today}
          sessions={sessions.filter((s) => dayKey(s.starts_at, event.timezone) === today)}
        />
      </>
    );
  }

  return (
    <>
      <h1 className="font-display text-[28px] leading-[1.08] font-extrabold">
        {t(greeting)}
        <span className="block text-magenta">
          {t(
            current && saved(current)
              ? "today.yourSession"
              : current
                ? "today.onNow"
                : "today.between",
          )}
        </span>
      </h1>

      {current && (
        <Link to={sessionPath(event.slug, current.id)} className="card flex items-center gap-3">
          <ProgressRing session={current} now={now} />
          <span className="min-w-0 flex-1 space-y-0.5">
            <span className="block text-[11px] font-bold text-magenta-700 uppercase">
              {t("common.now")} · {formatTime(current.starts_at, event.timezone)}–
              {formatTime(current.ends_at!, event.timezone)}{" "}
              {zoneAbbreviation(now, event.timezone)}
            </span>
            <span className="block text-base leading-snug font-bold">{current.title}</span>
            <span className="flex items-center gap-1 text-[12.5px] text-muted">
              <PinIcon className="size-3.5 shrink-0" />
              {roomText(current)}
            </span>
          </span>
        </Link>
      )}

      {nextSlot.length > 0 && (
        <section className="on-plum overflow-hidden rounded-panel bg-plum-900 text-white">
          {nextRoom && (
            <div className="border-b border-plum-line px-4 pt-3 pb-2">
              <MiniMap code={nextRoom.code} from={fromRoom?.code ?? null} />
            </div>
          )}
          <div className="space-y-2 p-4">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <p className="font-bold text-pink-on-dark uppercase">
                {t("common.next")} · {formatTime(nextSlot[0].starts_at, event.timezone)}
              </p>
              <p className="text-on-dark-muted">
                {dayKey(nextSlot[0].starts_at, event.timezone) === today
                  ? t("nowNext.inMinutes", { count: minutesToNext })
                  : formatDay(dayKey(nextSlot[0].starts_at, event.timezone))}
              </p>
            </div>
            <h2 className="font-display text-xl leading-tight font-extrabold">
              {next?.title ?? t("parallel.pickOne")}
            </h2>
            {next && (
              <p className="text-[13px] text-on-dark-muted">
                {roomText(next)}
                {next.ends_at &&
                  ` · ${t("today.until", { time: formatTime(next.ends_at, event.timezone) })}`}
              </p>
            )}
            {!next ? (
              <Link to={`/e/${event.slug}/schedule`} className="btn-primary min-h-12 w-full">
                {t("today.pickSessions")}
              </Link>
            ) : (
              nextRoom && (
                <Link
                  to={
                    event.has_map
                      ? wayPath(event.slug, nextRoom.code, fromRoom?.code)
                      : roomPath(event.slug, nextRoom.code)
                  }
                  className="btn-primary min-h-12 w-full"
                >
                  <NavigationIcon className="size-4" />
                  {event.has_map ? t("today.showWay") : t("common.viewRoom")}
                </Link>
              )
            )}
          </div>
        </section>
      )}

      <ErrorNote error={choose.error} />
      {others.length > 0 && (
        <section className="space-y-2">
          <h2 className="eyebrow text-muted">{t("today.alsoNow")}</h2>
          <ul className="space-y-2">
            {others.map((session) => (
              <li key={session.id} className="card flex items-center gap-3">
                <Link to={sessionPath(event.slug, session.id)} className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{session.title}</span>
                  <span className="block text-xs text-muted">{roomText(session)}</span>
                </Link>
                {/* Switching only makes sense within the same slot. */}
                {current && Date.parse(session.starts_at) === Date.parse(current.starts_at) && (
                  <button
                    className="btn-secondary shrink-0"
                    disabled={choose.isPending}
                    onClick={() => switchTo(session)}
                  >
                    {t("today.switch")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Decorative only. */
function Confetti() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      className="pointer-events-none absolute right-3 bottom-3 size-28"
    >
      <circle cx="18" cy="14" r="4" fill="#ff8fcb" />
      <rect x="60" y="8" width="12" height="12" rx="2" fill="#c8137a" transform="rotate(20 66 14)" />
      <circle cx="84" cy="46" r="6" fill="#ff8fcb" />
      <rect x="22" y="50" width="22" height="7" rx="3.5" fill="#dccbf7" transform="rotate(-35 33 53)" />
      <circle cx="62" cy="80" r="4" fill="#c8137a" />
      <path d="M84 72l8 14H76z" fill="#6d28d9" />
    </svg>
  );
}

function DayRecap({ day, sessions }: { day: string; sessions: Session[] }) {
  const { event } = useEventData();
  const { sessionIds } = useFavorites();
  const { t } = useI18n();
  const roomText = useRoomText();

  return (
    <section className="space-y-2">
      <h2 className="section-title">
        {t("schedule.title")}
        <span className="block font-sans text-xs font-normal text-muted">{formatDay(day)}</span>
      </h2>
      <ul className="flex gap-2 overflow-x-auto pb-2">
        {sessions.map((session) => {
          const picked = sessionIds.has(session.id);
          return (
            <li key={session.id} className="flex w-40 shrink-0">
              <Link
                to={sessionPath(event.slug, session.id)}
                className={`flex flex-1 flex-col gap-1 rounded-[14px] border p-3 ${
                  picked ? "border-magenta bg-magenta text-white" : "border-line bg-white"
                }`}
              >
                <span className="text-xs font-bold">
                  {formatTime(session.starts_at, event.timezone)}
                  {picked && ` · ${t("parallel.yourPick")}`}
                </span>
                <span className="text-sm leading-snug font-bold">{session.title}</span>
                <span className={`text-xs ${picked ? "text-white" : "text-muted"}`}>
                  {roomText(session)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The first screen of an event. What it shows depends on the time. */
export function EventHome() {
  const { event, sessions } = useEventData();
  const now = useNow();
  const { t } = useI18n();
  const { phase, day } = homeState(event, sessions, now);
  const daySessions = sessions.filter((s) => dayKey(s.starts_at, event.timezone) === day);
  const timesNote = (
    <p className="text-center text-xs text-muted">
      {t("schedule.timesIn", {
        zone: zoneAbbreviation(daySessions[0]?.starts_at ?? now, event.timezone),
      })}
    </p>
  );

  if (phase === "after") {
    return (
      <>
        <header className="on-plum relative overflow-hidden rounded-b-[26px] bg-plum-900 text-white">
          <Confetti />
          <div className="relative mx-auto max-w-3xl space-y-3 px-5 pt-3 pb-6">
            <TopBar onPlum />
            <h1 className="max-w-[16rem] pt-2 font-display text-[34px] leading-[1.05] font-extrabold">
              {t("today.thanks")}
            </h1>
            <p className="text-[13px] text-on-dark-muted">{formatDay(day)}</p>
          </div>
        </header>
        <div className="mx-auto max-w-3xl space-y-5 px-5 pt-4">
          <SharedFiles />
          <DayRecap day={day} sessions={daySessions} />
          {timesNote}
        </div>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-5 pt-2 md:pt-5">
      <TopBar
        live={
          phase === "during"
            ? t("today.live", { time: formatTime(now, event.timezone) })
            : undefined
        }
      />
      {phase === "during" ? (
        <>
          <During now={now} />
          {sessions.length > 0 && <SharedFiles />}
        </>
      ) : (
        <>
          <Hero day={day} sessions={daySessions} />
          {event.description && <p className="text-sm leading-normal">{event.description}</p>}
          {sessions.length === 0 ? (
            <EmptyState>{t("schedule.notPublished")}</EmptyState>
          ) : (
            <>
              <GetReady />
              <DayOverview day={day} sessions={daySessions} />
            </>
          )}
          <SharedFiles />
          {timesNote}
        </>
      )}
    </div>
  );
}

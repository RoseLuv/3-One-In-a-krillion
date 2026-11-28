import { useState } from "react";
import type { EventDetail, Session } from "../../api/types";
import { AppHeader } from "../../components/AppHeader";
import { ShareIcon } from "../../components/icons";
import { QrCodeButton } from "../../components/QrCode";
import { EmptyState } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { eventUrl, usePageMeta } from "../../lib/pageMeta";
import {
  dayKey,
  dayParts,
  formatDay,
  formatShortRange,
  formatTime,
  groupByDay,
  isLive,
  zoneAbbreviation,
} from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { useEventData } from "./eventData";
import { ParallelSlot } from "./ParallelSlot";
import { SessionCard } from "./SessionCard";
import { groupByStart } from "./slots";
import { TimelineGrid } from "./TimelineGrid";

const NOW_ID = "schedule-now";

function ShareButton({ event }: { event: EventDetail }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    // The event's own address only: the current one may carry a favorites token.
    const url = eventUrl(event.slug);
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
        aria-label={t("common.share")}
        className="icon-btn"
      >
        <ShareIcon />
      </button>
      <span role="status" className="text-xs text-muted">
        {copied ? t("common.copied") : ""}
      </span>
    </div>
  );
}

function NowMarker({ now }: { now: Date }) {
  const { event } = useEventData();
  const { t } = useI18n();
  return (
    <div id={NOW_ID} className="flex scroll-mt-24 items-center gap-2">
      <span className="text-[11px] font-bold text-magenta">
        {t("schedule.nowMarker", { time: formatTime(now, event.timezone) })}
      </span>
      <span className="h-0.5 flex-1 bg-magenta" />
    </div>
  );
}

function DayList({
  day,
  sessions,
  now,
  complete,
}: {
  day: string;
  sessions: Session[];
  now: Date;
  /** False while filters hide sessions, when the end of the day is not known. */
  complete: boolean;
}) {
  const { event } = useEventData();
  const { t } = useI18n();
  const isToday = dayKey(now, event.timezone) === day;
  const slots = groupByStart(sessions);
  // The marker sits before the first slot that has not started yet.
  const next = isToday ? slots.findIndex(([s]) => new Date(s.starts_at) > now) : -1;
  // The day's end is only stated when every session says when it ends.
  const end =
    complete && sessions.every((s) => s.ends_at)
      ? Math.max(...sessions.map((s) => Date.parse(s.ends_at!)))
      : null;
  return (
    <div className="space-y-2.5">
      {slots.map((slot, index) => (
        <div key={slot[0].id} className="space-y-2.5">
          {index === next && <NowMarker now={now} />}
          {slot.length > 1 ? (
            <ParallelSlot slot={slot} now={now} />
          ) : (
            <SessionCard session={slot[0]} now={now} />
          )}
        </div>
      ))}
      {isToday && next === -1 && <NowMarker now={now} />}
      {end !== null && (
        <p className="mx-auto w-fit rounded-chip border border-line bg-white px-3 py-1 text-xs text-muted">
          {t("schedule.endOfDay", { time: formatTime(new Date(end), event.timezone) })}
        </p>
      )}
    </div>
  );
}

function DayPills({
  days,
  selected,
  onSelect,
}: {
  days: string[];
  selected: string;
  onSelect: (day: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div role="tablist" aria-label={t("schedule.day")} className="flex gap-2 overflow-x-auto p-0.5">
      {days.map((day) => {
        const active = day === selected;
        const { weekday, date } = dayParts(day);
        return (
          <button
            key={day}
            role="tab"
            aria-selected={active}
            aria-label={formatDay(day)}
            onClick={() => onSelect(day)}
            className={`flex min-h-14 min-w-14 flex-1 flex-col items-center justify-center rounded-control border transition-all duration-150 active:scale-95 ${
              active
                ? "border-magenta bg-magenta text-white shadow-magenta"
                : "border-line bg-white shadow-soft hover:border-violet-line"
            }`}
          >
            <span className="text-[11px] font-semibold uppercase">{weekday}</span>
            <span className="text-base font-bold">{date}</span>
          </button>
        );
      })}
    </div>
  );
}

export function EventSchedule() {
  const { event, rooms, sessions } = useEventData();
  const now = useNow();
  const { t } = useI18n();
  const [room, setRoom] = useState("");
  const [track, setTrack] = useState("");
  const [liveOnly, setLiveOnly] = useState(false);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "timeline">("list");
  const zone = zoneAbbreviation(now, event.timezone);

  usePageMeta({
    title: `${t("nav.schedule")} · ${event.name}`,
    description:
      event.description ||
      [event.name, formatShortRange(event.starts_on, event.ends_on), event.venue_name]
        .filter(Boolean)
        .join(" · "),
    url: eventUrl(event.slug),
  });

  const filtered = sessions.filter(
    (s) => (!room || s.room_code === room) && (!track || s.track === track),
  );
  const days = groupByDay(filtered, event.timezone);
  const keys = days.map(([day]) => day);
  const today = dayKey(now, event.timezone);
  // Default to today, then the next day with sessions, then the last one.
  const fallback = keys.find((day) => day >= today) ?? keys[keys.length - 1] ?? "";
  const day = pickedDay !== null && keys.includes(pickedDay) ? pickedDay : fallback;
  // "Happening now" ignores the day pills: a live session may have started yesterday.
  const live = filtered.filter((s) => isLive(s, now));
  const items = days.find(([key]) => key === day)?.[1] ?? [];

  const toggleChip = (active: boolean) =>
    `filter-chip ${active ? "border-violet bg-violet-tint text-violet-700" : ""}`;

  const eyebrow = [day ? formatDay(day) : "", event.name].filter(Boolean).join(" · ");

  return (
    <>
      <AppHeader
        eyebrow={eyebrow}
        title={t("schedule.title")}
        meta={[event.venue_name, t("schedule.timesIn", { zone })].filter(Boolean).join(" · ")}
        action={
          <div className="flex shrink-0 items-center gap-1">
            <QrCodeButton url={eventUrl(event.slug)} name={event.name} variant="light" />
            <ShareButton event={event} />
          </div>
        }
        width={view === "timeline" ? "max-w-7xl" : "max-w-3xl"}
      />
      <div
        className={`mx-auto space-y-3 px-5 pt-3 ${
          view === "timeline" ? "max-w-7xl" : "max-w-3xl"
        }`}
      >
        {keys.length > 1 && (
          <DayPills
            days={keys}
            selected={liveOnly ? "" : day}
            onSelect={(next) => {
              setPickedDay(next);
              setLiveOnly(false);
            }}
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t("schedule.filterRoom")}
            className="filter-chip max-w-48"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
          >
            <option value="">{t("schedule.allRooms")}</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.code}>
                {r.name} ({r.code})
              </option>
            ))}
          </select>
          {event.tracks.length > 0 && (
            <select
              aria-label={t("schedule.filterTrack")}
              className="filter-chip max-w-48"
              value={track}
              onChange={(e) => setTrack(e.target.value)}
            >
              <option value="">{t("schedule.allTracks")}</option>
              {event.tracks.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          )}
          <button
            aria-pressed={liveOnly}
            onClick={() => setLiveOnly(!liveOnly)}
            className={`filter-chip inline-flex items-center gap-1.5 border-violet-line bg-violet-tint text-violet-700 ${
              liveOnly ? "border-violet font-bold" : ""
            }`}
          >
            <span className="size-2 rounded-full bg-magenta" />
            {t("schedule.happeningNow")}
          </button>
          <div className="ml-auto hidden gap-2 lg:flex">
            {(["list", "timeline"] as const).map((option) => (
              <button
                key={option}
                aria-pressed={view === option}
                className={toggleChip(view === option)}
                onClick={() => setView(option)}
              >
                {option === "list" ? t("schedule.list") : t("schedule.timeline")}
              </button>
            ))}
          </div>
        </div>

        {liveOnly ? (
          live.length === 0 ? (
            <EmptyState>{t("schedule.nothingNow")}</EmptyState>
          ) : (
            <div className="mx-auto max-w-3xl space-y-2.5">
              {live.map((session) => (
                <SessionCard key={session.id} session={session} now={now} />
              ))}
            </div>
          )
        ) : days.length === 0 ? (
          <EmptyState>
            {sessions.length === 0 ? t("schedule.notPublished") : t("schedule.noMatch")}
          </EmptyState>
        ) : (
          <section>
            <h2 className="sr-only">{formatDay(day)}</h2>
            {view === "timeline" && (
              <div className="hidden lg:block">
                <TimelineGrid day={day} sessions={items} now={now} />
              </div>
            )}
            <div className={`mx-auto max-w-3xl ${view === "timeline" ? "lg:hidden" : ""}`}>
              <DayList day={day} sessions={items} now={now} complete={!room && !track} />
            </div>
          </section>
        )}
      </div>
    </>
  );
}

import { useI18n } from "../../lib/i18n";
import { dayKey, formatTime, isLive, minutesIntoDay } from "../../lib/time";
import { useFavorites } from "../favorites/useFavorites";
import { useEventData } from "../schedule/eventData";
import { groupByStart } from "../schedule/slots";
import { AlsoNow } from "./AlsoNow";
import { DayOverview } from "./DayOverview";
import { LiveSessionCard } from "./LiveSessionCard";
import { NextUpCard } from "./NextUpCard";

/** The home screen while the event is running: what is on now and what is next. */
export function During({ now }: { now: Date }) {
  const { event, rooms, sessions } = useEventData();
  const { sessionIds } = useFavorites();
  const { t } = useI18n();

  const saved = (s: { id: number }) => sessionIds.has(s.id);
  const live = sessions.filter((s) => isLive(s, now));
  const current = live.find(saved) ?? live[0];
  const others = live.filter((s) => s !== current);
  const nextSlot = groupByStart(sessions.filter((s) => Date.parse(s.starts_at) > +now))[0] ?? [];
  // With several to choose from and none picked, no single one is "next".
  const next = nextSlot.find(saved) ?? (nextSlot.length === 1 ? nextSlot[0] : undefined);
  const fromRoom = rooms.find((r) => r.id === current?.room_id);
  const hour = minutesIntoDay(now, event.timezone) / 60;
  const greeting = hour < 12 ? "today.morning" : hour < 18 ? "today.afternoon" : "today.evening";

  // Only sessions with no known end are left: nothing can be called "now" or "next".
  if (!current && nextSlot.length === 0) {
    const today = dayKey(now, event.timezone);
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
      <p className="inline-flex items-center gap-2 rounded-full bg-magenta px-3.5 py-1.5 text-[11px] font-bold text-white uppercase shadow-magenta">
        <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" />
        {t("today.live", { time: formatTime(now, event.timezone) })}
      </p>
      <h1 className="font-display text-[30px] leading-[1.08] font-extrabold">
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

      {current && <LiveSessionCard session={current} now={now} />}
      {nextSlot.length > 0 && (
        <NextUpCard slot={nextSlot} next={next} fromRoom={fromRoom} now={now} />
      )}
      <AlsoNow others={others} current={current} />
    </>
  );
}

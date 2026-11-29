import { Confetti } from "../../components/Decor";
import { EmptyState } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { dayKey, formatDay, zoneAbbreviation } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { useEventData } from "../schedule/eventData";
import { DayOverview } from "./DayOverview";
import { DayRecap } from "./DayRecap";
import { During } from "./During";
import { GetReady } from "./GetReady";
import { Hero } from "./Hero";
import { homeState } from "./phase";
import { SharedFiles } from "./SharedFiles";
import { TopBar } from "./TopBar";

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
    <div className="mx-auto max-w-3xl animate-rise space-y-5 px-5 pt-4 md:pt-6">
      <TopBar />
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

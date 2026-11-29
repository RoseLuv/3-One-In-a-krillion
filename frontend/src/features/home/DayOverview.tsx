import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { ChevronRightIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { formatDay, formatTime } from "../../lib/time";
import { useFavorites } from "../favorites/useFavorites";
import { sessionPath, useEventData } from "../schedule/eventData";
import { groupByStart } from "../schedule/slots";
import { useRoomText } from "./useRoomText";

/** One day's schedule, a line per start time. */
export function DayOverview({ day, sessions }: { day: string; sessions: Session[] }) {
  const { event } = useEventData();
  const { sessionIds } = useFavorites();
  const { t } = useI18n();
  const roomText = useRoomText();

  return (
    <section className="space-y-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="section-title">{t("schedule.title")}</h2>
        <Link to={`/e/${event.slug}/schedule`} className="text-link">
          {t("today.fullSchedule")}
          <ChevronRightIcon className="size-4" />
        </Link>
      </header>
      <h3 className="sr-only">{formatDay(day)}</h3>
      <ol className="card divide-y divide-line-soft overflow-hidden p-0">
        {groupByStart(sessions).map((slot) => {
          const picked = slot.filter((s) => sessionIds.has(s.id));
          const single = slot.length === 1 ? slot[0] : picked.length === 1 ? picked[0] : null;
          return (
            <li key={slot[0].id}>
              <Link
                to={single ? sessionPath(event.slug, single.id) : `/e/${event.slug}/schedule`}
                className="flex min-h-14 items-center gap-3 px-3.5 py-3 transition-colors hover:bg-magenta-faint"
              >
                <span className="shrink-0 rounded-[10px] bg-magenta-tint px-2 py-1.5 text-[13px] font-bold text-magenta-700">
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
                <ChevronRightIcon className="size-4 shrink-0 text-muted" />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

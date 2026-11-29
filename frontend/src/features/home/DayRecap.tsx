import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { useI18n } from "../../lib/i18n";
import { formatDay, formatTime } from "../../lib/time";
import { useFavorites } from "../favorites/useFavorites";
import { sessionPath, useEventData } from "../schedule/eventData";
import { useRoomText } from "./useRoomText";

/** A sideways strip of the day's sessions, shown after the event. */
export function DayRecap({ day, sessions }: { day: string; sessions: Session[] }) {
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
                className={`card-link flex flex-1 flex-col gap-1 rounded-card border p-3.5 shadow-soft ${
                  picked ? "border-magenta bg-magenta text-white" : "border-line-soft bg-white"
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

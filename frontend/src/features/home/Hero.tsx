import type { Session } from "../../api/types";
import { Orbit } from "../../components/Decor";
import { PinIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { formatDay, formatShortRange, formatTime, zoneAbbreviation } from "../../lib/time";
import { useEventData } from "../schedule/eventData";

/** The event's name, date, hours and venue, shown before it starts. */
export function Hero({ day, sessions }: { day: string; sessions: Session[] }) {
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
    <section className="relative overflow-hidden rounded-panel bg-plum-900 p-5 text-white shadow-lift">
      <Orbit className="-top-12 -right-12 size-44" />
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

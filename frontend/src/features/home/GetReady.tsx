import { Link } from "react-router-dom";
import { CalendarIcon, CheckIcon, GridIcon, HeartIcon, MapIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { useDone } from "../../lib/readiness";
import { useNow } from "../../lib/useNow";
import { useFavorites } from "../favorites/useFavorites";
import { useEventData } from "../schedule/eventData";
import { groupByStart } from "../schedule/slots";
import { isOver } from "./phase";

/** The checklist of things worth doing before the event. */
export function GetReady() {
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
            Icon: HeartIcon,
            done: choices.every((slot) => slot.some((s) => sessionIds.has(s.id))),
          },
        ]
      : []),
    { label: t("today.addCalendar"), to: "favorites", Icon: CalendarIcon, done: calendar },
    {
      label: event.has_map ? t("today.checkRoute") : t("today.checkRooms"),
      to: event.has_map ? "map" : "rooms",
      Icon: event.has_map ? MapIcon : GridIcon,
      done: route,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <section className="space-y-2">
      <header className="flex items-baseline justify-between">
        <h2 className="section-title">{t("today.getReady")}</h2>
        <p className="chip chip-room">
          {doneCount} / {steps.length}
        </p>
      </header>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-violet transition-all duration-500"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>
      <ol className="flex gap-2.5 pt-1">
        {steps.map((step) => (
          <li key={step.to} className="flex flex-1">
            <Link
              to={`/e/${event.slug}/${step.to}`}
              className={`card-link flex min-h-28 flex-1 flex-col justify-between gap-3 rounded-card border p-3 shadow-soft ${
                step.done ? "border-violet-line bg-violet-tint" : "border-line-soft bg-white"
              }`}
            >
              <span
                aria-hidden
                className={`flex size-10 items-center justify-center rounded-[14px] ${
                  step.done ? "bg-violet text-white" : "bg-magenta-tint text-magenta-700"
                }`}
              >
                {step.done ? <CheckIcon /> : <step.Icon />}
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

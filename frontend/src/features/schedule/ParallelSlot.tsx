import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { CheckIcon } from "../../components/icons";
import { Badge, ErrorNote } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { formatTime, isLive, isPast } from "../../lib/time";
import { useFavorites } from "../favorites/useFavorites";
import { askForNotificationsOnce } from "../notify/permission";
import { sessionPath, useEventData } from "./eventData";
import { siblings } from "./slots";

/** Sessions that start together, side by side. Picking one saves it and unsaves the rest. */
export function ParallelSlot({ slot, now }: { slot: Session[]; now: Date }) {
  const { event, rooms, sessions, materials } = useEventData();
  const { sessionIds, choose } = useFavorites();
  const { t, tn } = useI18n();
  const start = formatTime(slot[0].starts_at, event.timezone);

  const pick = (session: Session) => {
    askForNotificationsOnce();
    choose.mutate({
      pick: session.id,
      // All sessions of the slot, including any the current filters hide.
      drop: siblings(session, sessions)
        .map((s) => s.id)
        .filter((id) => sessionIds.has(id)),
    });
  };

  return (
    <section className="space-y-2">
      <h3 className="mx-auto w-fit rounded-full bg-violet px-3.5 py-1.5 text-center text-xs font-bold text-white">
        {tn("parallel.header", slot.length, { time: start })}
      </h3>
      <ErrorNote error={choose.error} />
      <ul className="grid grid-cols-2 gap-2">
        {slot.map((session) => {
          const picked = sessionIds.has(session.id);
          const room = rooms.find((r) => r.id === session.room_id);
          const files = materials.filter((m) => m.session_id === session.id).length;
          return (
            <li
              key={session.id}
              className={`card-link relative flex min-h-40 min-w-0 flex-col gap-2 rounded-card border p-3 ${
                picked
                  ? "border-magenta bg-magenta text-white shadow-magenta"
                  : isLive(session, now)
                    ? "border-[1.5px] border-magenta bg-white shadow-soft"
                    : "border-line bg-white shadow-soft"
              } ${isPast(session, now) ? "opacity-60" : ""}`}
            >
              <div className="flex items-start justify-between gap-1">
                <p className="pt-1 text-xs font-bold">
                  {start}
                  {session.ends_at
                    ? `–${formatTime(session.ends_at, event.timezone)}`
                    : ` · ${t("schedule.endTba")}`}
                </p>
                <button
                  type="button"
                  aria-pressed={picked}
                  aria-label={t("parallel.choose", { title: session.title })}
                  disabled={choose.isPending}
                  onClick={() => pick(session)}
                  className="relative z-10 -mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center transition-transform hover:scale-110 active:scale-90 disabled:opacity-50"
                >
                  <span
                    className={`flex size-6 items-center justify-center rounded-full border-2 ${
                      picked ? "border-white bg-white text-magenta" : "border-muted"
                    }`}
                  >
                    {picked && <CheckIcon className="size-4" />}
                  </span>
                </button>
              </div>
              {isLive(session, now) && (
                <p>
                  <Badge tone={picked ? "slate" : "live"}>{t("common.liveNow")}</Badge>
                </p>
              )}
              <Link
                to={sessionPath(event.slug, session.id)}
                className="stretched mt-auto block py-1 text-sm leading-snug font-bold break-words"
              >
                {session.title}
              </Link>
              <p className={`text-xs ${picked ? "text-white" : "text-muted"}`}>
                {[
                  room?.name ?? (session.room_label_raw || t("schedule.roomTba")),
                  files > 0 ? tn("materials.count", files) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

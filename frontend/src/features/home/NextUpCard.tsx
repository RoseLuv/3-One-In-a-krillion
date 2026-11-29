import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { NavigationIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { dayKey, formatDay, formatDuration, formatTime } from "../../lib/time";
import { roomPath, useEventData, wayPath } from "../schedule/eventData";
import { MiniMap } from "./MiniMap";
import { useRoomText } from "./useRoomText";

/**
 * What starts next. `slot` holds every session with that start time and must not
 * be empty. `next` is the one to show, if it is clear which that is.
 */
export function NextUpCard({
  slot,
  next,
  fromRoom,
  now,
}: {
  slot: Session[];
  next: Session | undefined;
  fromRoom: Room | undefined;
  now: Date;
}) {
  const { event, rooms } = useEventData();
  const { t } = useI18n();
  const roomText = useRoomText();

  const startsAt = slot[0].starts_at;
  const nextDay = dayKey(startsAt, event.timezone);
  const minutesAway = Math.ceil((Date.parse(startsAt) - now.getTime()) / 60_000);
  const nextRoom = rooms.find((r) => r.id === next?.room_id);

  return (
    <section className="on-plum overflow-hidden rounded-panel bg-plum-900 text-white shadow-lift">
      {nextRoom && (
        <div className="border-b border-plum-line px-4 pt-3 pb-2">
          <MiniMap code={nextRoom.code} from={fromRoom?.code ?? null} />
        </div>
      )}
      <div className="space-y-2 p-4">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <p className="font-bold text-pink-on-dark uppercase">
            {t("common.next")} · {formatTime(startsAt, event.timezone)}
          </p>
          <p className="text-on-dark-muted">
            {nextDay === dayKey(now, event.timezone)
              ? t("nowNext.startsIn", { time: formatDuration(minutesAway) })
              : formatDay(nextDay)}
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
  );
}

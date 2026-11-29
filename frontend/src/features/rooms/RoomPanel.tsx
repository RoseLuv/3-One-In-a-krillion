import { Link } from "react-router-dom";
import { RoomKindChip } from "../../components/roomIcons";
import type { Room, Session } from "../../api/types";
import { ChevronRightIcon, PinIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { dayKey, formatShortDay, formatTimeRange, isLive } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { roomPath, useEventData } from "../schedule/eventData";

function Highlight({
  label,
  tone,
  sessions,
  empty,
  now,
}: {
  label: string;
  tone: "now" | "next";
  sessions: Session[];
  empty: string;
  now: Date;
}) {
  const { event } = useEventData();
  const { t } = useI18n();
  const today = dayKey(now, event.timezone);
  const heading = `text-[11px] font-bold uppercase ${
    tone === "now" ? "text-magenta-700" : "text-violet-700"
  }`;
  return (
    <div
      className={`space-y-2 rounded-[14px] p-3 ${
        tone === "now" ? "bg-magenta-tint" : "bg-violet-tint"
      }`}
    >
      {sessions.length === 0 && (
        <div>
          <p className={heading}>{label}</p>
          <p className="mt-1 text-[13px] text-muted-2">{empty}</p>
        </div>
      )}
      {sessions.map((s) => {
        const day = dayKey(s.starts_at, event.timezone);
        return (
          <div key={s.id}>
            <p className={heading}>
              {label} · {day !== today && `${formatShortDay(day)} `}
              {formatTimeRange(
                s.starts_at,
                s.ends_at,
                event.timezone,
                t("schedule.endTimeTba"),
              )}
            </p>
            <p className="mt-1 text-[13px] leading-snug font-semibold">{s.title}</p>
          </div>
        );
      })}
    </div>
  );
}

/** The selected room on the map: a bottom sheet on phones, a side panel on desktop. */
export function RoomPanel({
  room,
  from,
  fromOtherFloor = false,
  onClose,
}: {
  room: Room;
  /** Where the participant is coming from, if a "Show me the way" link said so. */
  from?: Room;
  fromOtherFloor?: boolean;
  onClose: () => void;
}) {
  const { event, sessions } = useEventData();
  const { t } = useI18n();
  const now = useNow();
  const own = sessions.filter((s) => s.room_id === room.id);
  const current = own.filter((s) => isLive(s, now));
  const upcoming = own.filter((s) => new Date(s.starts_at) > now);
  // Sessions that start at the same time are all "next".
  const next = upcoming.filter((s) => s.starts_at === upcoming[0]?.starts_at);

  return (
    <section aria-label={t("panel.label", { name: room.name })} className="space-y-2.5">
      {/* The drag handle closes the sheet. */}
      <button
        onClick={onClose}
        aria-label={t("panel.close")}
        className="mx-auto -mt-3 flex h-7 w-24 items-center justify-center"
      >
        <span className="h-1 w-10 rounded-full bg-[#cdb8cf]" />
      </button>
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="flex flex-wrap items-center gap-2 font-display text-xl leading-tight font-extrabold">
            {room.name}
            <span className="chip chip-room font-sans">{room.code}</span>
            <RoomKindChip icon={room.icon} className="bg-ground font-sans text-ink" />
          </h2>
          {room.location_text && (
            <p className="flex items-center gap-1.5 text-[13px] text-muted">
              <PinIcon className="size-4 shrink-0" />
              {room.location_text}
            </p>
          )}
        </div>
        <FavoriteButton target={{ room_id: room.id }} name={room.name} variant="tile" />
      </header>
      {from && (
        <div className="space-y-2">
          {/* Start and destination only: there is no routing data to draw a path from. */}
          <ol className="space-y-1.5">
            {[
              { text: t("map.stepLeave", { name: from.name }), where: from.location_text },
              // The destination's location is already under its name above.
              { text: t("map.stepHead", { name: room.name }), where: "" },
            ].map((step, index) => (
              <li key={index} className="flex gap-2.5 text-[13px]">
                <span
                  aria-hidden
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-magenta-tint text-[11px] font-bold text-magenta-700"
                >
                  {index + 1}
                </span>
                <span>
                  {step.text}
                  {step.where && <span className="block text-xs text-muted">{step.where}</span>}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted">
            {t("map.routeNote")} {fromOtherFloor && t("map.otherFloor")}
          </p>
        </div>
      )}
      <div className={from ? "hidden" : "grid grid-cols-2 gap-2"}>
        <Highlight
          label={t("common.now")}
          tone="now"
          sessions={current}
          empty={t("panel.emptyNow")}
          now={now}
        />
        <Highlight
          label={t("common.next")}
          tone="next"
          sessions={next}
          empty={t("panel.emptyNext")}
          now={now}
        />
      </div>
      <Link to={roomPath(event.slug, room.code)} className="btn-dark min-h-12 w-full">
        {t("panel.fullSchedule")}
        <ChevronRightIcon className="size-4" />
      </Link>
    </section>
  );
}

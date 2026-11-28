import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Room, Session } from "../../api/types";
import { CalendarIcon, FileIcon, PinIcon } from "../../components/icons";
import { Badge } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { dayKey, formatShortDay, formatTime, isLive, isPast } from "../../lib/time";
import { FavoriteButton } from "../favorites/FavoriteButton";
import { useFavorites } from "../favorites/useFavorites";
import { googleCalendarUrl, sessionIcsUrl } from "./calendarLinks";
import { roomPath, sessionPath, useEventData } from "./eventData";

/** How close a start must be before the card counts down to it. */
const SOON_MIN = 60;

export function CalendarLinks({ session, room }: { session: Session; room: Room | undefined }) {
  const { event } = useEventData();
  const { t } = useI18n();
  const link = "btn-secondary min-h-11 px-3.5 text-[13px]";
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
      <span className="flex w-full items-center gap-1.5">
        <CalendarIcon className="size-4" />
        {t("schedule.addToCalendar")}
      </span>
      <a href={sessionIcsUrl(session.id)} download className={link}>
        {t("schedule.downloadIcs")}
      </a>
      <a
        href={googleCalendarUrl(session, event, room)}
        target="_blank"
        rel="noreferrer"
        className={link}
      >
        {t("schedule.googleCalendar")}
      </a>
    </p>
  );
}

/** A session title that opens its details when tapped, so cards stay compact. */
export function ExpandableTitle({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <h3 className="text-[15px] leading-[1.3] font-semibold">
        <button
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="relative text-left after:absolute after:inset-x-0 after:-inset-y-2"
        >
          {title}
        </button>
      </h3>
      {open && <div className="space-y-1.5 pt-1">{children}</div>}
    </>
  );
}

/**
 * "schedule" has chips and a heart. "favorite" is the My favorites row: plain room
 * text and a button that downloads this session's calendar file.
 */
export function SessionCard({
  session,
  now,
  variant = "schedule",
}: {
  session: Session;
  now: Date;
  variant?: "schedule" | "favorite";
}) {
  const { event, rooms, materials } = useEventData();
  const { sessionIds } = useFavorites();
  const { t, tn } = useI18n();
  const room = rooms.find((r) => r.id === session.room_id);
  const live = isLive(session, now);
  const minutesAway = Math.ceil((Date.parse(session.starts_at) - now.getTime()) / 60_000);
  const soon = variant === "favorite" && minutesAway > 0 && minutesAway <= SOON_MIN;
  const endDay = session.ends_at ? dayKey(session.ends_at, event.timezone) : null;
  const endsLaterDay = endDay !== null && endDay !== dayKey(session.starts_at, event.timezone);
  const roomText = room
    ? `${room.code} · ${room.name}`
    : session.room_label_raw || t("schedule.roomTba");
  const files = materials.filter((m) => m.session_id === session.id).length;
  const details = sessionPath(event.slug, session.id);

  return (
    <article
      className={`card card-link relative flex items-center gap-3 ${
        live ? "border-[1.5px] border-magenta" : ""
      } ${isPast(session, now) ? "opacity-60" : ""}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        {live && <Badge tone="live">{t("common.liveNow")}</Badge>}
        {soon && <Badge tone="amber">{t("schedule.inMinutes", { count: minutesAway })}</Badge>}
        <p className="text-[13px] font-bold">
          <time dateTime={session.starts_at}>
            {formatTime(session.starts_at, event.timezone)}
          </time>
          {session.ends_at ? (
            <>
              {" – "}
              <time dateTime={session.ends_at}>
                {formatTime(session.ends_at, event.timezone)}
              </time>
              {endsLaterDay && ` (${formatShortDay(endDay)})`}
            </>
          ) : (
            <span className="font-normal text-muted"> · {t("schedule.endTba")}</span>
          )}
        </p>
        <h3 className="text-base leading-[1.3] font-bold">
          {/* Covers the card; the other controls sit above it. */}
          <Link to={details} className="stretched">
            {session.title}
          </Link>
        </h3>
        {session.speakers.length > 0 && (
          <p className="text-[12.5px] text-muted">{session.speakers.join(", ")}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {room ? (
            // The ::after enlarges the tap target without making the line taller.
            <Link
              to={roomPath(event.slug, room.code)}
              className="relative z-10 inline-flex items-center gap-1 text-[12.5px] text-muted after:absolute after:inset-x-0 after:-inset-y-2.5 hover:text-ink hover:underline"
            >
              <PinIcon className="size-3.5 shrink-0" />
              {roomText}
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1 text-[12.5px] text-muted">
              <PinIcon className="size-3.5 shrink-0" />
              {roomText}
            </span>
          )}
          {session.track && <span className="chip chip-track">{session.track}</span>}
          {files > 0 && (
            <Link
              to={details}
              className="chip chip-room relative z-10 after:absolute after:inset-x-0 after:-inset-y-2.5"
            >
              <FileIcon className="size-3.5" />
              {tn("materials.count", files)}
            </Link>
          )}
        </div>
        {variant === "favorite" && !sessionIds.has(session.id) && (
          <p className="text-xs text-muted">{t("schedule.followedRoom")}</p>
        )}
      </div>

      <div className="relative z-10 flex shrink-0 flex-col gap-1.5">
        <FavoriteButton
          target={{ session_id: session.id }}
          name={session.title}
          variant="soft"
        />
        {variant === "favorite" && (
          <a
            href={sessionIcsUrl(session.id)}
            download
            aria-label={`${t("schedule.addToCalendar")} ${session.title}`}
            className="flex size-11 items-center justify-center rounded-full bg-violet-tint text-violet-700"
          >
            <CalendarIcon />
          </a>
        )}
      </div>
    </article>
  );
}

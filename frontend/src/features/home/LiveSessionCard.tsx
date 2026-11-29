import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { PinIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { formatTime, zoneAbbreviation } from "../../lib/time";
import { sessionPath, useEventData } from "../schedule/eventData";
import { useRoomText } from "./useRoomText";

function ProgressRing({ session, now }: { session: Session; now: Date }) {
  const { t } = useI18n();
  // Only live sessions get a ring, and a live session has a known end.
  const start = Date.parse(session.starts_at);
  const end = Date.parse(session.ends_at!);
  const done = Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
  const left = Math.ceil((end - now.getTime()) / 60_000);
  const length = 2 * Math.PI * 28;
  return (
    <div className="relative size-[72px] shrink-0">
      <svg aria-hidden viewBox="0 0 64 64" className="size-full -rotate-90">
        <circle cx="32" cy="32" r="28" fill="none" stroke="#fce4f1" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r="28"
          fill="none"
          stroke="#c8137a"
          strokeWidth="6"
          strokeDasharray={`${done * length} ${length}`}
        />
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg leading-none font-extrabold">{left}</span>
        <span className="text-[9px] leading-tight text-muted">{t("today.minLeft")}</span>
      </p>
    </div>
  );
}

/** The session that is on right now. */
export function LiveSessionCard({ session, now }: { session: Session; now: Date }) {
  const { event } = useEventData();
  const { t } = useI18n();
  const roomText = useRoomText();

  return (
    <Link
      to={sessionPath(event.slug, session.id)}
      className="card card-link flex items-center gap-3.5 border-magenta"
    >
      <ProgressRing session={session} now={now} />
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block text-[11px] font-bold text-magenta-700 uppercase">
          {t("common.now")} · {formatTime(session.starts_at, event.timezone)}–
          {formatTime(session.ends_at!, event.timezone)} {zoneAbbreviation(now, event.timezone)}
        </span>
        <span className="block text-base leading-snug font-bold">{session.title}</span>
        <span className="flex items-center gap-1 text-[12.5px] text-muted">
          <PinIcon className="size-3.5 shrink-0" />
          {roomText(session)}
        </span>
      </span>
    </Link>
  );
}

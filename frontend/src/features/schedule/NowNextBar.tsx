import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { ArrowRightIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { formatDuration, formatTime, isLive } from "../../lib/time";
import { roomPath, useEventData } from "./eventData";

/** What is on now, or what starts next: one line, at the top of every event page. */
function pick(sessions: Session[], now: Date): { live: Session[]; next: Session[] } {
  const live = sessions.filter((s) => isLive(s, now));
  const upcoming = sessions
    .filter((s) => new Date(s.starts_at) > now)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  // Sessions starting at the same moment are all "next"; picking one would lie.
  const first = upcoming[0];
  const next = first ? upcoming.filter((s) => s.starts_at === first.starts_at) : [];
  return { live, next };
}

function Row({ session, now }: { session: Session; now: Date }) {
  const { event } = useEventData();
  const { t } = useI18n();
  const live = isLive(session, now);
  const minutes = live
    ? Math.ceil((Date.parse(session.ends_at!) - now.getTime()) / 60_000)
    : Math.ceil((Date.parse(session.starts_at) - now.getTime()) / 60_000);
  const timing = t(live ? "nowNext.timeLeft" : "nowNext.startsIn", {
    time: formatDuration(minutes),
  });
  const where = session.room_code
    ? roomPath(event.slug, session.room_code)
    : `/e/${event.slug}/schedule`;

  return (
    <Link
      to={where}
      className="flex items-center gap-3 px-3.5 py-2.5 text-white transition-colors hover:bg-plum-800 focus-visible:bg-plum-800"
    >
      <span
        className={`inline-flex w-14 shrink-0 items-center justify-center gap-1 rounded-chip py-1 text-[10px] font-bold tracking-[0.08em] uppercase ${
          live ? "bg-magenta text-white" : "bg-plum-800 text-pink-on-dark"
        }`}
      >
        {live && <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" />}
        {live ? t("common.now") : t("common.next")}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-tight font-semibold">
          {session.title}
        </span>
        <span className="block text-[12px] text-on-dark-muted">
          {[
            formatTime(session.starts_at, event.timezone),
            session.room_name ?? session.room_label_raw,
            timing,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <ArrowRightIcon className="size-4 shrink-0 text-on-dark-muted" />
    </Link>
  );
}

/**
 * The Now/Next bar. It is absent when nothing is live and nothing is still to come,
 * so an event that is over does not keep a stale line at the top.
 */
export function NowNextBar({ now }: { now: Date }) {
  const { sessions } = useEventData();
  const { t } = useI18n();
  const { live, next } = pick(sessions, now);
  const rows = [...live.slice(0, 1), ...next.slice(0, 1)];
  if (rows.length === 0) return null;

  return (
    <section aria-label={t("nowNext.label")}>
      <div className="on-plum divide-y divide-plum-line overflow-hidden rounded-card bg-plum-900 shadow-lift">
        {rows.map((session) => (
          <Row key={session.id} session={session} now={now} />
        ))}
      </div>
    </section>
  );
}

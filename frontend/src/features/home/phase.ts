import type { EventDetail, Session } from "../../api/types";
import { dayKey, isLive } from "../../lib/time";

export type Phase = "before" | "during" | "after";

/**
 * Whether a session is certainly over. Without an end time nobody knows, so it
 * only counts once its day has passed.
 */
export function isOver(session: Session, now: Date, timeZone: string): boolean {
  if (session.ends_at) return Date.parse(session.ends_at) <= now.getTime();
  return dayKey(session.starts_at, timeZone) < dayKey(now, timeZone);
}

/** What the home screen shows, and for which day. `sessions` are sorted by start. */
export function homeState(
  event: EventDetail,
  sessions: Session[],
  now: Date,
): { phase: Phase; day: string } {
  const zone = event.timezone;
  const today = dayKey(now, zone);
  const dayOf = (s: Session) => dayKey(s.starts_at, zone);
  const open = sessions.filter((s) => !isOver(s, now, zone));
  const lastDay = sessions.length > 0 ? dayOf(sessions[sessions.length - 1]) : today;

  // The event may have days whose sessions are not announced yet.
  if (sessions.length > 0 && open.length === 0 && (!event.ends_on || event.ends_on <= today)) {
    return { phase: "after", day: lastDay };
  }
  const started = sessions.some((s) => dayOf(s) === today && Date.parse(s.starts_at) <= +now);
  const openToday = open.some((s) => dayOf(s) === today);
  if (sessions.some((s) => isLive(s, now)) || (started && openToday)) {
    return { phase: "during", day: today };
  }
  return { phase: "before", day: open[0] ? dayOf(open[0]) : lastDay };
}

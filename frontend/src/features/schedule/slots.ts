import type { Session } from "../../api/types";

/**
 * Sessions that start at the same moment form one slot: nobody can attend two of
 * them from the beginning, so the participant picks one. `sessions` must be sorted
 * by start time.
 */
export function groupByStart(sessions: Session[]): Session[][] {
  const slots: Session[][] = [];
  let previous = NaN;
  for (const session of sessions) {
    const start = Date.parse(session.starts_at);
    if (start === previous) slots[slots.length - 1].push(session);
    else slots.push([session]);
    previous = start;
  }
  return slots;
}

/** The other sessions that start at the same moment as `session`. */
export function siblings(session: Session, all: Session[]): Session[] {
  const start = Date.parse(session.starts_at);
  return all.filter((s) => s.id !== session.id && Date.parse(s.starts_at) === start);
}

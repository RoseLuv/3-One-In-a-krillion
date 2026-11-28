import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { participantRequest } from "../../api/participant";
import type { Upcoming, UpcomingSession } from "../../api/types";
import { formatTime } from "../../lib/time";
import { useParticipantToken } from "../favorites/useParticipant";
import { notificationsSupported } from "./permission";
import { pushToast } from "./Toasts";

const POLL_MS = 60_000;
const DEFAULT_WINDOW_MIN = 30;
const FIRED_KEY = "fired-notifications";
const firedThisVisit = new Set<string>();

function storedFired(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** Returns false if this notification already fired, including before a reload. */
function claim(key: string): boolean {
  const stored = storedFired();
  if (firedThisVisit.has(key) || stored.includes(key)) return false;
  firedThisVisit.add(key);
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify([...stored, key].slice(-500)));
  } catch {
    // The in-memory set still prevents repeats during this visit.
  }
  return true;
}

/** `clockOffset` is how far the server's clock is ahead of this device's. */
function announce(session: UpcomingSession, clockOffset: number) {
  // The start time is part of the key, so a rescheduled session notifies again.
  const key = `${session.id}:${session.starts_at}`;
  if (!claim(key)) return;

  const where = session.location_text || "Room not yet assigned";
  const title = session.title;
  const startLabel = formatTime(session.starts_at, session.timezone);
  const body = `${startLabel} · ${where}`;
  const href = session.room_code
    ? `/e/${session.event_slug}/rooms/${encodeURIComponent(session.room_code)}`
    : undefined;
  const startsAt = Date.parse(session.starts_at) - clockOffset;
  pushToast({ id: key, title, body: where, startsAt, startLabel, href });

  if (notificationsSupported() && Notification.permission === "granted") {
    try {
      new Notification(title, { body, tag: key });
    } catch {
      // Some mobile browsers only allow notifications from a service worker.
    }
  }
}

async function fetchUpcoming(token: string): Promise<Upcoming> {
  const get = (within: number) =>
    participantRequest<Upcoming>(token, `/api/participants/me/upcoming?within=${within}`);
  const result = await get(DEFAULT_WINDOW_MIN);
  // A long lead time needs a wider window.
  const needed = result.notify_minutes_before + 2;
  return needed > DEFAULT_WINDOW_MIN ? get(needed) : result;
}

/**
 * Alerts for favorited sessions while the site is open.
 * Alerts for a closed tab would need Web Push, which is not built.
 */
export function useUpcomingNotifier() {
  const token = useParticipantToken();
  const { data, dataUpdatedAt } = useQuery({
    queryKey: ["upcoming", token],
    queryFn: () => fetchUpcoming(token!),
    enabled: token !== null,
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (!data) return;
    // Correct for a wrong device clock using the server's time.
    const clockOffset = new Date(data.server_now).getTime() - dataUpdatedAt;
    const timers: number[] = [];
    for (const session of data.sessions) {
      const due =
        new Date(session.starts_at).getTime() - data.notify_minutes_before * 60_000;
      const delay = due - (Date.now() + clockOffset);
      if (delay <= 0) announce(session, clockOffset);
      // Anything later is picked up by the next poll.
      else if (delay <= POLL_MS) {
        timers.push(window.setTimeout(() => announce(session, clockOffset), delay));
      }
    }
    return () => timers.forEach(window.clearTimeout);
  }, [data, dataUpdatedAt]);
}

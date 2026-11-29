import type { EventDetail, Room, Session } from "../../api/types";
import { publicOrigin } from "../../lib/pageMeta";
import { roomPath } from "./eventData";

const compactUtc = (iso: string) =>
  new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export const sessionIcsUrl = (sessionId: number) => `/api/sessions/${sessionId}.ics`;

export function googleCalendarUrl(
  session: Session,
  event: EventDetail,
  room: Room | undefined,
): string {
  const location = [
    room ? `${room.name} (${room.code})` : session.room_label_raw,
    room?.location_text,
    event.venue_name,
  ]
    .filter(Boolean)
    .join(", ");
  const path = room ? roomPath(event.slug, room.code) : `/e/${event.slug}/schedule`;
  // With no known end, use a zero-length entry rather than inventing a duration.
  const end = session.ends_at ?? session.starts_at;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: session.title,
    dates: `${compactUtc(session.starts_at)}/${compactUtc(end)}`,
    location,
    details: [
      session.description,
      session.ends_at ? "" : "End time not announced.",
      publicOrigin() + path,
    ]
      .filter(Boolean)
      .join("\n\n"),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

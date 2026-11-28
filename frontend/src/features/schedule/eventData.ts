import { createContext, useContext } from "react";
import type { EventDetail, Material, Room, Session, Speaker } from "../../api/types";

export interface EventData {
  event: EventDetail;
  rooms: Room[];
  sessions: Session[];
  materials: Material[];
  speakers: Speaker[];
}

export const EventDataContext = createContext<EventData | null>(null);

export function useEventData(): EventData {
  const value = useContext(EventDataContext);
  if (!value) throw new Error("useEventData must be used inside an event page");
  return value;
}

export const roomPath = (slug: string, code: string) =>
  `/e/${slug}/rooms/${encodeURIComponent(code)}`;

export const sessionPath = (slug: string, id: number) => `/e/${slug}/sessions/${id}`;

/** The map with `code` selected and, if known, where the participant is coming from. */
export function wayPath(slug: string, code: string, from?: string | null): string {
  const params = new URLSearchParams({ room: code });
  if (from && from !== code) params.set("from", from);
  return `/e/${slug}/map?${params}`;
}

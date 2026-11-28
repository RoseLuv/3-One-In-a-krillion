import { createContext, useContext } from "react";
import type { EventDetail, Room, Session } from "../../api/types";

export interface EventData {
  event: EventDetail;
  rooms: Room[];
  sessions: Session[];
}

export const EventDataContext = createContext<EventData | null>(null);

export function useEventData(): EventData {
  const value = useContext(EventDataContext);
  if (!value) throw new Error("useEventData must be used inside an event page");
  return value;
}

export const roomPath = (slug: string, code: string) =>
  `/e/${slug}/rooms/${encodeURIComponent(code)}`;

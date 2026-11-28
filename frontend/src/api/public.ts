import { useQuery } from "@tanstack/react-query";
import { request } from "./client";
import type {
  EventDetail,
  EventSummary,
  FloorPlan,
  Material,
  Room,
  Session,
  Speaker,
} from "./types";

// Refetched regularly so schedule and room changes reach open pages.
const REFRESH_MS = 60_000;

const eventPath = (slug: string) => `/api/events/${encodeURIComponent(slug)}`;

export function useEvents() {
  return useQuery({
    queryKey: ["events"],
    queryFn: () => request<EventSummary[]>("/api/events"),
  });
}

export function useEvent(slug: string) {
  return useQuery({
    queryKey: ["events", slug],
    queryFn: () => request<EventDetail>(eventPath(slug)),
    refetchInterval: REFRESH_MS,
  });
}

export function useRooms(slug: string) {
  return useQuery({
    queryKey: ["events", slug, "rooms"],
    queryFn: () => request<Room[]>(`${eventPath(slug)}/rooms`),
    refetchInterval: REFRESH_MS,
  });
}

export function useSessions(slug: string) {
  return useQuery({
    queryKey: ["events", slug, "sessions"],
    queryFn: () => request<Session[]>(`${eventPath(slug)}/sessions`),
    refetchInterval: REFRESH_MS,
  });
}

export function useFloorPlans(slug: string, enabled: boolean) {
  return useQuery({
    queryKey: ["events", slug, "floor-plans"],
    queryFn: () => request<FloorPlan[]>(`${eventPath(slug)}/floor-plans`),
    refetchInterval: REFRESH_MS,
    enabled,
  });
}

export function useMaterials(slug: string) {
  return useQuery({
    queryKey: ["events", slug, "materials"],
    queryFn: () => request<Material[]>(`${eventPath(slug)}/materials`),
    refetchInterval: REFRESH_MS,
  });
}

export function useSpeakers(slug: string) {
  return useQuery({
    queryKey: ["events", slug, "speakers"],
    queryFn: () => request<Speaker[]>(`${eventPath(slug)}/speakers`),
    refetchInterval: REFRESH_MS,
  });
}

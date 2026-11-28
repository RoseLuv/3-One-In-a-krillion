import { useQuery } from "@tanstack/react-query";
import { ApiError, rawRequest, readResponse, request, type RequestOptions } from "./client";
import type {
  AdminEvent,
  AdminFloorPlan,
  AdminRoom,
  AdminSession,
  AIJob,
  Material,
  Speaker,
} from "./types";

interface TokenOut {
  access_token: string;
  email: string;
}

// Kept in memory only. The refresh token is an httpOnly cookie.
let accessToken: string | null = null;
let signedOutHandler: () => void = () => {};
let refreshing: Promise<TokenOut | null> | null = null;

export function onSignedOut(handler: () => void) {
  signedOutHandler = handler;
}

export function refreshSession(): Promise<TokenOut | null> {
  refreshing ??= request<TokenOut>("/api/auth/refresh", { method: "POST" })
    .then((result) => {
      accessToken = result.access_token;
      return result;
    })
    .catch((error) => {
      if (error instanceof ApiError && error.status === 401) {
        accessToken = null;
        return null;
      }
      throw error;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function login(email: string, password: string): Promise<TokenOut> {
  const result = await request<TokenOut>("/api/auth/login", {
    method: "POST",
    json: { email, password },
  });
  accessToken = result.access_token;
  return result;
}

export async function logout(): Promise<void> {
  await request<void>("/api/auth/logout", { method: "POST" });
  accessToken = null;
}

async function adminFetch(path: string, options: RequestOptions = {}): Promise<Response> {
  const send = () => {
    const headers = new Headers(options.headers);
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    return rawRequest(`/api/admin${path}`, { ...options, headers });
  };
  let response = await send();
  if (response.status === 401) {
    if (await refreshSession()) response = await send();
    if (response.status === 401) signedOutHandler();
  }
  return response;
}

export async function adminRequest<T>(path: string, options?: RequestOptions): Promise<T> {
  return readResponse<T>(await adminFetch(path, options));
}

export async function adminBlob(path: string): Promise<Blob> {
  const response = await adminFetch(path);
  if (!response.ok) throw new ApiError(response.status, "Could not load the file");
  return response.blob();
}

export const isActive = (job: AIJob | null | undefined) =>
  job?.status === "queued" || job?.status === "running";

export const adminKeys = {
  events: ["admin", "events"] as const,
  event: (id: number) => ["admin", id] as const,
};

export function useAdminEvents() {
  return useQuery({
    queryKey: adminKeys.events,
    queryFn: () => adminRequest<AdminEvent[]>("/events"),
  });
}

export function useAdminEvent(id: number) {
  return useQuery({
    queryKey: [...adminKeys.event(id), "event"],
    queryFn: () => adminRequest<AdminEvent>(`/events/${id}`),
  });
}

export function useAdminRooms(id: number) {
  return useQuery({
    queryKey: [...adminKeys.event(id), "rooms"],
    queryFn: () => adminRequest<AdminRoom[]>(`/events/${id}/rooms`),
  });
}

export function useAdminSessions(id: number) {
  return useQuery({
    queryKey: [...adminKeys.event(id), "sessions"],
    queryFn: () => adminRequest<AdminSession[]>(`/events/${id}/sessions`),
  });
}

export function useAdminMaterials(id: number) {
  return useQuery({
    queryKey: [...adminKeys.event(id), "materials"],
    queryFn: () => adminRequest<Material[]>(`/events/${id}/materials`),
  });
}

export function useAdminSpeakers(id: number) {
  return useQuery({
    queryKey: [...adminKeys.event(id), "speakers"],
    queryFn: () => adminRequest<Speaker[]>(`/events/${id}/speakers`),
  });
}

export function useAdminFloorPlans(id: number) {
  return useQuery({
    queryKey: [...adminKeys.event(id), "floor-plans"],
    queryFn: () => adminRequest<AdminFloorPlan[]>(`/events/${id}/floor-plans`),
    refetchInterval: (query) =>
      query.state.data?.some((plan) => plan.status === "building") ? 2000 : false,
  });
}

export function useExtractionJob(id: number) {
  return useQuery({
    queryKey: [...adminKeys.event(id), "extraction-job"],
    queryFn: () =>
      adminRequest<AIJob | null>(`/events/${id}/ai-jobs/latest?task=extract_event_details`),
    refetchInterval: (query) => (isActive(query.state.data) ? 2000 : false),
  });
}

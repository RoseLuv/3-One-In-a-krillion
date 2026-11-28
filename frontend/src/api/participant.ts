import { ApiError, readResponse, rawRequest, type RequestOptions } from "./client";

const KEY = "participant-token";
const listeners = new Set<() => void>();
let memoryToken: string | null = null; // used if localStorage is unavailable

function notify() {
  listeners.forEach((listener) => listener());
}

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return memoryToken;
    }
  },
  set(token: string | null) {
    memoryToken = token;
    try {
      if (token) localStorage.setItem(KEY, token);
      else localStorage.removeItem(KEY);
    } catch {
      // Private browsing: keep the in-memory copy.
    }
    notify();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    window.addEventListener("storage", listener); // changes from other tabs
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  },
};

let creating: Promise<string> | null = null;

/** Return the stored token, creating an anonymous participant on first use. */
export function ensureParticipant(): Promise<string> {
  const existing = tokenStore.get();
  if (existing) return Promise.resolve(existing);
  creating ??= rawRequest("/api/participants", { method: "POST" })
    .then((response) => readResponse<{ token: string }>(response))
    .then(({ token }) => {
      tokenStore.set(token);
      return token;
    })
    .finally(() => {
      creating = null;
    });
  return creating;
}

export async function participantRequest<T>(
  token: string,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("X-Participant-Token", token);
  try {
    return await readResponse<T>(await rawRequest(path, { ...options, headers }));
  } catch (error) {
    // The server no longer knows this token, so forget it.
    if (error instanceof ApiError && error.status === 401 && tokenStore.get() === token) {
      tokenStore.set(null);
    }
    throw error;
  }
}

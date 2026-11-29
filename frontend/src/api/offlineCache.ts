// Offline fallback for the participant view: remember the last good public GET
// response and serve it again when the network is unreachable, so the last loaded
// version of an event stays on screen instead of an error.
import { useSyncExternalStore } from "react";

const PREFIX = "last-good:";
const MAX_ENTRIES = 30;

type CacheEnvelope = { at: number; data: unknown };
type Listener = () => void;

let memory: Map<string, CacheEnvelope> | null = null;
let local: Storage | null | undefined;
let servedFromCache = false;
let online = typeof navigator === "undefined" ? true : navigator.onLine;
const listeners = new Set<Listener>();

if (typeof window !== "undefined") {
  window.addEventListener("online", () => setOnline(true));
  window.addEventListener("offline", () => setOnline(false));
}

function setOnline(value: boolean) {
  if (online === value) return;
  online = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while the tab is offline or the last refresh round fell back to the cache. */
export function useOfflineView(): boolean {
  const fromCache = useSyncExternalStore(subscribe, () => servedFromCache);
  const onlineNow = useSyncExternalStore(subscribe, () => online);
  return fromCache || !onlineNow;
}

/** A response arrived over the network, so the view is live again. */
export function markServedFresh() {
  if (!servedFromCache) return;
  servedFromCache = false;
  for (const listener of listeners) listener();
}

/** A refresh fell back to the stored copy, so the view shows the last good data. */
export function markServedFromCache() {
  if (servedFromCache) return;
  servedFromCache = true;
  for (const listener of listeners) listener();
}

function storage(): Storage | null {
  if (local !== undefined) return local;
  try {
    localStorage.setItem(`${PREFIX}probe`, "1");
    localStorage.removeItem(`${PREFIX}probe`);
    local = localStorage;
  } catch {
    // Private mode or blocked storage: keep the cache in memory for this session.
    local = null;
    memory = new Map();
  }
  return local;
}

function readEntry(key: string): CacheEnvelope | null {
  const fromMemory = memory?.get(key);
  if (fromMemory !== undefined) return fromMemory;
  const ls = storage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as CacheEnvelope);
  } catch {
    ls.removeItem(key);
    return null;
  }
}

function trim() {
  const ls = storage();
  if (!ls) return;
  const keys: string[] = [];
  for (let i = 0; i < ls.length; i += 1) {
    const key = ls.key(i);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  const entries = keys
    .map((key) => ({ key, at: readEntry(key)?.at ?? 0 }))
    .sort((a, b) => a.at - b.at);
  for (const { key } of entries.slice(0, Math.max(0, entries.length - MAX_ENTRIES))) {
    ls.removeItem(key);
  }
}

export function rememberResponse(path: string, data: unknown): void {
  const key = PREFIX + path;
  const entry: CacheEnvelope = { at: Date.now(), data };
  if (memory) {
    memory.set(key, entry);
    return;
  }
  const ls = storage();
  if (!ls) return;
  try {
    ls.setItem(key, JSON.stringify(entry));
    trim();
  } catch {
    // Out of quota (floor plans can be big): this session still uses the copy above.
    memory = new Map([[key, entry]]);
  }
}

export function recallResponse<T>(path: string): T | null {
  const entry = readEntry(PREFIX + path);
  return entry === null ? null : (entry.data as T);
}

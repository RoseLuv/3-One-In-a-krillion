// Which "Get ready" steps were done on this device. Nothing is sent to the server.
import { useSyncExternalStore } from "react";

export type ReadyStep = "calendar" | "route";

const listeners = new Set<() => void>();
const memory = new Set<string>(); // used if localStorage is unavailable
const keyFor = (slug: string, step: ReadyStep) => `ready:${slug}:${step}`;

function isDone(key: string): boolean {
  try {
    return memory.has(key) || localStorage.getItem(key) === "1";
  } catch {
    return memory.has(key);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function markDone(slug: string, step: ReadyStep) {
  const key = keyFor(slug, step);
  if (isDone(key)) return;
  memory.add(key);
  try {
    localStorage.setItem(key, "1");
  } catch {
    // The in-memory copy lasts for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function useDone(slug: string, step: ReadyStep): boolean {
  return useSyncExternalStore(subscribe, () => isDone(keyFor(slug, step)));
}

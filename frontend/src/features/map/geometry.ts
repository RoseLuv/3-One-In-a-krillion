// Drawing helpers only. Map shapes always come from the API; nothing here makes any up.
import type { Point, Session } from "../../api/types";
import { isLive } from "../../lib/time";

/** SVG path for a normalized polygon, scaled to the plan image's pixel size. */
export function polygonPath(polygon: Point[], width: number, height: number): string {
  return (
    polygon.map(([x, y], i) => `${i ? "L" : "M"}${x * width} ${y * height}`).join(" ") + " Z"
  );
}

export function liveRoomCodes(sessions: Session[], now: Date): Set<string> {
  return new Set(
    sessions.flatMap((s) => (s.room_code && isLive(s, now) ? [s.room_code] : [])),
  );
}

// Selected, live and idle differ in lightness and fill strength, not only in hue.
export const MAP_COLORS = {
  selected: "#c8137a",
  live: "#ff8fcb",
  idle: "#6d28d9",
  idle3d: "#dccbf7",
};

// Room colours the organiser has not chosen themselves. Saturated mid-tones that
// stay distinct at the map's low fill opacity and keep dark text readable.
const ROOM_PALETTE = [
  "#0e7490",
  "#a16207",
  "#15803d",
  "#b91c1c",
  "#6d28d9",
  "#0369a1",
  "#c2410c",
  "#4d7c0f",
  "#be185d",
  "#0f766e",
  "#7c3aed",
  "#b45309",
];

/** A stable colour for a room code, so a map looks the same on every reload. */
export function randomRoomColor(code: string): string {
  let hash = 0;
  for (let i = 0; i < code.length; i++) {
    hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
  }
  return ROOM_PALETTE[hash % ROOM_PALETTE.length];
}

export const isHexColor = (value: string | null | undefined): value is string =>
  !!value && /^#[0-9a-fA-F]{6}$/.test(value);

/** "#rrggbb" plus an alpha channel, for fills that keep the room's hue. */
export function hexWithAlpha(hex: string, alpha: number): string {
  const value = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex}${value}`;
}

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

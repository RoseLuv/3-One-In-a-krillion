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

export const MAP_COLORS = {
  selected: "#f59e0b",
  live: "#10b981",
  idle: "#6366f1",
  idle3d: "#94a3b8",
};

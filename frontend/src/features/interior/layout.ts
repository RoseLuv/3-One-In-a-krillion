// Room interior geometry, in metres inside the room's frame.
// Keep the seat rules in step with backend/app/services/layout.py: both sides must
// produce the same seats, so the capacity shown here is the capacity that is saved.
import type { ItemKind, LayoutItem, Point, RoomLayout, SeatingStyle } from "../../api/types";

export const THEATER_SEAT = 0.55;
export const THEATER_ROW = 0.95;
export const CLASSROOM_SEAT = 0.6;
export const CLASSROOM_ROW = 1.5;
export const BANQUET_PITCH = 3.0;
export const BANQUET_SEATS = 8;
export const AISLE = 1.2;

/** Default size (w x d), height and colour of each kind of object, in metres. */
export const CATALOG: Record<
  ItemKind,
  { label: string; w: number; d: number; h: number; color: string }
> = {
  stage: { label: "Stage", w: 6, d: 3, h: 0.6, color: "#3d1747" },
  screen: { label: "Screen", w: 4, d: 0.3, h: 2.4, color: "#1f2937" },
  lectern: { label: "Lectern", w: 0.6, d: 0.5, h: 1.1, color: "#9e0c5f" },
  table_round: { label: "Round table", w: 1.8, d: 1.8, h: 0.75, color: "#e7d7c1" },
  table_rect: { label: "Table", w: 1.8, d: 0.8, h: 0.75, color: "#e7d7c1" },
  bar: { label: "Bar", w: 4, d: 0.8, h: 1.1, color: "#6d28d9" },
  booth: { label: "Booth", w: 3, d: 2, h: 2.4, color: "#c8137a" },
  sofa: { label: "Sofa", w: 2, d: 0.9, h: 0.8, color: "#8b5cf6" },
  plant: { label: "Plant", w: 0.6, d: 0.6, h: 1.4, color: "#2f855a" },
  seating: { label: "Seating", w: 8, d: 6, h: 0.9, color: "#c8137a" },
};

export const SEATING_STYLES: { value: SeatingStyle; label: string }[] = [
  { value: "theater", label: "Theatre rows" },
  { value: "classroom", label: "Classroom" },
  { value: "banquet", label: "Banquet tables" },
];

export interface Frame {
  width: number;
  depth: number;
  polygon: Point[];
  /** Plan pixels of the frame's top-left corner, and metres per plan pixel. */
  originPx: Point;
  mPerPx: number;
}

/** Map a room's normalized polygon into metres, given the frame's real width. */
export function roomFrame(polygon: Point[], imageW: number, imageH: number, widthM: number): Frame {
  const xs = polygon.map((p) => p[0] * imageW);
  const ys = polygon.map((p) => p[1] * imageH);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const mPerPx = widthM / Math.max(Math.max(...xs) - minX, 1e-6);
  return {
    width: widthM,
    depth: (Math.max(...ys) - minY) * mPerPx,
    polygon: xs.map((x, i) => [(x - minX) * mPerPx, (ys[i] - minY) * mPerPx]),
    originPx: [minX, minY],
    mPerPx,
  };
}

export function pointInPolygon([x, y]: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
  }
  return inside;
}

/** Clockwise on screen, because y points down. */
export function rotate(x: number, y: number, degrees: number): Point {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

function spread(width: number, pitch: number, aisleEvery: number): number[] {
  const xs: number[] = [];
  let cursor = 0;
  for (;;) {
    if (aisleEvery && xs.length && xs.length % aisleEvery === 0) cursor += AISLE;
    if (cursor + pitch > width + 1e-9) break;
    xs.push(cursor + pitch / 2);
    cursor += pitch;
  }
  if (!xs.length) return [];
  const offset = (width - (xs[xs.length - 1] + pitch / 2)) / 2 - width / 2;
  return xs.map((x) => x + offset);
}

interface LocalSeat {
  x: number;
  y: number;
  /** Extra turn of the chair in its block, in degrees (banquet chairs face their table). */
  turn: number;
}

/** Seats in the block's own frame: centre origin, seats face -y (the block's front). */
export function localSeats(item: LayoutItem): LocalSeat[] {
  const style = item.style ?? "theater";
  const aisleEvery = item.aisle_every ?? 0;
  const seats: LocalSeat[] = [];
  if (style === "banquet") {
    const cols = Math.max(Math.floor(item.w / BANQUET_PITCH), 0);
    const rows = Math.max(Math.floor(item.d / BANQUET_PITCH), 0);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * BANQUET_PITCH - (cols * BANQUET_PITCH) / 2;
        const cy = (r + 0.5) * BANQUET_PITCH - (rows * BANQUET_PITCH) / 2;
        for (let k = 0; k < BANQUET_SEATS; k++) {
          const a = (2 * Math.PI * k) / BANQUET_SEATS;
          // Seat k sits at angle a from "up"; it faces the table centre.
          seats.push({ x: cx + 1.2 * Math.sin(a), y: cy - 1.2 * Math.cos(a), turn: (a * 180) / Math.PI + 180 });
        }
      }
    }
    return seats;
  }
  const classroom = style === "classroom";
  const [seat, row] = classroom ? [CLASSROOM_SEAT, CLASSROOM_ROW] : [THEATER_SEAT, THEATER_ROW];
  const xs = spread(item.w, seat, aisleEvery);
  const rows = Math.floor(item.d / row);
  for (let r = 0; r < rows; r++) {
    const y = -item.d / 2 + (r + 0.5) * row + (classroom ? 0.25 : 0);
    for (const x of xs) seats.push({ x, y, turn: 0 });
  }
  return seats;
}

export interface Seat {
  index: number;
  x: number;
  y: number;
  /** Direction the chair faces, as a rotation in degrees (0 = facing -y). */
  rot: number;
}

/** Every seat of a block in room metres, with a flag for seats outside the room. */
export function allSeats(item: LayoutItem, frame: Frame): (Seat & { inside: boolean })[] {
  return localSeats(item).map((s, index) => {
    const [rx, ry] = rotate(s.x, s.y, item.rot);
    const point: Point = [item.x + rx, item.y + ry];
    return { index, x: point[0], y: point[1], rot: item.rot + s.turn, inside: pointInPolygon(point, frame.polygon) };
  });
}

/** Seats that count: inside the room and not removed by hand. */
export function seatPositions(item: LayoutItem, frame: Frame): Seat[] {
  const removed = new Set(item.removed);
  return allSeats(item, frame).filter((s) => s.inside && !removed.has(s.index));
}

export function seatCount(layout: RoomLayout, frame: Frame): number {
  return layout.items
    .filter((i) => i.kind === "seating")
    .reduce((sum, i) => sum + seatPositions(i, frame).length, 0);
}

export interface Table {
  x: number;
  y: number;
  w: number;
  d: number;
  rot: number;
  round: boolean;
}

/** Tables that belong to a seating block (classroom rows, banquet rounds), in room metres.
 *  Tables whose centre is outside the room are left out, like their seats. */
export function blockTables(item: LayoutItem, frame: Frame): Table[] {
  const local: Omit<Table, "rot">[] = [];
  if (item.style === "banquet") {
    const cols = Math.max(Math.floor(item.w / BANQUET_PITCH), 0);
    const rows = Math.max(Math.floor(item.d / BANQUET_PITCH), 0);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        local.push({
          x: (c + 0.5) * BANQUET_PITCH - (cols * BANQUET_PITCH) / 2,
          y: (r + 0.5) * BANQUET_PITCH - (rows * BANQUET_PITCH) / 2,
          w: 1.8,
          d: 1.8,
          round: true,
        });
      }
    }
  } else if (item.style === "classroom") {
    const xs = spread(item.w, CLASSROOM_SEAT, item.aisle_every ?? 0);
    const rows = Math.floor(item.d / CLASSROOM_ROW);
    // A table runs in front of each unbroken stretch of seats.
    const runs: [number, number][] = [];
    for (const x of xs) {
      const last = runs[runs.length - 1];
      if (last && x - last[1] < CLASSROOM_SEAT * 1.5) last[1] = x;
      else runs.push([x, x]);
    }
    for (let r = 0; r < rows; r++) {
      const y = -item.d / 2 + (r + 0.5) * CLASSROOM_ROW + 0.25 - 0.55;
      for (const [a, b] of runs) {
        local.push({ x: (a + b) / 2, y, w: b - a + CLASSROOM_SEAT, d: 0.5, round: false });
      }
    }
  }
  return local
    .map((t) => {
      const [rx, ry] = rotate(t.x, t.y, item.rot);
      return { ...t, x: item.x + rx, y: item.y + ry, rot: item.rot };
    })
    .filter((t) => pointInPolygon([t.x, t.y], frame.polygon));
}

/** Corners of an item's rotated rectangle, in room metres. */
export function itemCorners(item: Pick<LayoutItem, "x" | "y" | "w" | "d" | "rot">): Point[] {
  return (
    [
      [-item.w / 2, -item.d / 2],
      [item.w / 2, -item.d / 2],
      [item.w / 2, item.d / 2],
      [-item.w / 2, item.d / 2],
    ] as Point[]
  ).map(([x, y]) => {
    const [rx, ry] = rotate(x, y, item.rot);
    return [item.x + rx, item.y + ry];
  });
}

export function newItem(kind: ItemKind, frame: Frame, existing: LayoutItem[]): LayoutItem {
  const spec = CATALOG[kind];
  let n = existing.length + 1;
  while (existing.some((i) => i.id === `item-${n}`)) n++;
  const w = Math.min(spec.w, frame.width * 0.8);
  const d = Math.min(spec.d, frame.depth * 0.8);
  return {
    id: `item-${n}`,
    kind,
    x: frame.width / 2,
    y: frame.depth / 2,
    w,
    d,
    rot: 0,
    label: null,
    style: kind === "seating" ? "theater" : null,
    aisle_every: kind === "seating" ? 0 : null,
    removed: [],
  };
}

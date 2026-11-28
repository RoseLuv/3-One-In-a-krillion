// Pure changes to a floor drawing. Each returns a new drawing.
import type { Drawing, Point } from "../../api/types";

export type Selection = { type: "wall" | "column" | "label"; index: number } | null;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Five decimals is finer than one pixel on any plan we accept. */
export const tidy = ([x, y]: Point): Point => [
  Math.round(clamp(x) * 1e5) / 1e5,
  Math.round(clamp(y) * 1e5) / 1e5,
];

const replaceAt = <T>(list: T[], index: number, value: T) =>
  list.map((item, i) => (i === index ? value : item));

const removeAt = <T>(list: T[], index: number) => list.filter((_, i) => i !== index);

export function remove(drawing: Drawing, target: NonNullable<Selection>): Drawing {
  const { type, index } = target;
  if (type === "wall") return { ...drawing, walls: removeAt(drawing.walls, index) };
  if (type === "column") return { ...drawing, columns: removeAt(drawing.columns, index) };
  return { ...drawing, labels: removeAt(drawing.labels, index) };
}

/** Move a whole element. The shift is limited so that its shape never gets squashed. */
export function move(
  drawing: Drawing,
  target: NonNullable<Selection>,
  dx: number,
  dy: number,
): Drawing {
  const { type, index } = target;
  const points =
    type === "wall"
      ? drawing.walls[index].points
      : [type === "column" ? drawing.columns[index] : drawing.labels[index].at];
  const limit = (delta: number, values: number[]) =>
    Math.min(1 - Math.max(...values), Math.max(-Math.min(...values), delta));
  const sx = limit(dx, points.map((p) => p[0]));
  const sy = limit(dy, points.map((p) => p[1]));
  const shift = ([x, y]: Point) => tidy([x + sx, y + sy]);

  if (type === "wall") {
    const wall = drawing.walls[index];
    return {
      ...drawing,
      walls: replaceAt(drawing.walls, index, { ...wall, points: wall.points.map(shift) }),
    };
  }
  if (type === "column") {
    return {
      ...drawing,
      columns: replaceAt(drawing.columns, index, shift(drawing.columns[index])),
    };
  }
  const label = drawing.labels[index];
  return {
    ...drawing,
    labels: replaceAt(drawing.labels, index, { ...label, at: shift(label.at) }),
  };
}

const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

export function moveVertex(
  drawing: Drawing,
  wallIndex: number,
  vertex: number,
  to: Point,
): Drawing {
  const wall = drawing.walls[wallIndex];
  const last = wall.points.length - 1;
  // A closed loop repeats its first point at the end, so both ends move together.
  const closed = last > 1 && same(wall.points[0], wall.points[last]);
  const moves = (i: number) =>
    i === vertex || (closed && (vertex === 0 || vertex === last) && (i === 0 || i === last));
  const points = wall.points.map((p, i) => (moves(i) ? tidy(to) : p));
  return { ...drawing, walls: replaceAt(drawing.walls, wallIndex, { ...wall, points }) };
}

export function updateWall(
  drawing: Drawing,
  index: number,
  change: Partial<Drawing["walls"][number]>,
): Drawing {
  return {
    ...drawing,
    walls: replaceAt(drawing.walls, index, { ...drawing.walls[index], ...change }),
  };
}

export function renameLabel(drawing: Drawing, index: number, text: string): Drawing {
  return {
    ...drawing,
    labels: replaceAt(drawing.labels, index, { ...drawing.labels[index], text }),
  };
}

/** Every corner and column, except those of the element being dragged. */
export function snapTargets(drawing: Drawing, skip: Selection): Point[] {
  return [
    ...drawing.walls.flatMap((wall, i) =>
      skip?.type === "wall" && skip.index === i ? [] : wall.points,
    ),
    ...drawing.columns.filter((_, i) => !(skip?.type === "column" && skip.index === i)),
  ];
}

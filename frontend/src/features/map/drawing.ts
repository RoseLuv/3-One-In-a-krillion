// The organiser's floor drawing: styles, and reading a drawing from a file.
import type { Drawing, Point, WallKind } from "../../api/types";

export const EMPTY_DRAWING: Drawing = { walls: [], columns: [], labels: [] };

export const hasContent = (drawing: Drawing | null | undefined): drawing is Drawing =>
  !!drawing && drawing.walls.length + drawing.columns.length + drawing.labels.length > 0;

/** Sizes as a share of the plan's width, so every plan resolution looks alike. */
export const WALL_WIDTH: Record<WallKind, number> = {
  outer: 0.0039,
  inner: 0.0026,
  detail: 0.0012,
};
export const COLUMN_SIZE = 0.0078;
export const LABEL_SIZE = 0.011;

export const WALL_COLOR: Record<WallKind, string> = {
  outer: "#4a2a55",
  inner: "#4a2a55",
  detail: "#c9b8d1",
};

export const WALL_KINDS: { value: WallKind; label: string }[] = [
  { value: "outer", label: "Outer wall" },
  { value: "inner", label: "Inner wall" },
  { value: "detail", label: "Thin line" },
];

function isPoint(value: unknown): value is Point {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((n) => typeof n === "number" && n >= 0 && n <= 1)
  );
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Read an exported drawing. Anything unexpected is refused rather than guessed at. */
export function parseDrawing(text: string): Drawing {
  const bad = () => new Error("This file is not a floor drawing.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw bad();
  }
  if (!isObject(data)) throw bad();
  const { walls, columns, labels } = data;
  if (!Array.isArray(walls) || !Array.isArray(columns) || !Array.isArray(labels)) throw bad();

  return {
    walls: walls.map((wall: unknown) => {
      if (!isObject(wall)) throw bad();
      const { kind, points } = wall;
      if (kind !== "outer" && kind !== "inner" && kind !== "detail") throw bad();
      if (!Array.isArray(points) || points.length < 2 || !points.every(isPoint)) throw bad();
      return { kind, points };
    }),
    columns: columns.map((column: unknown) => {
      if (!isPoint(column)) throw bad();
      return column;
    }),
    labels: labels.map((label: unknown) => {
      if (!isObject(label) || !isPoint(label.at) || typeof label.text !== "string") throw bad();
      return { at: label.at, text: label.text.slice(0, 60) };
    }),
  };
}

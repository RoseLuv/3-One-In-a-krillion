import type { Drawing, Point } from "../../api/types";
import { COLUMN_SIZE, LABEL_SIZE, WALL_COLOR, WALL_WIDTH } from "./drawing";

export const linePoints = (points: Point[], width: number, height: number) =>
  points.map(([x, y]) => `${x * width},${y * height}`).join(" ");

/** The floor drawing as SVG, in the plan's pixel coordinates. It ignores the pointer. */
export function DrawingLayer({
  drawing,
  width,
  height,
}: {
  drawing: Drawing | null;
  width: number;
  height: number;
}) {
  if (!drawing) return null;
  const column = COLUMN_SIZE * width;
  return (
    <g className="pointer-events-none">
      {drawing.walls.map((wall, i) => (
        <polyline
          key={i}
          points={linePoints(wall.points, width, height)}
          fill="none"
          stroke={WALL_COLOR[wall.kind]}
          strokeWidth={WALL_WIDTH[wall.kind] * width}
          strokeLinecap="square"
        />
      ))}
      {drawing.columns.map(([x, y], i) => (
        <rect
          key={i}
          x={x * width - column / 2}
          y={y * height - column / 2}
          width={column}
          height={column}
          rx={column / 9}
          fill={WALL_COLOR.outer}
        />
      ))}
      {drawing.labels.map((label, i) => (
        <text
          key={i}
          x={label.at[0] * width}
          y={label.at[1] * height}
          fontSize={LABEL_SIZE * width}
          textAnchor="middle"
          dominantBaseline="middle"
          className="fill-muted font-semibold"
        >
          {label.text}
        </text>
      ))}
    </g>
  );
}

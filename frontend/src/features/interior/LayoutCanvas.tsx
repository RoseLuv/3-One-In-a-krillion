import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { LayoutItem, Point, RoomLayout } from "../../api/types";
import { allSeats, blockTables, CATALOG, type Frame, itemCorners, rotate } from "./layout";

/** Snap to 5 cm so dragged objects line up. */
const snap = (v: number) => Math.round(v / 0.05) * 0.05;
const path = (points: Point[]) => points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") + " Z";

interface Props {
  layout: RoomLayout;
  frame: Frame;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (items: LayoutItem[]) => void;
}

/** Top view of a room in metres. Drag objects to move them; click a seat to take it out. */
export function LayoutCanvas({ layout, frame, selectedId, onSelect, onChange }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const pad = 1;

  const toMetres = (event: ReactPointerEvent): Point => {
    const el = svg.current!;
    const point = el.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const p = point.matrixTransform(el.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };

  const update = (id: string, change: Partial<LayoutItem>) =>
    onChange(layout.items.map((i) => (i.id === id ? { ...i, ...change } : i)));

  const startDrag = (event: ReactPointerEvent, item: LayoutItem) => {
    event.stopPropagation();
    onSelect(item.id);
    const [x, y] = toMetres(event);
    setDrag({ id: item.id, dx: item.x - x, dy: item.y - y });
    svg.current?.setPointerCapture(event.pointerId);
  };

  const toggleSeat = (event: ReactPointerEvent, item: LayoutItem, index: number) => {
    if (item.id !== selectedId) return; // the first click selects the block
    event.stopPropagation();
    const removed = item.removed.includes(index)
      ? item.removed.filter((i) => i !== index)
      : [...item.removed, index];
    update(item.id, { removed });
  };

  // Ordered so seating sits below the other objects, and the selected item on top.
  const items = [...layout.items].sort(
    (a, b) =>
      Number(a.kind !== "seating") - Number(b.kind !== "seating") ||
      Number(a.id === selectedId) - Number(b.id === selectedId),
  );

  return (
    <svg
      ref={svg}
      viewBox={`${-pad} ${-pad} ${frame.width + 2 * pad} ${frame.depth + 2 * pad}`}
      className="max-h-[62vh] w-full touch-none rounded-card border border-line bg-ground select-none"
      onPointerDown={() => onSelect(null)}
      onPointerMove={(event) => {
        if (!drag) return;
        const [x, y] = toMetres(event);
        update(drag.id, { x: snap(x + drag.dx), y: snap(y + drag.dy) });
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      {/* 1 m grid */}
      <g stroke="#eeddea" strokeWidth={0.02}>
        {Array.from({ length: Math.floor(frame.width) + 1 }, (_, i) => (
          <line key={`v${i}`} x1={i} y1={0} x2={i} y2={frame.depth} />
        ))}
        {Array.from({ length: Math.floor(frame.depth) + 1 }, (_, i) => (
          <line key={`h${i}`} x1={0} y1={i} x2={frame.width} y2={i} />
        ))}
      </g>
      <path d={path(frame.polygon)} fill="white" fillOpacity={0.85} stroke="#3d1747" strokeWidth={0.12} />

      {items.map((item) => {
        const selected = item.id === selectedId;
        const spec = CATALOG[item.kind];
        if (item.kind === "seating") {
          const removed = new Set(item.removed);
          return (
            <g key={item.id}>
              <path
                d={path(itemCorners(item))}
                fill={selected ? "#fce4f1" : "transparent"}
                stroke={selected ? "#c8137a" : "#c8137a88"}
                strokeWidth={selected ? 0.08 : 0.05}
                strokeDasharray="0.3 0.2"
                className="cursor-move"
                onPointerDown={(e) => startDrag(e, item)}
              />
              {blockTables(item, frame).map((t, i) =>
                t.round ? (
                  <circle key={i} cx={t.x} cy={t.y} r={t.w / 2} fill="#e7d7c1" pointerEvents="none" />
                ) : (
                  <path key={i} d={path(itemCorners(t))} fill="#e7d7c1" pointerEvents="none" />
                ),
              )}
              {allSeats(item, frame).map((seat) => {
                if (!seat.inside) return null;
                const out = removed.has(seat.index);
                if (out && !selected) return null;
                // The chair back sits behind the sitter, who faces -y.
                const [bx, by] = rotate(0, 0.17, seat.rot);
                return (
                  <g
                    key={seat.index}
                    className={selected ? "cursor-pointer" : "cursor-move"}
                    onPointerDown={(e) => (selected ? toggleSeat(e, item, seat.index) : startDrag(e, item))}
                  >
                    <rect
                      x={seat.x - 0.22}
                      y={seat.y - 0.22}
                      width={0.44}
                      height={0.44}
                      rx={0.08}
                      transform={`rotate(${seat.rot} ${seat.x} ${seat.y})`}
                      fill={out ? "white" : "#c8137a"}
                      stroke={out ? "#c8137a" : "none"}
                      strokeWidth={0.04}
                      strokeDasharray={out ? "0.08 0.06" : undefined}
                    />
                    {!out && <circle cx={seat.x + bx} cy={seat.y + by} r={0.07} fill="#9e0c5f" pointerEvents="none" />}
                  </g>
                );
              })}
            </g>
          );
        }
        const round = item.kind === "table_round" || item.kind === "plant";
        return (
          <g key={item.id} className="cursor-move" onPointerDown={(e) => startDrag(e, item)}>
            {round ? (
              <ellipse
                cx={item.x}
                cy={item.y}
                rx={item.w / 2}
                ry={item.d / 2}
                fill={spec.color}
                fillOpacity={0.85}
                stroke={selected ? "#c8137a" : "white"}
                strokeWidth={selected ? 0.12 : 0.05}
              />
            ) : (
              <path
                d={path(itemCorners(item))}
                fill={spec.color}
                fillOpacity={0.85}
                stroke={selected ? "#c8137a" : "white"}
                strokeWidth={selected ? 0.12 : 0.05}
              />
            )}
            {item.w >= 1.5 && (
              <text
                x={item.x}
                y={item.y}
                fontSize={Math.min(0.45, item.d * 0.5, item.w / 6)}
                textAnchor="middle"
                dominantBaseline="central"
                fill="white"
                fontWeight={600}
                pointerEvents="none"
              >
                {item.label || spec.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

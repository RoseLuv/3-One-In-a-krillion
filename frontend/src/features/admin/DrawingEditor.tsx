import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { adminRequest } from "../../api/admin";
import type { AdminFloorPlan, Drawing, Point, WallKind } from "../../api/types";
import { MinusIcon, PlusIcon, TrashIcon } from "../../components/icons";
import { ErrorNote, Field } from "../../components/ui";
import {
  COLUMN_SIZE,
  EMPTY_DRAWING,
  hasContent,
  LABEL_SIZE,
  parseDrawing,
  WALL_COLOR,
  WALL_KINDS,
  WALL_WIDTH,
} from "../map/drawing";
import { DrawingLayer, linePoints } from "../map/DrawingLayer";
import { polygonPath } from "../map/geometry";
import {
  move,
  moveVertex,
  remove,
  renameLabel,
  snapTargets,
  tidy,
  updateWall,
  type Selection,
} from "./drawingEdits";
import { OriginalPlanControls, useOriginalPlan } from "./OriginalPlan";
import { useAdminMutation } from "./useAdminMutation";
import { useDrawingHistory } from "./useDrawingHistory";

type Tool = "select" | "wall" | "room" | "line" | "column" | "text" | "erase";

const TOOLS: { value: Tool; label: string; hint: string }[] = [
  {
    value: "select",
    label: "Select",
    hint: "Click to select. Drag to move it, or drag a square handle to move one corner.",
  },
  {
    value: "wall",
    label: "Wall",
    hint: "Click each corner. Enter or double-click finishes. Click the first point to close.",
  },
  { value: "room", label: "Box", hint: "Drag to draw four walls at once." },
  {
    value: "line",
    label: "Thin line",
    hint: "For stairs and railings. Click points, then press Enter or double-click.",
  },
  { value: "column", label: "Column", hint: "Click to place a column." },
  { value: "text", label: "Text", hint: "Click to place a label, then type it." },
  { value: "erase", label: "Erase", hint: "Click anything to remove it." },
];

const SNAP_PX = 8; // how close, on screen, a point must be to snap
const DUPLICATE_PX = 6; // ignores the second click of a double-click

type Draft =
  | { kind: "path"; points: Point[]; cursor: Point }
  | { kind: "box"; start: Point; end: Point };

interface Drag {
  before: Drawing;
  target: NonNullable<Selection>;
  /** Set when one corner of a wall is being dragged. */
  vertex: number | null;
  start: Point;
  moved: boolean;
}

/** Draw the floor that participants will see, optionally tracing the uploaded plan. */
export function DrawingEditor({
  eventId,
  plan,
  onDirtyChange,
}: {
  eventId: number;
  plan: AdminFloorPlan;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { drawing, ...history } = useDrawingHistory(plan.drawing ?? EMPTY_DRAWING);
  const [saved, setSaved] = useState(() => JSON.stringify(plan.drawing ?? EMPTY_DRAWING));
  const [tool, setTool] = useState<Tool>("select");
  const [wallKind, setWallKind] = useState<WallKind>("inner");
  const [selection, setSelection] = useState<Selection>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [snap, setSnap] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [screenWidth, setScreenWidth] = useState(plan.image_w);
  const [importError, setImportError] = useState<unknown>(null);
  const drag = useRef<Drag | null>(null);
  /** True once the current visit to the label field has made its undo step. */
  const labelRecorded = useRef(false);
  const observer = useRef<ResizeObserver | null>(null);
  const original = useOriginalPlan(plan.id);

  const W = plan.image_w;
  const H = plan.image_h;
  const unit = W / screenWidth; // plan pixels per screen pixel
  const dirty = JSON.stringify(drawing) !== saved;

  // Undo can remove the element that was selected.
  const wall = selection?.type === "wall" ? drawing.walls[selection.index] : undefined;
  const label = selection?.type === "label" ? drawing.labels[selection.index] : undefined;
  const column = selection?.type === "column" ? drawing.columns[selection.index] : undefined;
  const selected = wall || label || column ? selection : null;

  const measure = useCallback((svg: SVGSVGElement | null) => {
    observer.current?.disconnect();
    if (!svg) return;
    observer.current = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setScreenWidth(entry.contentRect.width);
    });
    observer.current.observe(svg);
  }, []);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = useAdminMutation(
    eventId,
    (next: Drawing) =>
      adminRequest<AdminFloorPlan>(`/floor-plans/${plan.id}/drawing`, {
        method: "PUT",
        // A label with no text is dropped rather than sent.
        json: { ...next, labels: next.labels.filter((l) => l.text.trim()) },
      }),
    (result) => {
      const next = result.drawing ?? EMPTY_DRAWING;
      history.preview(next);
      setSaved(JSON.stringify(next));
      setSelection(null);
    },
  );

  const screenDistance = (a: Point, b: Point) =>
    Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H) / unit;

  /** Snap to a nearby corner, else keep a nearly straight line straight. */
  const snapped = (point: Point, from: Point | null, skip: Selection = null): Point => {
    if (!snap) return tidy(point);
    const near = snapTargets(drawing, skip)
      .map((target) => ({ target, distance: screenDistance(point, target) }))
      .filter((c) => c.distance <= SNAP_PX)
      .sort((a, b) => a.distance - b.distance)[0];
    if (near) return near.target;
    if (!from) return tidy(point);
    const [x, y] = point;
    return tidy([
      (Math.abs(x - from[0]) * W) / unit <= SNAP_PX ? from[0] : x,
      (Math.abs(y - from[1]) * H) / unit <= SNAP_PX ? from[1] : y,
    ]);
  };

  const pointFrom = (event: { clientX: number; clientY: number; currentTarget: Element }): Point => {
    const rect = (
      event.currentTarget instanceof SVGSVGElement
        ? event.currentTarget
        : (event.currentTarget as SVGElement).ownerSVGElement!
    ).getBoundingClientRect();
    return tidy([
      (event.clientX - rect.left) / rect.width,
      (event.clientY - rect.top) / rect.height,
    ]);
  };

  const finishPath = (points: Point[]) => {
    if (points.length >= 2) {
      const kind: WallKind = tool === "line" ? "detail" : wallKind;
      history.commit({ ...drawing, walls: [...drawing.walls, { kind, points }] });
    }
    setDraft(null);
  };

  const chooseTool = (next: Tool) => {
    setTool(next);
    setDraft(null);
    if (next !== "select") setSelection(null);
  };

  const deleteSelected = () => {
    if (!selected) return;
    history.commit(remove(drawing, selected));
    setSelection(null);
  };

  // Keyboard: finish or cancel a line, delete, undo and redo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, select, textarea")) return;
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (command && (key === "z" || key === "y")) {
        event.preventDefault();
        setDraft(null);
        if (key === "y" || event.shiftKey) history.redo();
        else history.undo();
      } else if (draft?.kind === "path" && event.key === "Enter") {
        event.preventDefault();
        finishPath(draft.points);
      } else if (draft && event.key === "Escape") {
        setDraft(null);
      } else if (draft?.kind === "path" && event.key === "Backspace") {
        event.preventDefault();
        const points = draft.points.slice(0, -1);
        setDraft(points.length ? { ...draft, points } : null);
      } else if (selected && (event.key === "Delete" || event.key === "Backspace")) {
        event.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** Pressing on an element: select and start dragging it, or erase it. */
  const press = (
    event: PointerEvent<SVGElement>,
    target: NonNullable<Selection>,
    vertex: number | null = null,
  ) => {
    if (tool === "erase") {
      event.stopPropagation();
      history.commit(remove(drawing, target));
      return;
    }
    if (tool !== "select") return; // drawing tools may start on top of an element
    event.stopPropagation();
    setSelection(target);
    drag.current = { before: drawing, target, vertex, start: pointFrom(event), moved: false };
    event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (tool === "room") {
      const start = snapped(pointFrom(event), null);
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraft({ kind: "box", start, end: start });
    } else if (tool === "select") {
      setSelection(null); // elements stop propagation
    }
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = pointFrom(event);
    const dragging = drag.current;
    if (dragging) {
      // A small wobble while clicking is not a move.
      if (!dragging.moved && screenDistance(point, dragging.start) < 3) return;
      dragging.moved = true;
      history.preview(
        dragging.vertex === null
          ? move(
              dragging.before,
              dragging.target,
              point[0] - dragging.start[0],
              point[1] - dragging.start[1],
            )
          : moveVertex(
              dragging.before,
              dragging.target.index,
              dragging.vertex,
              snapped(point, null, dragging.target),
            ),
      );
    } else if (draft?.kind === "path") {
      setDraft({ ...draft, cursor: snapped(point, draft.points[draft.points.length - 1]) });
    } else if (draft?.kind === "box") {
      setDraft({ ...draft, end: snapped(point, null) });
    }
  };

  const onPointerUp = () => {
    if (drag.current) {
      if (drag.current.moved) history.record(drag.current.before);
      drag.current = null;
      return;
    }
    if (draft?.kind !== "box") return;
    const [x0, y0] = draft.start;
    const [x1, y1] = draft.end;
    if (screenDistance([x0, y0], [x1, y0]) > 4 && screenDistance([x0, y0], [x0, y1]) > 4) {
      const points: Point[] = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ];
      history.commit({ ...drawing, walls: [...drawing.walls, { kind: wallKind, points }] });
    }
    setDraft(null);
  };

  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    const raw = pointFrom(event);
    if (tool === "column") {
      history.commit({ ...drawing, columns: [...drawing.columns, snapped(raw, null)] });
    } else if (tool === "text") {
      history.commit({ ...drawing, labels: [...drawing.labels, { at: raw, text: "Label" }] });
      setSelection({ type: "label", index: drawing.labels.length });
      setTool("select");
    } else if (tool === "wall" || tool === "line") {
      if (draft?.kind !== "path") {
        const first = snapped(raw, null);
        setDraft({ kind: "path", points: [first], cursor: first });
        return;
      }
      const { points } = draft;
      const point = snapped(raw, points[points.length - 1]);
      if (points.length >= 3 && screenDistance(point, points[0]) <= SNAP_PX) {
        finishPath([...points, points[0]]);
      } else if (screenDistance(point, points[points.length - 1]) >= DUPLICATE_PX) {
        // The server allows 500 points in one wall.
        if (points.length >= 499) finishPath([...points, point]);
        else setDraft({ ...draft, points: [...points, point], cursor: point });
      }
    }
  };

  /** Applied as it is typed, so nothing is lost; one visit to the field is one undo step. */
  const editLabel = (index: number, text: string) => {
    const next = renameLabel(drawing, index, text);
    if (labelRecorded.current) history.preview(next);
    else history.commit(next);
    labelRecorded.current = true;
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = ""; // so the same file can be chosen again
    if (!file) return;
    setImportError(null);
    try {
      const next = parseDrawing(await file.text());
      if (hasContent(drawing) && !window.confirm("Replace the current drawing with this file?")) {
        return;
      }
      history.commit(next);
      setSelection(null);
      setDraft(null);
    } catch (error) {
      setImportError(error);
    }
  };

  const exportFile = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(drawing)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `floor-drawing-level-${plan.level}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const stepZoom = (by: number) => setZoom((z) => Math.min(6, Math.max(1, z + by)));
  const squareButton =
    "flex size-11 items-center justify-center rounded-control border border-line bg-white disabled:opacity-40";
  const hint = TOOLS.find((t) => t.value === tool)!.hint;
  const taggedShapes = plan.geometry?.rooms ?? [];
  /** A wide invisible stroke, so that thin lines are easy to hit. */
  const hitWidth = (kind: WallKind) => Math.max(WALL_WIDTH[kind] * W, 10 * unit);
  const interactive = tool === "select" || tool === "erase";
  const hitCursor = tool === "erase" ? "cursor-pointer" : "cursor-move";

  return (
    <div className="space-y-3 rounded-panel border border-line bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Drawing tool" className="flex flex-wrap gap-2">
          {TOOLS.map(({ value, label: name }) => (
            <button
              key={value}
              aria-pressed={tool === value}
              className={tool === value ? "btn-dark" : "btn-outline"}
              onClick={() => chooseTool(value)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button className="btn-outline" disabled={!history.canUndo} onClick={history.undo}>
            Undo
          </button>
          <button className="btn-outline" disabled={!history.canRedo} onClick={history.redo}>
            Redo
          </button>
          <button
            className={squareButton}
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => stepZoom(-0.5)}
          >
            <MinusIcon className="size-4" />
          </button>
          <span className="w-11 text-center text-xs font-semibold">{Math.round(zoom * 100)}%</span>
          <button
            className={squareButton}
            aria-label="Zoom in"
            disabled={zoom >= 6}
            onClick={() => stepZoom(0.5)}
          >
            <PlusIcon className="size-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-60 flex-1 text-xs text-muted">{hint}</p>
        {(tool === "wall" || tool === "room") && (
          <label className="flex items-center gap-2 text-xs font-semibold">
            Draw as
            <select
              className="input w-auto"
              value={wallKind}
              onChange={(e) => setWallKind(e.target.value as WallKind)}
            >
              {WALL_KINDS.filter((k) => k.value !== "detail").map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex min-h-11 items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
          Snap to corners and straight lines
        </label>
      </div>

      {!plan.is_blank && <OriginalPlanControls plan={original} />}

      {selected && (
        <div className="flex flex-wrap items-end gap-3 rounded-card border-[1.5px] border-magenta p-3">
          {wall && (
            <label className="text-xs font-semibold">
              <span className="mb-1 block">Selected line</span>
              <select
                className="input"
                value={wall.kind}
                onChange={(e) =>
                  history.commit(
                    updateWall(drawing, selected.index, { kind: e.target.value as WallKind }),
                  )
                }
              >
                {WALL_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {label && (
            <Field label="Label text" className="min-w-48 flex-1">
              <input
                key={selected.index}
                autoFocus
                className="input"
                maxLength={60}
                value={label.text}
                onChange={(e) => editLabel(selected.index, e.target.value)}
                onFocus={() => (labelRecorded.current = false)}
              />
            </Field>
          )}
          {column && <p className="min-h-11 content-center text-sm font-semibold">Column</p>}
          <button className="btn-danger" onClick={deleteSelected}>
            <TrashIcon className="size-4" />
            Delete
          </button>
        </div>
      )}

      <div className="max-h-[70vh] overflow-auto rounded-card border border-line bg-[#fbf7fa]">
        <svg
          ref={measure}
          viewBox={`0 0 ${W} ${H}`}
          role="application"
          aria-label="Floor drawing canvas"
          className={`block h-auto select-none ${
            tool === "select" ? "" : "cursor-crosshair touch-none"
          }`}
          style={{ width: `${zoom * 100}%` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            if (drag.current) history.preview(drag.current.before);
            drag.current = null;
            setDraft(null);
          }}
          onClick={onClick}
          onDoubleClick={() => draft?.kind === "path" && finishPath(draft.points)}
        >
          <rect width={W} height={H} fill="#ffffff" />
          {original.url && (
            <image href={original.url} width={W} height={H} opacity={original.opacity} />
          )}
          {/* Built room shapes, as a guide to where walls belong. */}
          {taggedShapes.map((room) => (
            <path
              key={room.code}
              d={polygonPath(room.polygon, W, H)}
              fill="#6d28d9"
              fillOpacity={0.06}
              className="pointer-events-none"
            />
          ))}
          <DrawingLayer drawing={drawing} width={W} height={H} />

          {/* Invisible hit areas over each element. */}
          <g className={interactive ? "" : "pointer-events-none"}>
            {drawing.walls.map((item, index) => (
              <polyline
                key={index}
                points={linePoints(item.points, W, H)}
                fill="none"
                stroke="transparent"
                strokeWidth={hitWidth(item.kind)}
                className={hitCursor}
                onPointerDown={(e) => press(e, { type: "wall", index })}
                onClick={(e) => e.stopPropagation()}
              />
            ))}
            {drawing.columns.map(([x, y], index) => (
              <circle
                key={index}
                cx={x * W}
                cy={y * H}
                r={Math.max((COLUMN_SIZE * W) / 1.4, 8 * unit)}
                fill="transparent"
                className={hitCursor}
                onPointerDown={(e) => press(e, { type: "column", index })}
                onClick={(e) => e.stopPropagation()}
              />
            ))}
            {drawing.labels.map((item, index) => {
              const width = Math.max(item.text.length * LABEL_SIZE * W * 0.65, 24 * unit);
              const height = Math.max(LABEL_SIZE * W * 1.5, 18 * unit);
              return (
                <rect
                  key={index}
                  x={item.at[0] * W - width / 2}
                  y={item.at[1] * H - height / 2}
                  width={width}
                  height={height}
                  fill="transparent"
                  className={hitCursor}
                  onPointerDown={(e) => press(e, { type: "label", index })}
                  onClick={(e) => e.stopPropagation()}
                />
              );
            })}
          </g>

          {wall && selected && (
            <>
              <polyline
                points={linePoints(wall.points, W, H)}
                fill="none"
                stroke="#c8137a"
                strokeWidth={Math.max(WALL_WIDTH[wall.kind] * W, 3 * unit)}
                className="pointer-events-none"
              />
              {wall.points.map(([x, y], vertex) => (
                <rect
                  key={vertex}
                  x={x * W - 5 * unit}
                  y={y * H - 5 * unit}
                  width={10 * unit}
                  height={10 * unit}
                  fill="white"
                  stroke="#c8137a"
                  strokeWidth={2 * unit}
                  className="cursor-move touch-none"
                  onPointerDown={(e) => press(e, { type: "wall", index: selected.index }, vertex)}
                  onClick={(e) => e.stopPropagation()}
                />
              ))}
            </>
          )}
          {(column || label) && (
            <circle
              cx={(column ?? label!.at)[0] * W}
              cy={(column ?? label!.at)[1] * H}
              r={12 * unit}
              fill="none"
              stroke="#c8137a"
              strokeWidth={2 * unit}
              className="pointer-events-none"
            />
          )}

          {draft?.kind === "path" && (
            <g className="pointer-events-none">
              <polyline
                points={linePoints([...draft.points, draft.cursor], W, H)}
                fill="none"
                stroke="#c8137a"
                strokeWidth={2 * unit}
              />
              {draft.points.map(([x, y], i) => (
                <circle key={i} cx={x * W} cy={y * H} r={3.5 * unit} fill="#c8137a" />
              ))}
            </g>
          )}
          {draft?.kind === "box" && (
            <rect
              x={Math.min(draft.start[0], draft.end[0]) * W}
              y={Math.min(draft.start[1], draft.end[1]) * H}
              width={Math.abs(draft.end[0] - draft.start[0]) * W}
              height={Math.abs(draft.end[1] - draft.start[1]) * H}
              fill="none"
              stroke={WALL_COLOR[wallKind]}
              strokeWidth={WALL_WIDTH[wallKind] * W}
              className="pointer-events-none"
            />
          )}
        </svg>
      </div>

      <ErrorNote error={importError ?? save.error} />
      <footer className="flex flex-wrap items-center gap-2">
        <label className="btn-outline cursor-pointer focus-within:ring-2 focus-within:ring-violet">
          Import drawing
          <input type="file" accept=".json,application/json" className="sr-only" onChange={importFile} />
        </label>
        <button className="btn-outline" disabled={!hasContent(drawing)} onClick={exportFile}>
          Export drawing
        </button>
        <button
          className="btn-danger"
          disabled={!hasContent(drawing)}
          onClick={() => {
            if (window.confirm("Remove everything from this drawing? You can undo this.")) {
              history.commit(EMPTY_DRAWING);
              setSelection(null);
            }
          }}
        >
          Clear
        </button>
        <p className="ml-auto text-xs text-muted">
          Participants see saved changes. No rebuild is needed.
        </p>
        <button
          className="btn-primary"
          disabled={!dirty || save.isPending}
          onClick={() => save.mutate(drawing)}
        >
          {dirty ? "Save drawing" : "All changes saved"}
        </button>
      </footer>
    </div>
  );
}

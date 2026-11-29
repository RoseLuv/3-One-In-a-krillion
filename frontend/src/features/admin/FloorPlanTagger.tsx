import { useCallback, useEffect, useRef, useState, type PointerEvent, type MouseEvent } from "react";
import { adminRequest } from "../../api/admin";
import type { AdminFloorPlan, AdminRoom, Point } from "../../api/types";
import {
  AlertIcon,
  BoxIcon,
  MinusIcon,
  PlusIcon,
  TrashIcon,
} from "../../components/icons";
import { AdminRoomIcon, RoomIconPicker } from "../../components/roomIcons";
import { ErrorNote, Field } from "../../components/ui";
import { AiPlanAssist, type ProposedRoom } from "./AiPlanAssist";
import { hasContent } from "../map/drawing";
import { DrawingLayer } from "../map/DrawingLayer";
import { isHexColor, polygonPath, randomRoomColor } from "../map/geometry";
import { ROOM_CODE_HINT, ROOM_CODE_PATTERN } from "./RoomsEditor";
import { OriginalPlanControls, useOriginalPlan } from "./OriginalPlan";
import { useAdminMutation } from "./useAdminMutation";

interface Tag {
  key: string;
  id: number | null;
  code: string;
  name: string;
  location_text: string;
  capacity: string;
  color: string;
  icon: string;
  outline: Point[];
  /** Set while an AI-proposed room is unsaved: how sure the AI was of its outline. */
  aiConfidence?: number;
}

type Mode = "select" | "rect" | "polygon";
type Draft =
  | { kind: "rect"; start: Point; end: Point }
  | { kind: "polygon"; points: Point[]; cursor: Point };

const MIN_RECT = 0.005;
const SNAP_PX = 10; // clicking this close to the first vertex closes a polygon
const DUPLICATE_PX = 6; // ignores the second click of a double-click
const MOVE_PX = 3; // a smaller drag on a room is a click, not a move

/** An axis-aligned rectangle keeps its shape when a corner is dragged. */
const isRect = (outline: Point[]) =>
  outline.length === 4 &&
  outline.every((a, i) => {
    const b = outline[(i + 1) % 4];
    return Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6;
  });

const rectFrom = (a: Point, b: Point): Point[] => {
  const [left, right] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [top, bottom] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  return [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
};

const tagFromRoom = (room: AdminRoom): Tag => ({
  key: `room-${room.id}`,
  id: room.id,
  code: room.code,
  name: room.name,
  location_text: room.location_text,
  capacity: room.capacity?.toString() ?? "",
  color: room.color ?? "",
  icon: room.icon ?? "",
  outline: room.outline ?? [],
});

const tagsOnPlan = (rooms: AdminRoom[], planId: number) =>
  rooms.filter((r) => r.floor_plan_id === planId && r.outline).map(tagFromRoom);

function problemWith(tag: Tag, all: Tag[]): string | null {
  const code = tag.code.trim();
  if (!ROOM_CODE_PATTERN.test(code)) return "needs a valid room ID";
  if (!tag.name.trim()) return "needs a name";
  const clash = all.some(
    (other) => other.key !== tag.key && other.code.trim().toLowerCase() === code.toLowerCase(),
  );
  return clash ? "has the same ID as another room" : null;
}

/** Draw and ID rooms on a plan image. Outlines are stored normalized to 0..1. */
export function FloorPlanTagger({
  eventId,
  plan,
  rooms,
  onDirtyChange,
  onBuild,
}: {
  eventId: number;
  plan: AdminFloorPlan;
  rooms: AdminRoom[];
  onDirtyChange: (dirty: boolean) => void;
  onBuild: () => void;
}) {
  const original = useOriginalPlan(plan.id);
  const [tags, setTags] = useState(() => tagsOnPlan(rooms, plan.id));
  const [saved, setSaved] = useState(() => JSON.stringify(tags));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("rect");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dragVertex, setDragVertex] = useState<{ key: string; index: number } | null>(null);
  const [dragRoom, setDragRoom] = useState<{ key: string; start: Point; outline: Point[]; moved: boolean } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [screenWidth, setScreenWidth] = useState(plan.image_w);
  const nextKey = useRef(1);
  const observer = useRef<ResizeObserver | null>(null);

  const W = plan.image_w;
  const H = plan.image_h;
  const unit = W / screenWidth; // image pixels per screen pixel
  const dirty = JSON.stringify(tags) !== saved;
  const selected = tags.find((t) => t.key === selectedKey) ?? null;
  const problems = tags.flatMap((t) => {
    const problem = problemWith(t, tags);
    return problem ? [`${t.code || "New room"} ${problem}`] : [];
  });
  // Rooms added by hand that can be placed on this plan.
  const unplaced = rooms.filter(
    (r) => r.floor_plan_id === null && !tags.some((t) => t.id === r.id),
  );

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
    () =>
      adminRequest<AdminRoom[]>(`/floor-plans/${plan.id}/rooms`, {
        method: "PUT",
        json: {
          rooms: tags.map((t) => ({
            id: t.id,
            code: t.code.trim(),
            name: t.name.trim(),
            location_text: t.location_text,
            capacity: t.capacity ? Number(t.capacity) : null,
            color: t.color,
            icon: t.icon,
            outline: t.outline,
          })),
        },
      }),
    (result) => {
      const next = result.map(tagFromRoom);
      setTags(next);
      setSaved(JSON.stringify(next));
      setSelectedKey(null);
    },
  );

  const addTag = (outline: Point[]) => {
    const key = `new-${nextKey.current++}`;
    setTags((all) => [
      ...all,
      {
        key,
        id: null,
        code: "",
        name: "",
        location_text: "",
        capacity: "",
        color: "",
        icon: "",
        outline,
      },
    ]);
    setSelectedKey(key);
    setDraft(null);
    setMode("select");
  };

  /** Add the AI's outlines as unsaved, unnamed rooms, skipping ones already outlined here. */
  const addProposals = (proposals: ProposedRoom[]) => {
    const box = (outline: Point[]) => {
      const xs = outline.map((v) => v[0]);
      const ys = outline.map((v) => v[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    // Share of the smaller box that the other one covers.
    const overlap = (a: number[], b: number[]) => {
      const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
      const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      if (w <= 0 || h <= 0) return 0;
      return (w * h) / Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]));
    };
    const existing = tags.map((t) => box(t.outline));
    const fresh = proposals.filter((r) => !existing.some((e) => overlap(box(r.outline), e) > 0.6));
    setTags((all) => [
      ...all,
      ...fresh.map((r) => ({
        key: `new-${nextKey.current++}`,
        id: null,
        code: "",
        name: "",
        location_text: "",
        capacity: "",
        color: "",
        icon: "",
        outline: r.outline,
        aiConfidence: r.confidence,
      })),
    ]);
    setMode("select");
    setSelectedKey(null);
    return fresh.length;
  };

  const updateTag = (key: string, patch: Partial<Tag>) =>
    setTags((all) => all.map((t) => (t.key === key ? { ...t, ...patch } : t)));

  const chooseMode = (next: Mode) => {
    setMode(next);
    setDraft(null);
    if (next !== "select") setSelectedKey(null);
  };

  const closePolygon = () => {
    if (draft?.kind === "polygon" && draft.points.length >= 3) addTag(draft.points);
  };

  // Enter closes, Escape cancels, Backspace removes the last vertex.
  useEffect(() => {
    if (draft?.kind !== "polygon") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "Enter") {
        event.preventDefault();
        closePolygon();
      } else if (event.key === "Escape") {
        setDraft(null);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        const points = draft.points.slice(0, -1);
        setDraft(points.length ? { ...draft, points } : null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const pointFrom = (event: { clientX: number; clientY: number; currentTarget: Element }): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    return [
      clamp((event.clientX - rect.left) / rect.width),
      clamp((event.clientY - rect.top) / rect.height),
    ];
  };

  const screenDistance = (a: Point, b: Point) =>
    Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H) / unit;

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (mode === "rect") {
      const start = pointFrom(event);
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraft({ kind: "rect", start, end: start });
    } else if (mode === "select") {
      setSelectedKey(null); // rooms and handles stop propagation
    }
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = pointFrom(event);
    if (dragVertex) {
      setTags((all) =>
        all.map((t) => {
          if (t.key !== dragVertex.key) return t;
          if (isRect(t.outline)) {
            // Resize: the opposite corner stays put, the shape stays a rectangle.
            const outline = rectFrom(t.outline[(dragVertex.index + 2) % 4], point);
            const index = outline.findIndex((v) => v[0] === point[0] && v[1] === point[1]);
            if (index >= 0 && index !== dragVertex.index) setDragVertex({ ...dragVertex, index });
            return { ...t, outline };
          }
          return { ...t, outline: t.outline.map((v, i) => (i === dragVertex.index ? point : v)) };
        }),
      );
    } else if (dragRoom) {
      const dx = point[0] - dragRoom.start[0];
      const dy = point[1] - dragRoom.start[1];
      if (!dragRoom.moved && screenDistance(point, dragRoom.start) < MOVE_PX) return;
      // Move the whole room, keeping it inside the plan.
      const xs = dragRoom.outline.map((v) => v[0]);
      const ys = dragRoom.outline.map((v) => v[1]);
      const sx = Math.min(Math.max(dx, -Math.min(...xs)), 1 - Math.max(...xs));
      const sy = Math.min(Math.max(dy, -Math.min(...ys)), 1 - Math.max(...ys));
      if (!dragRoom.moved) setDragRoom({ ...dragRoom, moved: true });
      updateTag(dragRoom.key, {
        outline: dragRoom.outline.map(([x, y]) => [x + sx, y + sy] as Point),
      });
    } else if (draft?.kind === "rect") {
      setDraft({ ...draft, end: point });
    } else if (draft?.kind === "polygon") {
      setDraft({ ...draft, cursor: point });
    }
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (dragVertex || dragRoom) {
      setDragVertex(null);
      setDragRoom(null);
      return;
    }
    if (draft?.kind !== "rect") return;
    const [x0, y0] = draft.start;
    const [x1, y1] = pointFrom(event);
    if (Math.abs(x1 - x0) < MIN_RECT || Math.abs(y1 - y0) < MIN_RECT) {
      setDraft(null);
      return;
    }
    const [left, right] = [Math.min(x0, x1), Math.max(x0, x1)];
    const [top, bottom] = [Math.min(y0, y1), Math.max(y0, y1)];
    addTag([
      [left, top],
      [right, top],
      [right, bottom],
      [left, bottom],
    ]);
  };

  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    if (mode !== "polygon") return;
    const point = pointFrom(event);
    if (draft?.kind !== "polygon") {
      setDraft({ kind: "polygon", points: [point], cursor: point });
      return;
    }
    const { points } = draft;
    if (points.length >= 3 && screenDistance(point, points[0]) < SNAP_PX) closePolygon();
    else if (screenDistance(point, points[points.length - 1]) >= DUPLICATE_PX) {
      setDraft({ ...draft, points: [...points, point], cursor: point });
    }
  };

  // Counts for the "ready to build" card: other floors as saved, this one as drawn.
  const elsewhere = rooms.filter(
    (r) => r.outline && r.floor_plan_id !== null && r.floor_plan_id !== plan.id,
  );
  const taggedTotal = elsewhere.length + tags.length;
  const floorTotal =
    new Set(elsewhere.map((r) => r.floor_plan_id)).size + (tags.length > 0 ? 1 : 0);

  const saveButton = (
    <button
      className="btn-dark flex-1"
      disabled={!dirty || problems.length > 0 || save.isPending}
      onClick={() => save.mutate()}
    >
      {dirty ? "Save rooms" : "All changes saved"}
    </button>
  );
  const stepZoom = (by: number) => setZoom((z) => Math.min(4, Math.max(1, z + by)));
  const zoomButton =
    "flex size-11 items-center justify-center rounded-control border border-line bg-white disabled:opacity-40";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-3 rounded-panel border border-line bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["select", "Select"],
              ["rect", "Rectangle"],
              ["polygon", "Polygon"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              aria-pressed={mode === value}
              className={mode === value ? "btn-dark" : "btn-outline"}
              onClick={() => chooseMode(value)}
            >
              {label}
            </button>
          ))}
          <p className="min-w-40 flex-1 text-right text-xs text-muted">
            {mode === "rect" && "Drag to draw a room."}
            {mode === "polygon" &&
              "Click points · Enter, double-click or the first point to close · Esc cancels"}
            {mode === "select" && "Click a room to edit it. Drag inside it to move it, drag its corners to resize it."}
          </p>
          <div role="group" aria-label="Zoom" className="flex items-center gap-1">
            <button
              className={zoomButton}
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => stepZoom(-0.25)}
            >
              <MinusIcon className="size-4" />
            </button>
            <span className="w-11 text-center text-xs font-semibold">
              {Math.round(zoom * 100)}%
            </span>
            <button
              className={zoomButton}
              aria-label="Zoom in"
              disabled={zoom >= 4}
              onClick={() => stepZoom(0.25)}
            >
              <PlusIcon className="size-4" />
            </button>
          </div>
        </div>

        {!plan.is_blank && <OriginalPlanControls plan={original} />}
        {!hasContent(plan.drawing) && !original.shown && (
          <p className="rounded-control bg-violet-tint p-3 text-xs text-muted-2">
            This floor has no drawing yet. Make one in the Floor drawing step
            {plan.is_blank
              ? " so you can see where the rooms go."
              : ", or show the original plan to tag rooms over it."}
          </p>
        )}

        <div className="max-h-[70vh] overflow-auto rounded-card border border-line bg-[#fbf7fa]">
          <svg
            ref={measure}
            viewBox={`0 0 ${W} ${H}`}
            className={`block h-auto select-none ${
              mode === "select" && !dragVertex ? "" : "cursor-crosshair touch-none"
            }`}
            style={{ width: `${zoom * 100}%` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              setDragVertex(null);
              setDragRoom(null);
              if (draft?.kind === "rect") setDraft(null);
            }}
            onClick={onClick}
            onDoubleClick={() => mode === "polygon" && closePolygon()}
          >
            <rect width={W} height={H} fill="#ffffff" />
            {original.url && (
              <image href={original.url} width={W} height={H} opacity={original.opacity} />
            )}
            <g opacity={original.url ? 0.55 : 1}>
              <DrawingLayer drawing={plan.drawing} width={W} height={H} />
            </g>
            {tags.map((tag) => {
              const active = tag.key === selectedKey;
              const invalid = problemWith(tag, tags) !== null;
              const color = invalid && !active ? "#dc2626" : "#c8137a";
              return (
                <g key={tag.key} className={mode === "select" ? "" : "pointer-events-none"}>
                  <path
                    d={polygonPath(tag.outline, W, H)}
                    fill={color}
                    fillOpacity={active ? 0.22 : 0.08}
                    strokeDasharray={active ? undefined : "6 4"}
                    stroke={color}
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                    className={active ? "cursor-move touch-none" : "cursor-pointer"}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedKey(tag.key);
                      // Dragging inside a room moves it.
                      e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
                      setDragRoom({
                        key: tag.key,
                        start: pointFrom({ clientX: e.clientX, clientY: e.clientY, currentTarget: e.currentTarget.ownerSVGElement! }),
                        outline: tag.outline,
                        moved: false,
                      });
                    }}
                  />
                  {/* Monospace, so the background width can follow the code's length. */}
                  <rect
                    x={tag.outline[0][0] * W + 2 * unit}
                    y={tag.outline[0][1] * H + 2 * unit}
                    width={((tag.code || "?").length * 8 + 8) * unit}
                    height={18 * unit}
                    rx={4 * unit}
                    className="pointer-events-none fill-magenta-tint"
                  />
                  <text
                    x={tag.outline[0][0] * W + 6 * unit}
                    y={tag.outline[0][1] * H + 15 * unit}
                    fontSize={13 * unit}
                    className="pointer-events-none fill-magenta-700 font-mono font-bold"
                  >
                    {tag.code || "?"}
                  </text>
                </g>
              );
            })}

            {mode === "select" &&
              selected?.outline.map(([x, y], index) => (
                <rect
                  key={index}
                  x={x * W - 6 * unit}
                  y={y * H - 6 * unit}
                  width={12 * unit}
                  height={12 * unit}
                  fill="white"
                  stroke="#c8137a"
                  strokeWidth={3 * unit}
                  className="cursor-move touch-none"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
                    setDragVertex({ key: selected.key, index });
                  }}
                />
              ))}

            {draft?.kind === "rect" && (
              <rect
                x={Math.min(draft.start[0], draft.end[0]) * W}
                y={Math.min(draft.start[1], draft.end[1]) * H}
                width={Math.abs(draft.end[0] - draft.start[0]) * W}
                height={Math.abs(draft.end[1] - draft.start[1]) * H}
                fill="#c8137a"
                fillOpacity={0.2}
                stroke="#c8137a"
                strokeWidth={2 * unit}
              />
            )}
            {draft?.kind === "polygon" && (
              <g className="pointer-events-none">
                <polyline
                  points={[...draft.points, draft.cursor]
                    .map(([x, y]) => `${x * W},${y * H}`)
                    .join(" ")}
                  fill="none"
                  stroke="#c8137a"
                  strokeWidth={2 * unit}
                />
                {draft.points.map(([x, y], i) => (
                  <circle key={i} cx={x * W} cy={y * H} r={4 * unit} fill="#c8137a" />
                ))}
              </g>
            )}
          </svg>
        </div>
      </div>

      <aside className="space-y-3">
        {!selected && !plan.is_blank && (
          <AiPlanAssist
            eventId={eventId}
            plan={plan}
            findRooms
            onResult={(result) => addProposals(result.rooms)}
          />
        )}
        {selected && (
          <div className="space-y-2.5 rounded-card border-[1.5px] border-magenta bg-white p-3.5">
            <header className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold">Selected room</h2>
              <p className="text-[11px] text-muted">
                {isRect(selected.outline) ? "Rectangle" : `Outline · ${selected.outline.length} points`}
                {` · ${Math.round((selected.outline.reduce((m, v) => Math.max(m, v[0]), 0) - selected.outline.reduce((m, v) => Math.min(m, v[0]), 1)) * W)} × ${Math.round((selected.outline.reduce((m, v) => Math.max(m, v[1]), 0) - selected.outline.reduce((m, v) => Math.min(m, v[1]), 1)) * H)} px`}
              </p>
            </header>
            {selected.aiConfidence !== undefined && (
              <p className="rounded-control bg-violet-tint p-2 text-xs text-violet-700">
                Outlined by the AI ({Math.round(selected.aiConfidence * 100)}% sure). Give it an
                ID and a name, and drag its corners to fit the walls.
              </p>
            )}
            {selected.id === null && unplaced.length > 0 && (
              <Field label="Place an existing room">
                <select
                  className="input"
                  value=""
                  onChange={(e) => {
                    const room = unplaced.find((r) => r.id === Number(e.target.value));
                    if (room) {
                      updateTag(selected.key, {
                        id: room.id,
                        code: room.code,
                        name: room.name,
                        location_text: room.location_text,
                        capacity: room.capacity?.toString() ?? "",
                      });
                    }
                  }}
                >
                  <option value="">New room</option>
                  {unplaced.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} – {r.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Room code *" hint={ROOM_CODE_HINT}>
              <input
                key={selected.key}
                autoFocus
                required
                className="input border-magenta font-mono font-semibold"
                value={selected.code}
                onChange={(e) => updateTag(selected.key, { code: e.target.value })}
              />
            </Field>
            <Field label="Name">
              <input
                className="input"
                maxLength={200}
                value={selected.name}
                onChange={(e) => updateTag(selected.key, { name: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Location text">
                <input
                  className="input"
                  maxLength={500}
                  value={selected.location_text}
                  onChange={(e) => updateTag(selected.key, { location_text: e.target.value })}
                />
              </Field>
              <Field label="Capacity">
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={selected.capacity}
                  onChange={(e) => updateTag(selected.key, { capacity: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Map colour" hint="Shown as this room's fill on the participant map.">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Pick a map colour"
                  className="size-11 shrink-0 cursor-pointer rounded-control border border-line bg-white p-1"
                  value={isHexColor(selected.color) ? selected.color : "#6d28d9"}
                  onChange={(e) => updateTag(selected.key, { color: e.target.value })}
                />
                <input
                  className="input font-mono"
                  placeholder="#6d28d9"
                  spellCheck={false}
                  maxLength={7}
                  value={selected.color}
                  onChange={(e) => updateTag(selected.key, { color: e.target.value })}
                />
                <button
                  type="button"
                  className="btn-outline size-11 shrink-0 px-0 text-[11px]"
                  title="Clear this room's colour"
                  aria-label="Clear this room's colour"
                  onClick={() => updateTag(selected.key, { color: "" })}
                >
                  Clear
                </button>
              </div>
            </Field>
            <Field label="Icon" hint="What the room is for: food, toilets, lecture hall…">
              <RoomIconPicker
                value={selected.icon}
                onChange={(icon) => updateTag(selected.key, { icon })}
              />
            </Field>
            <div className="flex gap-2">
              {saveButton}
              <button
                className="btn-danger size-11 shrink-0 px-0"
                aria-label="Delete this outline"
                title="Delete this outline"
                onClick={() => {
                  setTags((all) => all.filter((t) => t.key !== selected.key));
                  setSelectedKey(null);
                }}
              >
                <TrashIcon className="size-4" />
              </button>
            </div>
            <p className="text-[11px] text-muted">
              Saving stores every room on this floor. A removed room that has sessions or
              favorites stays in the room list; otherwise it is deleted.
            </p>
          </div>
        )}

        <div className="card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Tagged on this floor ({tags.length})</h3>
            {tags.length > 0 && (
              <button
                className="btn-outline px-2.5 py-1 text-xs"
                title="Give every room on this floor its own colour"
                onClick={() =>
                  setTags((all) =>
                    all.map((t) => ({ ...t, color: randomRoomColor(t.code.trim() || t.key) })),
                  )
                }
              >
                Random colours
              </button>
            )}
          </div>
          {tags.length === 0 && <p className="text-sm text-muted">Draw your first room.</p>}
          <ul className="max-h-56 space-y-1 overflow-y-auto">
            {tags.map((tag) => {
              const active = tag.key === selectedKey;
              return (
                <li key={tag.key}>
                  <button
                    className={`flex min-h-11 w-full items-center gap-2 rounded-chip px-2 py-1 text-left text-[13px] ${
                      active ? "bg-magenta-tint" : "hover:bg-ground"
                    }`}
                    onClick={() => {
                      setMode("select");
                      setDraft(null);
                      setSelectedKey(tag.key);
                    }}
                  >
                    <span
                      className="size-3 shrink-0 rounded-full border border-line-soft"
                      style={{ background: isHexColor(tag.color) ? tag.color : "#e9e2ef" }}
                      aria-label={isHexColor(tag.color) ? `Colour ${tag.color}` : "No colour"}
                    />
                    <AdminRoomIcon icon={tag.icon} className="size-4 text-muted" />
                    <strong className="font-mono text-xs text-magenta-700">
                      {tag.code || "(no code)"}
                    </strong>
                    <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                    {tag.aiConfidence !== undefined && (
                      <span className="rounded-chip bg-violet-tint px-1.5 text-[10px] font-bold text-violet-700">
                        AI
                      </span>
                    )}
                    {problemWith(tag, tags) && (
                      <>
                        <AlertIcon className="size-4 shrink-0 text-red-600" />
                        <span className="sr-only">has a problem</span>
                      </>
                    )}
                    {active && <span className="text-[11px] text-magenta-700">Editing</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {problems.length > 0 && (
          <ul className="list-disc pl-5 text-sm text-red-700">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        {plan.status === "ready" && dirty && (
          <p className="text-sm text-amber-800">
            If you changed shapes or IDs, saving takes this floor&apos;s map offline until you
            rebuild.
          </p>
        )}
        <ErrorNote error={save.error} />
        {/* With no room selected, the save button still has to be reachable. */}
        {!selected && <div className="flex">{saveButton}</div>}

        <div className="space-y-2 rounded-card border border-violet-line bg-violet-tint p-3.5">
          <h3 className="text-sm font-bold">Ready to build the 2D / 3D model</h3>
          <p className="text-xs text-muted-2">
            {taggedTotal} {taggedTotal === 1 ? "room" : "rooms"} tagged across {floorTotal}{" "}
            {floorTotal === 1 ? "floor" : "floors"}. Your outlines stay as the fallback if the
            AI&apos;s shape for a room is rejected.
          </p>
          <button
            className="btn-primary w-full"
            disabled={dirty || taggedTotal === 0}
            onClick={onBuild}
          >
            <BoxIcon className="size-4" />
            Build venue model
          </button>
          {dirty && <p className="text-xs text-muted-2">Save your rooms first.</p>}
        </div>
      </aside>
    </div>
  );
}

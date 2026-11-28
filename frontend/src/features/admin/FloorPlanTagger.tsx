import { useCallback, useEffect, useRef, useState, type PointerEvent, type MouseEvent } from "react";
import { adminRequest } from "../../api/admin";
import type { AdminFloorPlan, AdminRoom, Point } from "../../api/types";
import { AlertIcon } from "../../components/icons";
import { ErrorNote, Field, Loading } from "../../components/ui";
import { polygonPath } from "../map/geometry";
import { ROOM_CODE_HINT, ROOM_CODE_PATTERN } from "./RoomsEditor";
import { useAdminImage } from "./useAdminImage";
import { useAdminMutation } from "./useAdminMutation";

interface Tag {
  key: string;
  id: number | null;
  code: string;
  name: string;
  location_text: string;
  capacity: string;
  outline: Point[];
}

type Mode = "select" | "rect" | "polygon";
type Draft =
  | { kind: "rect"; start: Point; end: Point }
  | { kind: "polygon"; points: Point[]; cursor: Point };

const MIN_RECT = 0.005;
const SNAP_PX = 10; // clicking this close to the first vertex closes a polygon
const DUPLICATE_PX = 6; // ignores the second click of a double-click

const tagFromRoom = (room: AdminRoom): Tag => ({
  key: `room-${room.id}`,
  id: room.id,
  code: room.code,
  name: room.name,
  location_text: room.location_text,
  capacity: room.capacity?.toString() ?? "",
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
}: {
  eventId: number;
  plan: AdminFloorPlan;
  rooms: AdminRoom[];
  onDirtyChange: (dirty: boolean) => void;
}) {
  const image = useAdminImage(plan.id);
  const [tags, setTags] = useState(() => tagsOnPlan(rooms, plan.id));
  const [saved, setSaved] = useState(() => JSON.stringify(tags));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("rect");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dragVertex, setDragVertex] = useState<{ key: string; index: number } | null>(null);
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
      { key, id: null, code: "", name: "", location_text: "", capacity: "", outline },
    ]);
    setSelectedKey(key);
    setDraft(null);
    setMode("select");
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
        all.map((t) =>
          t.key === dragVertex.key
            ? { ...t, outline: t.outline.map((v, i) => (i === dragVertex.index ? point : v)) }
            : t,
        ),
      );
    } else if (draft?.kind === "rect") {
      setDraft({ ...draft, end: point });
    } else if (draft?.kind === "polygon") {
      setDraft({ ...draft, cursor: point });
    }
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (dragVertex) {
      setDragVertex(null);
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

  if (!image.url) {
    return image.error ? <ErrorNote error={image.error} /> : <Loading label="Loading plan…" />;
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-white p-2">
          {(
            [
              ["select", "Select / edit"],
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
          <label className="ml-auto flex items-center gap-2 text-sm">
            Zoom
            <input
              type="range"
              min={1}
              max={4}
              step={0.25}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
          </label>
        </div>
        <p className="text-xs text-muted">
          {mode === "rect" && "Drag to draw a room."}
          {mode === "polygon" &&
            "Click each corner. Double-click, press Enter or click the first corner to close. Esc cancels."}
          {mode === "select" && "Click a room to edit it. Drag its corner points to move them."}
        </p>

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
              if (draft?.kind === "rect") setDraft(null);
            }}
            onClick={onClick}
            onDoubleClick={() => mode === "polygon" && closePolygon()}
          >
            <image href={image.url} width={W} height={H} />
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
                    className="cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedKey(tag.key);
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
        <div className="card space-y-2">
          <h3 className="font-semibold">Tagged rooms ({tags.length})</h3>
          {tags.length === 0 && <p className="text-sm text-muted">Draw your first room.</p>}
          <ul className="max-h-48 overflow-y-auto">
            {tags.map((tag) => (
              <li key={tag.key}>
                <button
                  className={`min-h-11 w-full rounded-chip px-2 py-1 text-left text-sm ${
                    tag.key === selectedKey ? "bg-magenta-tint text-magenta-700" : "hover:bg-ground"
                  }`}
                  onClick={() => {
                    setMode("select");
                    setDraft(null);
                    setSelectedKey(tag.key);
                  }}
                >
                  <strong className="font-mono">{tag.code || "(no ID)"}</strong> {tag.name}
                  {problemWith(tag, tags) && (
                    <>
                      <AlertIcon className="ml-1 inline size-4 text-red-600" />
                      <span className="sr-only">has a problem</span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {selected && (
          <div className="card space-y-2">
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
            <Field label="Room ID (required)" hint={ROOM_CODE_HINT}>
              <input
                key={selected.key}
                autoFocus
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
            <Field label="Location (optional)">
              <input
                className="input"
                maxLength={500}
                value={selected.location_text}
                onChange={(e) => updateTag(selected.key, { location_text: e.target.value })}
              />
            </Field>
            <Field label="Capacity (optional)">
              <input
                className="input"
                type="number"
                min={0}
                value={selected.capacity}
                onChange={(e) => updateTag(selected.key, { capacity: e.target.value })}
              />
            </Field>
            <button
              className="btn-danger"
              onClick={() => {
                setTags((all) => all.filter((t) => t.key !== selected.key));
                setSelectedKey(null);
              }}
            >
              Delete this outline
            </button>
            <p className="text-xs text-muted">
              On save, a removed room that has sessions or favorites stays in the room list.
              Otherwise it is deleted.
            </p>
          </div>
        )}

        {problems.length > 0 && (
          <ul className="list-disc pl-5 text-sm text-red-700">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        {plan.status === "ready" && dirty && (
          <p className="text-sm text-amber-800">
            If you changed shapes or IDs, saving takes this floor's map offline until you rebuild.
          </p>
        )}
        <ErrorNote error={save.error} />
        <button
          className="btn-primary w-full"
          disabled={!dirty || problems.length > 0 || save.isPending}
          onClick={() => save.mutate()}
        >
          {dirty ? "Save rooms" : "All changes saved"}
        </button>
      </aside>
    </div>
  );
}

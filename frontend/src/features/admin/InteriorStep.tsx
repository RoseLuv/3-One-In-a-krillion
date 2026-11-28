import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { adminRequest, useAdminFloorPlans, useAdminRooms } from "../../api/admin";
import type {
  AdminFloorPlan,
  AdminRoom,
  ItemKind,
  LayoutItem,
  LayoutSuggestion,
  Point,
  RoomLayout,
} from "../../api/types";
import { EmptyState, ErrorNote, Field, Loading, Warnings } from "../../components/ui";
import { LayoutCanvas } from "../interior/LayoutCanvas";
import {
  CATALOG,
  type Frame,
  newItem,
  roomFrame,
  SEATING_STYLES,
  seatCount,
  seatPositions,
} from "../interior/layout";
import { useAdminMutation } from "./useAdminMutation";

// three.js is large, so the preview loads only when it is opened.
const InteriorPreview3D = lazy(() => import("../interior/InteriorPreview3D"));

const PALETTE: ItemKind[] = [
  "seating",
  "stage",
  "screen",
  "lectern",
  "table_round",
  "table_rect",
  "bar",
  "booth",
  "sofa",
  "plant",
];

const EXAMPLES = [
  "Conference hall for about 150 people, theatre rows, stage with a screen at the front, aisles on both sides.",
  "Workshop for 40 people at tables, a screen at the front.",
  "Networking evening: bar along one wall, round tables, two sofas.",
];

/** The room's shape: the built map polygon if there is one, else the manager's outline. */
function roomPolygon(room: AdminRoom, plan: AdminFloorPlan): Point[] | null {
  return plan.geometry?.rooms.find((r) => r.code === room.code)?.polygon ?? room.outline;
}

function NumberInput({
  value,
  onChange,
  step = 0.1,
  min = 0.1,
}: {
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
}) {
  return (
    <input
      type="number"
      className="input"
      step={step}
      min={min}
      value={Number.isFinite(value) ? Math.round(value * 100) / 100 : ""}
      onChange={(e) => {
        const next = Number(e.target.value);
        if (Number.isFinite(next) && next >= min) onChange(next);
      }}
    />
  );
}

function ItemPanel({
  item,
  frame,
  onChange,
  onDelete,
  onDuplicate,
}: {
  item: LayoutItem;
  frame: Frame;
  onChange: (change: Partial<LayoutItem>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}) {
  const seating = item.kind === "seating";
  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-2">
        <h3 className="section-title flex-1">{CATALOG[item.kind].label}</h3>
        {seating && (
          <span className="text-sm font-semibold text-magenta-700">
            {seatPositions(item, frame).length} seats
          </span>
        )}
      </div>
      <Field label="Label on the map">
        <input
          className="input"
          value={item.label ?? ""}
          maxLength={80}
          placeholder={CATALOG[item.kind].label}
          onChange={(e) => onChange({ label: e.target.value || null })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Width (m)">
          <NumberInput value={item.w} onChange={(w) => onChange({ w })} />
        </Field>
        <Field label="Depth (m)">
          <NumberInput value={item.d} onChange={(d) => onChange({ d })} />
        </Field>
      </div>
      <Field label="Rotation">
        <div className="flex gap-2">
          <button className="btn-outline" onClick={() => onChange({ rot: (item.rot + 345) % 360 })}>
            ↺ 15°
          </button>
          <button className="btn-outline" onClick={() => onChange({ rot: (item.rot + 15) % 360 })}>
            ↻ 15°
          </button>
          <button className="btn-outline" onClick={() => onChange({ rot: (item.rot + 90) % 360 })}>
            ↻ 90°
          </button>
          <span className="self-center text-sm text-muted">{Math.round(item.rot)}°</span>
        </div>
      </Field>
      {seating && (
        <>
          <Field label="Seating style">
            <select
              className="input"
              value={item.style ?? "theater"}
              onChange={(e) =>
                onChange({ style: e.target.value as LayoutItem["style"], removed: [] })
              }
            >
              {SEATING_STYLES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          {item.style !== "banquet" && (
            <Field label="Aisle every … seats" hint="0 means no aisles inside the block.">
              <NumberInput
                value={item.aisle_every ?? 0}
                step={1}
                min={0}
                onChange={(v) => onChange({ aisle_every: Math.round(v), removed: [] })}
              />
            </Field>
          )}
          <p className="text-xs text-muted">
            Seats face the block's dashed front edge. Click a seat to take it out (for a pillar
            or a wheelchair space), click again to put it back.
          </p>
          {item.removed.length > 0 && (
            <button className="btn-outline" onClick={() => onChange({ removed: [] })}>
              Put back {item.removed.length} removed seat(s)
            </button>
          )}
        </>
      )}
      <div className="flex gap-2">
        <button className="btn-outline flex-1" onClick={onDuplicate}>
          Duplicate
        </button>
        <button className="btn-danger flex-1" onClick={onDelete}>
          Delete
        </button>
      </div>
    </div>
  );
}

function RoomEditor({
  eventId,
  room,
  plan,
  polygon,
  onDirtyChange,
}: {
  eventId: number;
  room: AdminRoom;
  plan: AdminFloorPlan;
  polygon: Point[];
  onDirtyChange: (dirty: boolean) => void;
}) {
  const empty: RoomLayout = { width_m: 20, items: [], source: "manual" };
  const [draft, setDraft] = useState<RoomLayout>(room.layout ?? empty);
  const [dirty, setDirty] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [prompt, setPrompt] = useState("");
  const [suggestion, setSuggestion] = useState<LayoutSuggestion | null>(null);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const frame = useMemo(
    () => roomFrame(polygon, plan.image_w, plan.image_h, draft.width_m),
    [polygon, plan.image_w, plan.image_h, draft.width_m],
  );
  const seats = seatCount(draft, frame);
  const selected = draft.items.find((i) => i.id === selectedId) ?? null;

  const edit = (next: Partial<RoomLayout>) => {
    setDraft((d) => ({ ...d, ...next }));
    setDirty(true);
  };
  const setItems = (items: LayoutItem[]) => edit({ items });

  const suggest = useAdminMutation(
    eventId,
    () =>
      adminRequest<LayoutSuggestion>(`/rooms/${room.id}/layout/suggest`, {
        method: "POST",
        json: { prompt, width_m: draft.width_m },
      }),
    (result) => {
      setSuggestion(result);
      setDraft(result.layout);
      setSelectedId(null);
      setDirty(true);
    },
  );
  const save = useAdminMutation(
    eventId,
    () => adminRequest<AdminRoom>(`/rooms/${room.id}/layout`, { method: "PUT", json: draft }),
    () => {
      setDirty(false);
      setSuggestion(null);
    },
  );
  const clear = useAdminMutation(
    eventId,
    () => adminRequest<AdminRoom>(`/rooms/${room.id}/layout`, { method: "DELETE" }),
    () => {
      setDraft(empty);
      setDirty(false);
      setSuggestion(null);
    },
  );

  return (
    <div className="space-y-3">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <Field
            label="Room width (m)"
            hint="Real width of the room from left to right. Everything is measured from it."
            className="w-56"
          >
            <NumberInput value={draft.width_m} min={1} step={0.5} onChange={(width_m) => edit({ width_m })} />
          </Field>
          <p className="pb-6 text-sm text-muted">
            Depth {frame.depth.toFixed(1)} m · <strong className="text-ink">{seats} seats</strong>
            {room.capacity !== null && !dirty && ` · capacity ${room.capacity}`}
          </p>
        </div>

        <Field label="Describe the layout, the AI drafts it">
          <textarea
            className="input min-h-20"
            value={prompt}
            maxLength={2000}
            placeholder={EXAMPLES[0]}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn-primary"
            disabled={prompt.trim().length < 3 || suggest.isPending}
            onClick={() => {
              if (draft.items.length && !window.confirm("Replace the current layout with an AI draft?")) return;
              suggest.mutate();
            }}
          >
            {suggest.isPending ? "Planning the room…" : "Suggest with AI"}
          </button>
          {EXAMPLES.map((example) => (
            <button key={example} className="chip text-left" onClick={() => setPrompt(example)}>
              {example.split(",")[0]}
            </button>
          ))}
        </div>
        {suggest.isPending && <Loading label="The AI is planning the room. This takes about 15 seconds." />}
        <ErrorNote error={suggest.error} />
        {suggestion && (
          <div className="rounded-control border border-violet-line bg-violet-tint p-3 text-sm">
            <p className="font-semibold text-violet-700">AI draft · {suggestion.seats} seats</p>
            <p>{suggestion.summary}</p>
            <p className="mt-1 text-xs text-muted">
              Nothing is saved yet. Move, resize or delete anything, then save.
            </p>
          </div>
        )}
        {suggestion && <Warnings items={suggestion.warnings} />}
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="View" className="flex gap-1">
              {(["2d", "3d"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`min-h-9 rounded-full border px-3 text-sm font-semibold ${
                    view === v ? "border-violet bg-violet text-white" : "border-line bg-white"
                  }`}
                >
                  {v.toUpperCase()}
                </button>
              ))}
            </div>
            <span className="flex-1" />
            <span className="text-xs text-muted">Add:</span>
            {PALETTE.map((kind) => (
              <button
                key={kind}
                className="chip"
                onClick={() => {
                  const item = newItem(kind, frame, draft.items);
                  setItems([...draft.items, item]);
                  setSelectedId(item.id);
                  setView("2d");
                }}
              >
                + {CATALOG[kind].label}
              </button>
            ))}
          </div>
          {view === "2d" ? (
            <LayoutCanvas
              layout={draft}
              frame={frame}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChange={setItems}
            />
          ) : (
            <Suspense fallback={<Loading label="Loading 3D view…" />}>
              <InteriorPreview3D layout={draft} frame={frame} />
            </Suspense>
          )}
        </section>

        <aside className="space-y-3">
          {selected ? (
            <ItemPanel
              item={selected}
              frame={frame}
              onChange={(change) =>
                setItems(draft.items.map((i) => (i.id === selected.id ? { ...i, ...change } : i)))
              }
              onDelete={() => {
                setItems(draft.items.filter((i) => i.id !== selected.id));
                setSelectedId(null);
              }}
              onDuplicate={() => {
                const { id } = newItem(selected.kind, frame, draft.items);
                const copy = { ...selected, id, x: selected.x + 1, y: selected.y + 1 };
                setItems([...draft.items, copy]);
                setSelectedId(copy.id);
              }}
            />
          ) : (
            <EmptyState>
              Select an object to change it, or drag it to move it. Use “Suggest with AI” for a
              starting point.
            </EmptyState>
          )}
          <div className="card space-y-2">
            <button className="btn-primary w-full" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? "Saving…" : "Save interior"}
            </button>
            <button
              className="btn-outline w-full"
              disabled={!dirty}
              onClick={() => {
                setDraft(room.layout ?? empty);
                setDirty(false);
                setSuggestion(null);
                setSelectedId(null);
              }}
            >
              Discard changes
            </button>
            {room.layout && (
              <button
                className="btn-danger w-full"
                disabled={clear.isPending}
                onClick={() => window.confirm("Remove this room's interior?") && clear.mutate()}
              >
                Remove interior
              </button>
            )}
            <ErrorNote error={save.error ?? clear.error} />
            <p className="text-xs text-muted">Saving also sets the room's capacity to its seat count.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function InteriorStep({
  eventId,
  dirty,
  onDirtyChange,
}: {
  eventId: number;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const rooms = useAdminRooms(eventId);
  const plans = useAdminFloorPlans(eventId);
  const [roomId, setRoomId] = useState<number | null>(null);

  if (!rooms.data || !plans.data) {
    const error = rooms.error ?? plans.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }
  const options = rooms.data.flatMap((room) => {
    const plan = plans.data.find((p) => p.id === room.floor_plan_id);
    const polygon = plan && roomPolygon(room, plan);
    return plan && polygon && polygon.length >= 3 ? [{ room, plan, polygon }] : [];
  });
  if (options.length === 0) {
    return <EmptyState>Tag at least one room on a floor plan first, then plan its interior here.</EmptyState>;
  }
  const current = options.find((o) => o.room.id === roomId) ?? options[0];

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Room" className="flex flex-wrap gap-2">
        {options.map(({ room }) => (
          <button
            key={room.id}
            aria-pressed={room.id === current.room.id}
            onClick={() => {
              if (room.id === current.room.id) return;
              if (dirty && !window.confirm("Discard unsaved interior changes?")) return;
              onDirtyChange(false);
              setRoomId(room.id);
            }}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
              room.id === current.room.id ? "border-violet bg-violet text-white" : "border-line bg-white"
            }`}
          >
            {room.name}
            {room.layout ? ` · ${room.capacity ?? 0} seats` : ""}
          </button>
        ))}
      </div>
      {/* Keyed so the draft resets when another room is picked. */}
      <RoomEditor
        key={current.room.id}
        eventId={eventId}
        room={current.room}
        plan={current.plan}
        polygon={current.polygon}
        onDirtyChange={onDirtyChange}
      />
    </div>
  );
}

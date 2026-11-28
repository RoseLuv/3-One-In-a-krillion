import { lazy, Suspense, useState } from "react";
import type { FloorPlan } from "../../api/types";
import { Loading } from "../../components/ui";
import { useNow } from "../../lib/useNow";
import { RoomPanel } from "../rooms/RoomPanel";
import { useEventData } from "../schedule/eventData";
import { liveRoomCodes, MAP_COLORS } from "./geometry";
import { Map2D, type MapProps } from "./Map2D";
import { MapToggle, type MapMode } from "./MapToggle";

// three.js is large, so it loads only when someone opens the 3D view.
const Map3D = lazy(() => import("./Map3D"));

function Legend() {
  const items = [
    ["Session on now", MAP_COLORS.live],
    ["Selected", MAP_COLORS.selected],
  ];
  return (
    <ul className="flex gap-3 text-xs text-slate-600">
      {items.map(([label, color]) => (
        <li key={label} className="flex items-center gap-1">
          <span className="size-3 rounded-sm" style={{ background: color }} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** `plans` are the ready floor plans, ordered by level; there is at least one. */
export function MapView({ plans }: { plans: FloorPlan[] }) {
  const { rooms, sessions } = useEventData();
  const now = useNow();
  const [planId, setPlanId] = useState<number | null>(null);
  const [mode, setMode] = useState<MapMode>("2d");
  const [selected, setSelected] = useState<string | null>(null);

  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  const selectedRoom = rooms.find((r) => r.code === selected);
  const liveCodes = liveRoomCodes(sessions, now);
  const props: MapProps = {
    imageUrl: plan.image_url,
    imageWidth: plan.image_w,
    imageHeight: plan.image_h,
    geometry: plan.geometry,
    roomNames: new Map(rooms.map((r) => [r.code, r.name])),
    selected,
    liveCodes,
    onSelect: setSelected,
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {plans.length > 1 && (
          <select
            aria-label="Floor"
            className="input w-auto"
            value={plan.id}
            onChange={(e) => {
              setPlanId(Number(e.target.value));
              setSelected(null);
            }}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label || `Level ${p.level}`}
              </option>
            ))}
          </select>
        )}
        <MapToggle mode={mode} onChange={setMode} />
        <Legend />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_24rem]">
        {mode === "2d" ? (
          // Keyed so zoom resets when the floor changes.
          <Map2D key={plan.id} {...props} />
        ) : (
          <Suspense fallback={<Loading label="Loading 3D view…" />}>
            <Map3D key={plan.id} {...props} metersPerPx={plan.meters_per_px} />
          </Suspense>
        )}
        <aside className="card max-h-[65vh] overflow-y-auto">
          {selectedRoom ? (
            <RoomPanel room={selectedRoom} onClose={() => setSelected(null)} />
          ) : (
            <p className="text-sm text-slate-500">Select a room to see its schedule.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

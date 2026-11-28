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
    <ul className="flex gap-4 text-xs text-muted">
      {items.map(([label, color]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span
            className="size-3 rounded-sm border border-magenta"
            style={{ background: color }}
          />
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
      <div className="on-plum flex flex-wrap items-center gap-3 rounded-card bg-plum-900 p-2">
        <MapToggle mode={mode} onChange={setMode} />
        {plans.length > 1 && (
          <div role="group" aria-label="Floor" className="flex flex-wrap gap-2">
            {plans.map((p) => (
              <button
                key={p.id}
                aria-pressed={p.id === plan.id}
                onClick={() => {
                  setPlanId(p.id);
                  setSelected(null);
                }}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold text-white ${
                  p.id === plan.id ? "border-violet bg-violet" : "border-plum-line"
                }`}
              >
                {p.label || `Level ${p.level}`}
              </button>
            ))}
          </div>
        )}
      </div>
      <Legend />

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_24rem]">
        {mode === "2d" ? (
          // Keyed so zoom resets when the floor changes.
          <Map2D key={plan.id} {...props} />
        ) : (
          <Suspense fallback={<Loading label="Loading 3D view…" />}>
            <Map3D key={plan.id} {...props} metersPerPx={plan.meters_per_px} />
          </Suspense>
        )}
        {selectedRoom ? (
          // A bottom sheet over the map on phones, above the navigation bar.
          <aside className="fixed inset-x-0 bottom-[calc(67px+env(safe-area-inset-bottom))] z-20 max-h-[60vh] overflow-y-auto rounded-t-[26px] border border-line bg-white p-5 md:bottom-0 lg:static lg:max-h-[65vh] lg:rounded-panel">
            <RoomPanel room={selectedRoom} onClose={() => setSelected(null)} />
          </aside>
        ) : (
          <aside className="rounded-panel border border-line bg-white p-5 text-center">
            <p className="section-title">Tap a room</p>
            <p className="mt-1 text-[13px] text-muted">
              You will see what is on now and what comes next.
            </p>
          </aside>
        )}
      </div>
    </div>
  );
}

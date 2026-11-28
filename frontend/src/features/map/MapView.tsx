import { lazy, Suspense, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { FloorPlan } from "../../api/types";
import { AppHeader } from "../../components/AppHeader";
import { Loading } from "../../components/ui";
import { useNow } from "../../lib/useNow";
import { RoomPanel } from "../rooms/RoomPanel";
import { useEventData } from "../schedule/eventData";
import { liveRoomCodes, MAP_COLORS } from "./geometry";
import { Map2D, type MapProps } from "./Map2D";
import { MapToggle, type MapMode } from "./MapToggle";

// three.js is large, so it loads only when someone opens the 3D view.
const Map3D = lazy(() => import("./Map3D"));

/** `plans` are the ready floor plans, ordered by level; there is at least one. */
export function MapView({ plans }: { plans: FloorPlan[] }) {
  const { event, rooms, sessions } = useEventData();
  const now = useNow();
  const [planId, setPlanId] = useState<number | null>(null);
  const [mode, setMode] = useState<MapMode>("2d");
  // The selected room lives in the address, so "Show on map" links can pick one.
  const [params, setParams] = useSearchParams();
  const selected = params.get("room");

  const planWithSelected = plans.find((p) => p.geometry.rooms.some((r) => r.code === selected));
  const plan = planWithSelected ?? plans.find((p) => p.id === planId) ?? plans[0];
  const selectedRoom = planWithSelected && rooms.find((r) => r.code === selected);
  const liveCodes = liveRoomCodes(sessions, now);

  const select = (code: string | null) => {
    setPlanId(plan.id); // stay on this floor when the selection is cleared
    setParams(code === null ? {} : { room: code }, { replace: true });
  };

  const props: MapProps = {
    drawing: plan.drawing,
    imageWidth: plan.image_w,
    imageHeight: plan.image_h,
    geometry: plan.geometry,
    roomNames: new Map(rooms.map((r) => [r.code, r.name])),
    layouts: new Map(rooms.flatMap((r) => (r.layout ? [[r.code, r.layout] as const] : []))),
    selected,
    liveCodes,
    onSelect: select,
  };

  return (
    <>
      <AppHeader
        eyebrow={event.venue_name || event.name}
        title="Venue map"
        width="max-w-7xl"
        action={<MapToggle mode={mode} onChange={setMode} />}
      />
      <div className="mx-auto max-w-7xl space-y-3 px-5 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Floor" className="flex flex-1 flex-wrap gap-2">
            {plans.map((p) => (
              <button
                key={p.id}
                aria-pressed={p.id === plan.id}
                onClick={() => {
                  setPlanId(p.id);
                  setParams({}, { replace: true });
                }}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
                  p.id === plan.id
                    ? "border-violet bg-violet text-white"
                    : "border-line bg-white"
                }`}
              >
                {p.label || `Level ${p.level}`}
              </button>
            ))}
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <span
              className="size-2.5 rounded-sm border border-magenta"
              style={{ background: MAP_COLORS.live }}
            />
            Live now
          </p>
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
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
            <aside className="fixed inset-x-0 bottom-[calc(67px+env(safe-area-inset-bottom))] z-20 max-h-[60vh] overflow-y-auto rounded-t-[26px] border border-line bg-white p-5 md:bottom-0 md:left-56 xl:static xl:max-h-[65vh] xl:rounded-panel">
              <RoomPanel room={selectedRoom} onClose={() => select(null)} />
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
    </>
  );
}

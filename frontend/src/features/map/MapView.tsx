import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { FloorPlan } from "../../api/types";
import { SearchIcon } from "../../components/icons";
import { Loading } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { markDone } from "../../lib/readiness";
import { zoneAbbreviation } from "../../lib/time";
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
  const { t } = useI18n();
  const [planId, setPlanId] = useState<number | null>(null);
  const [mode, setMode] = useState<MapMode>("2d");
  const [search, setSearch] = useState("");
  // The selected room lives in the address, so "Show on map" links can pick one.
  const [params, setParams] = useSearchParams();
  const selected = params.get("room");
  const from = params.get("from");

  useEffect(() => markDone(event.slug, "route"), [event.slug]);

  const planOf = (code: string | null) =>
    plans.find((p) => p.geometry.rooms.some((r) => r.code === code));
  const planWithSelected = planOf(selected);
  const plan = planWithSelected ?? plans.find((p) => p.id === planId) ?? plans[0];
  const selectedRoom = planWithSelected && rooms.find((r) => r.code === selected);
  const startRoom = from !== selected ? rooms.find((r) => r.code === from) : undefined;
  const startPlan = startRoom && planOf(startRoom.code);
  const liveCodes = liveRoomCodes(sessions, now);

  // Only rooms that are really on a map can be found on it.
  const needle = search.trim().toLocaleLowerCase();
  const destinations = rooms.filter(
    (room) =>
      planOf(room.code) &&
      [room.code, room.name, room.location_text].some((text) =>
        text.toLocaleLowerCase().includes(needle),
      ),
  );

  const select = (code: string | null) => {
    setPlanId(plan.id); // stay on this floor when the selection is cleared
    setParams(code === null ? {} : { room: code, ...(from ? { from } : {}) }, {
      replace: true,
    });
  };

  const props: MapProps = {
    drawing: plan.drawing,
    imageWidth: plan.image_w,
    imageHeight: plan.image_h,
    geometry: plan.geometry,
    roomNames: new Map(rooms.map((r) => [r.code, r.name])),
    layouts: new Map(rooms.flatMap((r) => (r.layout ? [[r.code, r.layout] as const] : []))),
    selected,
    start: startRoom ? { code: startRoom.code, label: t("map.start") } : null,
    liveCodes,
    onSelect: select,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-3 px-5 pt-3 md:pt-5">
      <h1 className="sr-only">{t("map.title")}</h1>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (destinations[0]) {
            select(destinations[0].code);
            setSearch("");
          }
        }}
      >
        <label className="relative block max-w-xl">
          <span className="sr-only">{t("rooms.search")}</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            className="input min-h-12 rounded-[14px] pl-11"
            placeholder={t("map.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </form>
      <div className="flex gap-2 overflow-x-auto py-1">
        {destinations.map((room) => (
          <button
            key={room.id}
            aria-pressed={room.code === selected}
            onClick={() => select(room.code)}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-[13px] font-semibold ${
              room.code === selected
                ? "border-magenta bg-magenta text-white"
                : "border-line bg-white"
            }`}
          >
            {room.name}
          </button>
        ))}
        {needle !== "" && destinations.length === 0 && (
          <p role="status" className="py-3 text-[13px] text-muted">
            {t("rooms.noMatch")}
          </p>
        )}
        <Link
          to={`/e/${event.slug}/rooms`}
          className="flex min-h-11 shrink-0 items-center rounded-full border border-violet-line bg-violet-tint px-4 text-[13px] font-semibold text-violet-700"
        >
          {t("map.allRooms")}
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {plans.length > 1 && (
          <div role="group" aria-label={t("map.floor")} className="flex flex-wrap gap-2">
            {plans.map((p) => (
              <button
                key={p.id}
                aria-pressed={p.id === plan.id}
                onClick={() => {
                  setPlanId(p.id);
                  setParams(from ? { from } : {}, { replace: true });
                }}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
                  p.id === plan.id
                    ? "border-violet bg-violet text-white"
                    : "border-line bg-white"
                }`}
              >
                {p.label || t("map.level", { level: p.level })}
              </button>
            ))}
          </div>
        )}
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span
            className="size-2.5 rounded-sm border border-magenta"
            style={{ background: MAP_COLORS.live }}
          />
          {t("map.live")}
        </p>
        <div className="on-plum ml-auto">
          <MapToggle mode={mode} onChange={setMode} />
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {mode === "2d" ? (
          // Keyed so zoom resets when the floor changes.
          <Map2D key={plan.id} {...props} />
        ) : (
          <Suspense fallback={<Loading label={t("map.loading3d")} />}>
            <Map3D key={plan.id} {...props} metersPerPx={plan.meters_per_px} />
          </Suspense>
        )}
        {selectedRoom ? (
          // A bottom sheet over the map on phones, above the navigation bar.
          <aside className="fixed inset-x-3 bottom-[calc(90px+env(safe-area-inset-bottom))] z-20 mx-auto max-h-[55vh] max-w-md overflow-y-auto rounded-[22px] border border-line bg-white p-5 shadow-[0_14px_34px_rgba(42,11,51,.18)] md:bottom-3 md:left-60 xl:static xl:max-h-[65vh] xl:max-w-none xl:shadow-none">
            <RoomPanel
              room={selectedRoom}
              from={startRoom}
              fromOtherFloor={startPlan !== undefined && startPlan.id !== plan.id}
              onClose={() => select(null)}
            />
          </aside>
        ) : (
          <aside className="rounded-panel border border-line bg-white p-5 text-center">
            <p className="section-title">{t("map.tapRoom")}</p>
            <p className="mt-1 text-[13px] text-muted">{t("map.tapRoomHint")}</p>
          </aside>
        )}
      </div>
      <p className="text-center text-xs text-muted">
        {t("schedule.timesIn", { zone: zoneAbbreviation(now, event.timezone) })}
      </p>
    </div>
  );
}

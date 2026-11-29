import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { FloorPlan } from "../../api/types";
import { SearchIcon } from "../../components/icons";
import { isRoomIcon, RoomIcon } from "../../components/roomIcons";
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
      // "toilets" or "food" finds rooms by what they are for, too.
      [
        room.code,
        room.name,
        room.location_text,
        isRoomIcon(room.icon) ? t(`roomIcon.${room.icon}`) : "",
      ].some((text) =>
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
    roomColors: new Map(
      rooms.flatMap((r) => (r.color ? [[r.code, r.color] as const] : [])),
    ),
    roomIcons: new Map(
      rooms.flatMap((r) => (r.icon ? [[r.code, r.icon] as const] : [])),
    ),
    layouts: new Map(rooms.flatMap((r) => (r.layout ? [[r.code, r.layout] as const] : []))),
    selected,
    start: startRoom ? { code: startRoom.code, label: t("map.start") } : null,
    liveCodes,
    onSelect: select,
  };

  return (
    // Sized to the space above the navigation bar, so nothing covers the map.
    <div className="mx-auto flex h-[calc(100dvh-7rem)] min-h-[38rem] max-w-7xl animate-rise flex-col gap-2.5 px-4 pt-3 md:h-[calc(100dvh-2rem)] md:pt-5">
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
            className="input rounded-full pl-11 shadow-soft"
            placeholder={t("map.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </form>
      <div className="-my-1 flex shrink-0 gap-2 overflow-x-auto py-1 [scrollbar-width:none]">
        {destinations.map((room) => (
          <button
            key={room.id}
            aria-pressed={room.code === selected}
            onClick={() => select(room.code)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-all active:scale-95 ${
              room.code === selected
                ? "border-magenta bg-magenta text-white"
                : "border-line bg-white hover:border-violet-line"
            }`}
          >
            {isRoomIcon(room.icon) && <RoomIcon icon={room.icon} className="size-4" />}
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
        <div className="on-plum ml-auto [&_button]:min-h-9 [&_button]:min-w-12">
          <MapToggle mode={mode} onChange={setMode} />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:grid-rows-[minmax(0,1fr)]">
        {/* Both views are made to fill whatever height is left. */}
        <div
          className={`min-h-48 flex-1 [&>div]:h-full [&>div>svg]:h-full ${
            mode === "2d" ? "[&>div>svg]:pr-12" : ""
          }`}
        >
          {mode === "2d" ? (
            // Keyed so zoom resets when the floor changes.
            <Map2D key={plan.id} {...props} />
          ) : (
            <Suspense fallback={<Loading label={t("map.loading3d")} />}>
              <Map3D key={plan.id} {...props} metersPerPx={plan.meters_per_px} />
            </Suspense>
          )}
        </div>
        {selectedRoom ? (
          <aside className="max-h-[52%] shrink-0 overflow-y-auto rounded-panel border border-line-soft bg-white p-4 shadow-lift xl:max-h-full">
            <RoomPanel
              room={selectedRoom}
              from={startRoom}
              fromOtherFloor={startPlan !== undefined && startPlan.id !== plan.id}
              onClose={() => select(null)}
            />
          </aside>
        ) : (
          <aside className="shrink-0 rounded-panel border border-line-soft bg-white p-4 text-center shadow-soft xl:self-start">
            <p className="section-title">{t("map.tapRoom")}</p>
            <p className="mt-1 text-[13px] text-muted">{t("map.tapRoomHint")}</p>
          </aside>
        )}
      </div>
      <p className="shrink-0 text-center text-[11px] text-muted">
        {t("schedule.timesIn", { zone: zoneAbbreviation(now, event.timezone) })}
      </p>
    </div>
  );
}

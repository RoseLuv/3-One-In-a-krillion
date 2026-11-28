import type { MapGeometry } from "../../api/types";
import { MAP_COLORS, polygonPath } from "./geometry";
import { usePanZoom } from "./usePanZoom";

export interface MapProps {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  geometry: MapGeometry;
  /** Room code → display name. */
  roomNames: Map<string, string>;
  selected: string | null;
  liveCodes: Set<string>;
  onSelect: (code: string) => void;
}

/** The plan image with room polygons on top. */
export function Map2D({
  imageUrl,
  imageWidth,
  imageHeight,
  geometry,
  roomNames,
  selected,
  liveCodes,
  onSelect,
}: MapProps) {
  const { svgRef, handlers, viewBox, viewWidth, zoomIn, zoomOut, reset } = usePanZoom(
    imageWidth,
    imageHeight,
  );
  const fontSize = viewWidth / 60; // keeps labels the same size on screen while zooming

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className="h-[65vh] w-full cursor-grab touch-none rounded-xl border border-slate-200 bg-white select-none active:cursor-grabbing"
        {...handlers}
      >
        <image href={imageUrl} width={imageWidth} height={imageHeight} />
        {geometry.rooms.map((room) => {
          const isSelected = room.code === selected;
          const isLive = liveCodes.has(room.code);
          const color = isSelected ? MAP_COLORS.selected : isLive ? MAP_COLORS.live : MAP_COLORS.idle;
          const name = roomNames.get(room.code) ?? room.code;
          return (
            <path
              key={room.code}
              d={polygonPath(room.polygon, imageWidth, imageHeight)}
              fill={color}
              fillOpacity={isSelected ? 0.4 : isLive ? 0.35 : 0.15}
              stroke={color}
              strokeWidth={isSelected ? 3 : 1.5}
              vectorEffect="non-scaling-stroke"
              className="cursor-pointer outline-none hover:fill-opacity-40 focus-visible:stroke-amber-500"
              role="button"
              tabIndex={0}
              aria-label={`${name} (${room.code})${isLive ? ", session on now" : ""}`}
              aria-pressed={isSelected}
              onClick={() => onSelect(room.code)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(room.code);
                }
              }}
            />
          );
        })}
        {geometry.rooms.map((room) => (
          <text
            key={room.code}
            x={room.label_anchor[0] * imageWidth}
            y={room.label_anchor[1] * imageHeight}
            fontSize={fontSize}
            textAnchor="middle"
            dominantBaseline="middle"
            className="pointer-events-none fill-slate-900 font-semibold"
            stroke="white"
            strokeWidth={fontSize / 4}
            paintOrder="stroke"
          >
            {roomNames.get(room.code) ?? room.code}
          </text>
        ))}
      </svg>
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button className="btn-secondary" onClick={zoomIn} aria-label="Zoom in">
          +
        </button>
        <button className="btn-secondary" onClick={zoomOut} aria-label="Zoom out">
          −
        </button>
        <button className="btn-secondary" onClick={reset} aria-label="Reset view">
          ⤢
        </button>
      </div>
    </div>
  );
}

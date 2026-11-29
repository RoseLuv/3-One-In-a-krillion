import { useEffect, useState } from "react";
import type { Drawing, RoomLayout, MapGeometry } from "../../api/types";
import { MaximizeIcon, MinusIcon, PlusIcon } from "../../components/icons";
import { isRoomIcon, ROOM_ICON_PATHS } from "../../components/roomIcons";
import { DrawingLayer } from "./DrawingLayer";
import { MAP_COLORS, hexWithAlpha, polygonPath } from "./geometry";
import { usePanZoom } from "./usePanZoom";

export interface MapProps {
  /** The organiser's floor drawing. The uploaded plan is never shown on maps. */
  drawing: Drawing | null;
  imageWidth: number;
  imageHeight: number;
  geometry: MapGeometry;
  /** Room code → display name. */
  roomNames: Map<string, string>;
  /** Room code → the organiser's chosen colour; rooms missing here use the default. */
  roomColors?: Map<string, string>;
  /** Room code → what the room is for (food, wc…), drawn as an icon by its name. */
  roomIcons?: Map<string, string>;
  selected: string | null;
  /** Where the participant is coming from, marked in the 2D view. */
  start?: { code: string; label: string } | null;
  liveCodes: Set<string>;
  /** Called with the room code to focus it, or null to leave focus. */
  onSelect: (code: string | null) => void;
  /** Room code → interior, drawn in the 3D view. */
  layouts?: Map<string, RoomLayout>;
}

function useSize(element: React.RefObject<SVGSVGElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [element]);
  return size;
}

/** The floor drawing with room polygons on top. */
export function Map2D({
  drawing,
  imageWidth,
  imageHeight,
  geometry,
  roomNames,
  roomColors,
  roomIcons,
  selected,
  start,
  liveCodes,
  onSelect,
}: MapProps) {
  const { svgRef, handlers, viewBox, viewWidth, zoomIn, zoomOut, reset } = usePanZoom(
    imageWidth,
    imageHeight,
  );
  const { width: pixelWidth, height: pixelHeight } = useSize(svgRef);
  // SVG units per screen pixel, so labels stay readable on any screen and zoom level.
  const viewHeight = viewWidth * (imageHeight / imageWidth);
  const unit =
    pixelWidth && pixelHeight
      ? Math.max(viewWidth / pixelWidth, viewHeight / pixelHeight)
      : viewWidth / 360;
  const fontSize = unit * 12;

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className="h-[65vh] w-full cursor-grab touch-none rounded-card border border-line bg-[#fbf7fa] select-none active:cursor-grabbing"
        {...handlers}
      >
        <rect width={imageWidth} height={imageHeight} fill="#ffffff" />
        <DrawingLayer drawing={drawing} width={imageWidth} height={imageHeight} />
        {geometry.rooms.map((room) => {
          const isSelected = room.code === selected;
          const isLive = liveCodes.has(room.code);
          const isStart = !isSelected && room.code === start?.code;
          // A coloured room keeps its identity at the idle fill's low opacity.
          const roomColor = roomColors?.get(room.code);
          const color = isSelected
            ? MAP_COLORS.selected
            : isStart
              ? MAP_COLORS.idle
              : isLive
                ? MAP_COLORS.live
                : roomColor
                  ? hexWithAlpha(roomColor, 0.5)
                  : MAP_COLORS.idle;
          const name = roomNames.get(room.code) ?? room.code;
          return (
            <path
              key={room.code}
              d={polygonPath(room.polygon, imageWidth, imageHeight)}
              fill={color}
              fillOpacity={isSelected ? 0.5 : isStart ? 0.35 : isLive ? 0.4 : roomColor ? 0.85 : 0.1}
              // The pale live fill needs a darker edge to stand out.
              stroke={isLive && !isSelected && !isStart ? MAP_COLORS.selected : color}
              strokeWidth={isSelected || isStart ? 3 : 1.5}
              vectorEffect="non-scaling-stroke"
              className="cursor-pointer outline-none hover:fill-opacity-60 focus-visible:stroke-plum-900"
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
        {geometry.rooms.map((room) => {
          const icon = roomIcons?.get(room.code);
          if (!isRoomIcon(icon)) return null;
          const size = fontSize * 2.4;
          return (
            <svg
              key={`icon-${room.code}`}
              x={room.label_anchor[0] * imageWidth - size / 2}
              y={room.label_anchor[1] * imageHeight - fontSize * 0.8 - size}
              width={size}
              height={size}
              viewBox="-3 -3 30 30"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none text-plum-900"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="14.5" fill="white" stroke="none" opacity={0.9} />
              {ROOM_ICON_PATHS[icon]}
            </svg>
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
            className="pointer-events-none fill-ink font-semibold"
            stroke="white"
            strokeWidth={fontSize / 4}
            paintOrder="stroke"
          >
            {roomNames.get(room.code) ?? room.code}
            {room.code === start?.code && (
              <tspan x={room.label_anchor[0] * imageWidth} dy="1.3em" className="fill-violet-700">
                ● {start.label}
              </tspan>
            )}
          </text>
        ))}
      </svg>
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button className="btn-outline size-11 px-0" onClick={zoomIn} aria-label="Zoom in">
          <PlusIcon />
        </button>
        <button className="btn-outline size-11 px-0" onClick={zoomOut} aria-label="Zoom out">
          <MinusIcon />
        </button>
        <button className="btn-outline size-11 px-0" onClick={reset} aria-label="Reset view">
          <MaximizeIcon />
        </button>
      </div>
    </div>
  );
}

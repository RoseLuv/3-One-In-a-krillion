import { useFloorPlans } from "../../api/public";
import { useI18n } from "../../lib/i18n";
import { polygonPath } from "../map/geometry";
import { useEventData } from "../schedule/eventData";

/**
 * A small picture of the real floor with the destination highlighted. It renders
 * nothing unless a built floor plan contains the room, and draws no walking route.
 */
export function MiniMap({ code, from }: { code: string; from: string | null }) {
  const { event, rooms } = useEventData();
  const { t } = useI18n();
  const plans = useFloorPlans(event.slug, event.has_map);
  const plan = plans.data?.find((p) => p.geometry.rooms.some((r) => r.code === code));
  if (!plan) return null;

  // Crop to the tagged rooms, so empty parts of the sheet do not shrink the map.
  const points = plan.geometry.rooms.flatMap((r) => r.polygon);
  const xs = points.map(([x]) => x * plan.image_w);
  const ys = points.map(([, y]) => y * plan.image_h);
  const pad = Math.max(plan.image_w, plan.image_h) * 0.03;
  const left = Math.min(...xs) - pad;
  const top = Math.min(...ys) - pad;
  const width = Math.max(...xs) + pad - left;
  const height = Math.max(...ys) + pad - top;
  const name = rooms.find((r) => r.code === code)?.name ?? code;

  return (
    <svg
      viewBox={`${left} ${top} ${width} ${height}`}
      role="img"
      aria-label={t("today.miniMap", { name })}
      className="h-32 w-full"
    >
      {plan.geometry.rooms.map((room) => {
        const target = room.code === code;
        const start = room.code === from;
        return (
          <path
            key={room.code}
            d={polygonPath(room.polygon, plan.image_w, plan.image_h)}
            fill={target ? "#c8137a" : start ? "#6d28d9" : "#3d1747"}
            stroke={target ? "#ff8fcb" : start ? "#dccbf7" : "#5a2f63"}
            strokeWidth={target || start ? 2 : 1}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

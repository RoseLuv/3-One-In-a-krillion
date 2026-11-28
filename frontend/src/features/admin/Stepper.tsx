import {
  useAdminFloorPlans,
  useAdminMaterials,
  useAdminRooms,
  useAdminSessions,
} from "../../api/admin";
import type { AdminEvent } from "../../api/types";
import { CheckIcon } from "../../components/icons";
import { hasContent } from "../map/drawing";
import { needsReview } from "./ReviewSchedule";

export const STEPS = [
  ["details", "Event details PDF"],
  ["floor-plans", "Floor plans"],
  ["draw", "Floor drawing"],
  ["tag", "Tag rooms"],
  ["build", "Build model"],
  ["interiors", "Room interiors"],
  ["review", "Review links"],
  ["materials", "Slides and photos"],
  ["publish", "Publish"],
] as const;

export type Step = (typeof STEPS)[number][0];

export function Stepper({
  event,
  step,
  onSelect,
}: {
  event: AdminEvent;
  step: Step;
  onSelect: (step: Step) => void;
}) {
  const rooms = useAdminRooms(event.id).data;
  const sessions = useAdminSessions(event.id).data;
  const plans = useAdminFloorPlans(event.id).data;
  const materials = useAdminMaterials(event.id).data;

  // A tick reflects saved data, not just having visited the step.
  const done: Record<Step, boolean> = {
    details: event.starts_on !== null || (sessions?.length ?? 0) > 0,
    "floor-plans": (plans?.length ?? 0) > 0,
    draw: plans?.some((p) => hasContent(p.drawing)) ?? false,
    tag: rooms?.some((r) => r.outline) ?? false,
    build: plans?.some((p) => p.status === "ready") ?? false,
    interiors: rooms?.some((r) => r.layout?.items.length) ?? false,
    review: (sessions?.length ?? 0) > 0 && !sessions!.some(needsReview),
    materials: (materials?.length ?? 0) > 0,
    publish: event.is_published,
  };

  return (
    <nav aria-label="Setup steps">
      <p className="eyebrow mb-2 px-3 text-muted">Event setup</p>
      <ol className="space-y-1">
        {STEPS.map(([key, label], index) => {
          const current = key === step;
          const complete = !current && done[key];
          return (
            <li key={key}>
              <button
                aria-current={current ? "step" : undefined}
                onClick={() => onSelect(key)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-left text-sm ${
                  current
                    ? "bg-magenta-tint font-bold text-magenta-700"
                    : "font-medium hover:bg-ground"
                }`}
              >
                <span
                  aria-hidden
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                    current
                      ? "border-magenta bg-magenta text-white"
                      : complete
                        ? "border-violet bg-violet text-white"
                        : "border-[#cdb8cf] bg-white text-muted"
                  }`}
                >
                  {complete ? <CheckIcon className="size-4" /> : index + 1}
                </span>
                {label}
                {complete && <span className="sr-only">, done</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

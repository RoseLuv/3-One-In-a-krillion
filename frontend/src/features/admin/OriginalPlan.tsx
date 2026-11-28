import { useState } from "react";
import { ErrorNote } from "../../components/ui";
import { useAdminImage } from "./useAdminImage";

/**
 * The uploaded plan, for the organiser only. It starts hidden every time and is not
 * even downloaded until they ask to see it.
 */
export function useOriginalPlan(planId: number) {
  const [shown, setShown] = useState(false);
  const [opacity, setOpacity] = useState(0.6);
  const image = useAdminImage(planId, shown);
  return {
    shown,
    setShown,
    opacity,
    setOpacity,
    url: shown ? image.url : null,
    error: shown ? image.error : null,
  };
}

export function OriginalPlanControls({ plan }: { plan: ReturnType<typeof useOriginalPlan> }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        aria-pressed={plan.shown}
        className={plan.shown ? "btn-dark" : "btn-outline"}
        onClick={() => plan.setShown(!plan.shown)}
      >
        {plan.shown ? "Hide original plan" : "Show original plan"}
      </button>
      {plan.shown && (
        <label className="flex items-center gap-2 text-xs">
          Strength
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={plan.opacity}
            onChange={(e) => plan.setOpacity(Number(e.target.value))}
          />
        </label>
      )}
      <p className="text-xs text-muted">
        {plan.shown && !plan.url && !plan.error
          ? "Loading the original…"
          : "Only organisers can open the uploaded plan."}
      </p>
      <ErrorNote error={plan.error} />
    </div>
  );
}

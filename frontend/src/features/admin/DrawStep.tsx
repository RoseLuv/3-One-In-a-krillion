import { useState } from "react";
import { useAdminFloorPlans } from "../../api/admin";
import type { Drawing } from "../../api/types";
import { PlusIcon } from "../../components/icons";
import { EmptyState, ErrorNote, Loading } from "../../components/ui";
import { AiPlanAssist } from "./AiPlanAssist";
import { DrawingEditor } from "./DrawingEditor";
import { mayDiscard } from "./unsaved";
import { useCreateBlankFloor } from "./useCreateBlankFloor";

export function DrawStep({
  eventId,
  onDirtyChange,
  onAddFloor,
}: {
  eventId: number;
  onDirtyChange: (dirty: boolean) => void;
  onAddFloor: () => void;
}) {
  const plans = useAdminFloorPlans(eventId);
  const blank = useCreateBlankFloor(eventId);
  const [planId, setPlanId] = useState<number | null>(null);
  // The AI's drawing, used until the refetched plan carries it; the editor remounts on it.
  const [traced, setTraced] = useState<{ planId: number; drawing: Drawing; n: number } | null>(null);

  if (!plans.data) return plans.error ? <ErrorNote error={plans.error} /> : <Loading />;
  if (plans.data.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState>
          Add a floor first. Draw it on a blank canvas, or upload a plan to trace. An uploaded
          plan stays private.
        </EmptyState>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-primary"
            disabled={blank.isPending}
            onClick={() => blank.mutate({ level: 0, label: "" })}
          >
            <PlusIcon className="size-4" />
            {blank.isPending ? "Adding…" : "Start blank floor"}
          </button>
          <button className="btn-outline" onClick={onAddFloor}>
            Upload a plan
          </button>
        </div>
        <ErrorNote error={blank.error} />
      </div>
    );
  }
  const plan = plans.data.find((p) => p.id === planId) ?? plans.data[0];

  return (
    <div className="space-y-3">
      {plans.data.length > 1 && (
        <div role="group" aria-label="Floor" className="flex flex-wrap justify-end gap-2">
          {plans.data.map((p) => (
            <button
              key={p.id}
              aria-pressed={p.id === plan.id}
              onClick={() => {
                if (p.id !== plan.id && mayDiscard()) setPlanId(p.id);
              }}
              className={`min-h-11 rounded-full border px-4 text-xs font-semibold ${
                p.id === plan.id ? "border-violet bg-violet text-white" : "border-line bg-white"
              }`}
            >
              {p.label || `Level ${p.level}`}
            </button>
          ))}
        </div>
      )}
      {!plan.is_blank && (
        <AiPlanAssist
          key={`ai-${plan.id}`}
          eventId={eventId}
          plan={plan}
          findRooms={false}
          onResult={(result) => {
            if (result.drawing) {
              setTraced({ planId: plan.id, drawing: result.drawing, n: (traced?.n ?? 0) + 1 });
            }
          }}
        />
      )}
      <DrawingEditor
        key={`${plan.id}-${traced?.planId === plan.id ? traced.n : 0}`}
        eventId={eventId}
        plan={traced?.planId === plan.id ? { ...plan, drawing: traced.drawing } : plan}
        onDirtyChange={onDirtyChange}
      />
    </div>
  );
}

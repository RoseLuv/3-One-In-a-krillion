import { useState } from "react";
import { useAdminFloorPlans } from "../../api/admin";
import { PlusIcon } from "../../components/icons";
import { EmptyState, ErrorNote, Loading } from "../../components/ui";
import { DrawingEditor } from "./DrawingEditor";
import { mayDiscard } from "./unsaved";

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
  const [planId, setPlanId] = useState<number | null>(null);

  if (!plans.data) return plans.error ? <ErrorNote error={plans.error} /> : <Loading />;
  if (plans.data.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState>
          Add a floor first. Its uploaded plan sets the size of your drawing and stays private.
        </EmptyState>
        <button className="btn-primary" onClick={onAddFloor}>
          <PlusIcon className="size-4" />
          Add floor
        </button>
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
      <DrawingEditor key={plan.id} eventId={eventId} plan={plan} onDirtyChange={onDirtyChange} />
    </div>
  );
}

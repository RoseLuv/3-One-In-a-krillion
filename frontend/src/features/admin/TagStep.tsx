import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { adminKeys, adminRequest, useAdminFloorPlans } from "../../api/admin";
import type { AdminRoom } from "../../api/types";
import { PlusIcon } from "../../components/icons";
import { EmptyState, ErrorNote, Loading } from "../../components/ui";
import { FloorPlanTagger } from "./FloorPlanTagger";

export function TagStep({
  eventId,
  dirty,
  onDirtyChange,
  onAddFloor,
  onBuild,
}: {
  eventId: number;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onAddFloor: () => void;
  onBuild: () => void;
}) {
  const plans = useAdminFloorPlans(eventId);
  // The tagger copies this into local state, so it must never start from a stale
  // cache: gcTime 0 forces a fresh fetch each time this step opens.
  const rooms = useQuery({
    queryKey: [...adminKeys.event(eventId), "rooms", "tagging"],
    queryFn: () => adminRequest<AdminRoom[]>(`/events/${eventId}/rooms`),
    gcTime: 0,
  });
  const [planId, setPlanId] = useState<number | null>(null);

  if (!plans.data || !rooms.data) {
    const error = plans.error ?? rooms.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }
  if (plans.data.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState>
          Add a floor first, by uploading a plan or starting a blank one. Without a floor, the
          event runs as a room list and there is nothing to tag.
        </EmptyState>
        <button className="btn-primary" onClick={onAddFloor}>
          <PlusIcon className="size-4" />
          Add floor
        </button>
      </div>
    );
  }
  const plan = plans.data.find((p) => p.id === planId) ?? plans.data[0];
  const taggedOn = (id: number) =>
    rooms.data.filter((r) => r.floor_plan_id === id && r.outline).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div role="group" aria-label="Floor plan" className="flex flex-wrap gap-2">
          {plans.data.map((p) => {
            const count = taggedOn(p.id);
            return (
              <button
                key={p.id}
                aria-pressed={p.id === plan.id}
                onClick={() => {
                  if (p.id === plan.id) return;
                  if (dirty && !window.confirm("Discard unsaved changes?")) return;
                  setPlanId(p.id);
                }}
                className={`min-h-11 rounded-full border px-4 text-xs font-semibold ${
                  p.id === plan.id
                    ? "border-violet bg-violet text-white"
                    : "border-line bg-white"
                }`}
              >
                {p.label || `Level ${p.level}`} · {count} {count === 1 ? "room" : "rooms"}
              </button>
            );
          })}
        </div>
        <button
          className="min-h-11 px-2 text-xs font-semibold text-violet-700 hover:underline"
          onClick={onAddFloor}
        >
          + Add floor
        </button>
      </div>
      {plan.status === "building" ? (
        <Loading label="This floor's model is being built. Tagging is locked until it finishes." />
      ) : (
        <FloorPlanTagger
          key={plan.id}
          eventId={eventId}
          plan={plan}
          rooms={rooms.data}
          onDirtyChange={onDirtyChange}
          onBuild={onBuild}
        />
      )}
    </div>
  );
}

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { adminKeys, adminRequest, useAdminFloorPlans } from "../../api/admin";
import type { AdminRoom } from "../../api/types";
import { EmptyState, ErrorNote, Loading } from "../../components/ui";
import { FloorPlanTagger } from "./FloorPlanTagger";

export function TagStep({
  eventId,
  dirty,
  onDirtyChange,
}: {
  eventId: number;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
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
      <EmptyState>
        Upload a floor plan first. Without one, the event runs as a room list and there is nothing
        to tag.
      </EmptyState>
    );
  }
  const plan = plans.data.find((p) => p.id === planId) ?? plans.data[0];

  return (
    <div className="space-y-3">
      {plans.data.length > 1 && (
        <select
          aria-label="Floor plan"
          className="input w-auto"
          value={plan.id}
          onChange={(e) => {
            if (dirty && !window.confirm("Discard unsaved room changes?")) return;
            setPlanId(Number(e.target.value));
          }}
        >
          {plans.data.map((p) => (
            <option key={p.id} value={p.id}>
              Level {p.level} {p.label}
            </option>
          ))}
        </select>
      )}
      {plan.status === "building" ? (
        <Loading label="This floor's model is being built. Tagging is locked until it finishes." />
      ) : (
        <FloorPlanTagger
          key={plan.id}
          eventId={eventId}
          plan={plan}
          rooms={rooms.data}
          onDirtyChange={onDirtyChange}
        />
      )}
    </div>
  );
}

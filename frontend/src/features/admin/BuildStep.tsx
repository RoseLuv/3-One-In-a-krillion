import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { adminKeys, adminRequest, useAdminFloorPlans, useAdminRooms } from "../../api/admin";
import type { AdminFloorPlan, AdminRoom, AIJob } from "../../api/types";
import { Badge, EmptyState, ErrorNote, Loading, Warnings } from "../../components/ui";
import { Map2D } from "../map/Map2D";
import { JobStatusNote } from "./JobStatusNote";
import { useAdminMutation } from "./useAdminMutation";

function Preview({ plan, rooms }: { plan: AdminFloorPlan; rooms: AdminRoom[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  if (!plan.geometry) return null;
  return (
    <Map2D
      drawing={plan.drawing}
      imageWidth={plan.image_w}
      imageHeight={plan.image_h}
      geometry={plan.geometry}
      roomNames={new Map(rooms.map((r) => [r.code, r.name]))}
      roomColors={new Map(
        rooms.flatMap((r) => (r.color ? [[r.code, r.color] as const] : [])),
      )}
      roomIcons={new Map(
        rooms.flatMap((r) => (r.icon ? [[r.code, r.icon] as const] : [])),
      )}
      selected={selected}
      liveCodes={new Set()}
      onSelect={setSelected}
    />
  );
}

function PlanCard({
  eventId,
  plan,
  rooms,
}: {
  eventId: number;
  plan: AdminFloorPlan;
  rooms: AdminRoom[];
}) {
  const tagged = rooms.filter((r) => r.floor_plan_id === plan.id && r.outline).length;
  const build = useAdminMutation(eventId, () =>
    adminRequest<AIJob>(`/floor-plans/${plan.id}/build`, { method: "POST" }),
  );
  const job = plan.latest_job;

  return (
    <section className="card space-y-3">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 font-semibold">
          Level {plan.level} {plan.label}
        </h2>
        <span className="text-sm text-muted">{tagged} rooms tagged</span>
        <Badge
          tone={plan.status === "ready" ? "green" : plan.status === "failed" ? "red" : "slate"}
        >
          {plan.status}
        </Badge>
        <button
          className="btn-primary"
          disabled={tagged === 0 || plan.status === "building" || build.isPending}
          onClick={() => build.mutate()}
        >
          {plan.status === "failed"
            ? "Retry build"
            : plan.status === "ready"
              ? "Rebuild"
              : "Build model"}
        </button>
      </header>
      {plan.status === "ready" && (
        <p className="text-xs text-muted">Rebuilding hides this floor's map until it finishes.</p>
      )}
      <ErrorNote error={build.error} />
      {plan.status === "building" && <Loading label="Building the model…" />}
      {plan.status === "failed" && job && <JobStatusNote job={job} running="" />}
      <Warnings items={plan.geometry?.warnings ?? []} />
      {plan.status === "ready" && <Preview plan={plan} rooms={rooms} />}
    </section>
  );
}

export function BuildStep({ eventId }: { eventId: number }) {
  const plans = useAdminFloorPlans(eventId);
  const rooms = useAdminRooms(eventId);
  const queryClient = useQueryClient();
  const building = plans.data?.filter((p) => p.status === "building").length ?? 0;
  const previous = useRef(building);

  // A finished build may have assigned sessions to rooms.
  useEffect(() => {
    if (building < previous.current) {
      void queryClient.invalidateQueries({ queryKey: adminKeys.event(eventId) });
    }
    previous.current = building;
  }, [building, eventId, queryClient]);

  if (!plans.data || !rooms.data) {
    const error = plans.error ?? rooms.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }
  if (plans.data.length === 0) {
    return <EmptyState>No floor plan, so there is nothing to build.</EmptyState>;
  }
  return (
    <div className="space-y-3">
      {plans.data.map((plan) => (
        <PlanCard key={plan.id} eventId={eventId} plan={plan} rooms={rooms.data} />
      ))}
    </div>
  );
}

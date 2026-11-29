import { adminRequest, useAdminFloorPlans } from "../../api/admin";
import { Badge, ErrorNote } from "../../components/ui";
import { useAdminMutation } from "./useAdminMutation";

/** The floors the event already has, each with a way to delete it. */
export function FloorList({ eventId }: { eventId: number }) {
  const plans = useAdminFloorPlans(eventId);
  const remove = useAdminMutation(eventId, (id: number) =>
    adminRequest(`/floor-plans/${id}`, { method: "DELETE" }),
  );

  const confirmRemove = (id: number) => {
    const message = "Delete this floor plan and its room outlines? The rooms themselves are kept.";
    if (window.confirm(message)) remove.mutate(id);
  };

  return (
    <>
      <ErrorNote error={plans.error ?? remove.error} />
      <ul className="divide-y divide-line-soft">
        {plans.data?.map((plan) => (
          <li key={plan.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="flex-1 font-medium">
              Level {plan.level}
              {plan.label && ` – ${plan.label}`}
              <span className="ml-2 font-normal text-muted">
                {plan.is_blank ? "Blank floor" : `${plan.image_w} × ${plan.image_h}px`}
              </span>
            </span>
            <Badge tone={plan.status === "ready" ? "green" : "slate"}>{plan.status}</Badge>
            <button
              className="btn-danger"
              disabled={plan.status === "building"}
              onClick={() => confirmRemove(plan.id)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

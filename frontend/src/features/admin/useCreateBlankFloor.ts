import { adminRequest } from "../../api/admin";
import type { AdminFloorPlan } from "../../api/types";
import { useAdminMutation } from "./useAdminMutation";

/** Add a floor with an empty canvas, to draw without uploading a plan. */
export function useCreateBlankFloor(eventId: number, onCreated?: (plan: AdminFloorPlan) => void) {
  return useAdminMutation(
    eventId,
    (floor: { level: number; label: string }) =>
      adminRequest<AdminFloorPlan>(`/events/${eventId}/floor-plans/blank`, {
        method: "POST",
        json: floor,
      }),
    onCreated,
  );
}

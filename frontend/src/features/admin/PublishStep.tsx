import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  adminKeys,
  adminRequest,
  useAdminFloorPlans,
  useAdminRooms,
  useAdminSessions,
} from "../../api/admin";
import type { AdminEvent } from "../../api/types";
import { ErrorNote, Loading } from "../../components/ui";
import { hasContent } from "../map/drawing";
import { needsReview } from "./ReviewSchedule";
import { useAdminMutation } from "./useAdminMutation";

export function PublishStep({ event }: { event: AdminEvent }) {
  const rooms = useAdminRooms(event.id);
  const sessions = useAdminSessions(event.id);
  const plans = useAdminFloorPlans(event.id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const publish = useAdminMutation(event.id, (is_published: boolean) =>
    adminRequest(`/events/${event.id}/publish`, { method: "POST", json: { is_published } }),
  );
  const remove = useMutation({
    mutationFn: () => adminRequest(`/events/${event.id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await navigate("/admin");
      queryClient.removeQueries({ queryKey: adminKeys.event(event.id) });
      void queryClient.invalidateQueries({ queryKey: adminKeys.events });
    },
  });

  if (!rooms.data || !sessions.data || !plans.data) {
    const error = rooms.error ?? sessions.error ?? plans.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }
  const ready = plans.data.filter((p) => p.status === "ready").length;
  const flagged = sessions.data.filter(needsReview).length;
  const undrawn = plans.data.filter((p) => !hasContent(p.drawing)).length;

  return (
    <div className="space-y-3">
      <section className="card space-y-3">
        <h2 className="font-semibold">Publish</h2>
        <ul className="list-disc pl-5 text-sm">
          <li>{rooms.data.length} rooms</li>
          <li>{sessions.data.length} sessions</li>
          {flagged > 0 && (
            <li className="text-amber-800">{flagged} session links still need review</li>
          )}
          {undrawn > 0 && (
            <li className="text-amber-800">
              {undrawn === 1 ? "1 floor has" : `${undrawn} floors have`} no floor drawing, so the
              map shows only room shapes there
            </li>
          )}
          <li>
            {ready > 0
              ? `Map shown for ${ready} of ${plans.data.length} floor plans`
              : "No ready floor plan: participants see the room list, with no map tab"}
          </li>
        </ul>
        <p className="text-sm text-muted">
          {event.is_published
            ? "This event is visible to everyone."
            : "This event is a draft. Participants cannot see it."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            className={event.is_published ? "btn-secondary" : "btn-primary"}
            disabled={publish.isPending}
            onClick={() => publish.mutate(!event.is_published)}
          >
            {event.is_published ? "Unpublish" : "Publish event"}
          </button>
          {event.is_published && (
            <>
              <Link to={`/e/${event.slug}`} className="text-sm text-violet-700 hover:underline">
                Open the public page
              </Link>
              <a
                href={`/admin/events/${event.id}/screen`}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-violet-700 hover:underline"
              >
                Open the TV screen (QR code)
              </a>
            </>
          )}
        </div>
        <ErrorNote error={publish.error} />
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold text-red-700">Delete event</h2>
        <p className="text-sm text-muted">
          Removes the event, its schedule, rooms, plans and everyone's favorites for it.
        </p>
        <button
          className="btn-danger"
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm(`Permanently delete “${event.name}”?`)) remove.mutate();
          }}
        >
          Delete event
        </button>
        <ErrorNote error={remove.error} />
      </section>
    </div>
  );
}

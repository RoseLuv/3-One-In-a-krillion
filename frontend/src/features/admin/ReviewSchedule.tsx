import { useState } from "react";
import { adminRequest, useAdminRooms, useAdminSessions } from "../../api/admin";
import type { AdminSession } from "../../api/types";
import { Badge, EmptyState, ErrorNote, Loading } from "../../components/ui";
import { useAdminMutation } from "./useAdminMutation";

// Links below this confidence are flagged for a manual choice.
export const CONFIDENCE_THRESHOLD = 0.8;

export const needsReview = (s: AdminSession) =>
  !s.link_confirmed &&
  (s.room_id === null || (s.link_confidence ?? 0) < CONFIDENCE_THRESHOLD);

export function ReviewSchedule({ eventId }: { eventId: number }) {
  const sessions = useAdminSessions(eventId);
  const rooms = useAdminRooms(eventId);
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const patch = useAdminMutation(
    eventId,
    ({ id, ...json }: { id: number; room_id?: number | null; link_confirmed: boolean }) =>
      adminRequest(`/sessions/${id}`, { method: "PATCH", json }),
  );
  const confirmMany = useAdminMutation(eventId, async (ids: number[]) => {
    for (const id of ids) {
      await adminRequest(`/sessions/${id}`, { method: "PATCH", json: { link_confirmed: true } });
    }
  });

  if (!sessions.data || !rooms.data) {
    const error = sessions.error ?? rooms.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }
  if (sessions.data.length === 0) return <EmptyState>There are no sessions yet.</EmptyState>;

  const flagged = sessions.data.filter(needsReview);
  const confident = sessions.data.filter(
    (s) => !s.link_confirmed && !needsReview(s),
  );
  const visible = onlyFlagged ? flagged : sessions.data;
  const busy = patch.isPending || confirmMany.isPending;

  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 font-semibold">Session → room links</h2>
        <span className="text-sm text-slate-600">{flagged.length} need review</span>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(e) => setOnlyFlagged(e.target.checked)}
          />
          Show only those
        </label>
        <button
          className="btn-secondary"
          disabled={confident.length === 0 || busy}
          onClick={() => confirmMany.mutate(confident.map((s) => s.id))}
        >
          Confirm {confident.length} high-confidence
        </button>
      </div>
      <ErrorNote error={patch.error ?? confirmMany.error} />

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-slate-500 uppercase">
            <tr>
              <th className="p-2">Session</th>
              <th className="p-2">Room in source</th>
              <th className="p-2">Linked room</th>
              <th className="p-2">Status</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {visible.map((s) => (
              <tr
                key={s.id}
                className={`border-t border-slate-100 ${needsReview(s) ? "bg-amber-50" : ""}`}
              >
                <td className="p-2">
                  <p className="font-medium">{s.title}</p>
                  <p className="text-slate-500">{s.starts_at_local.replace("T", " ")}</p>
                </td>
                <td className="p-2">{s.room_label_raw || "—"}</td>
                <td className="p-2">
                  <select
                    aria-label={`Room for ${s.title}`}
                    className="input min-w-40"
                    disabled={busy}
                    value={s.room_id ?? ""}
                    onChange={(e) =>
                      patch.mutate({
                        id: s.id,
                        room_id: e.target.value ? Number(e.target.value) : null,
                        link_confirmed: true,
                      })
                    }
                  >
                    <option value="">No room</option>
                    {rooms.data.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} – {r.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-2 whitespace-nowrap">
                  {s.link_confirmed ? (
                    <Badge tone="green">Confirmed</Badge>
                  ) : s.room_id === null ? (
                    <Badge tone="red">Unlinked</Badge>
                  ) : (
                    <Badge tone={needsReview(s) ? "amber" : "slate"}>
                      {s.link_confidence === null
                        ? "Unconfirmed"
                        : `${Math.round(s.link_confidence * 100)}% match`}
                    </Badge>
                  )}
                </td>
                <td className="p-2">
                  {!s.link_confirmed && (
                    <button
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => patch.mutate({ id: s.id, link_confirmed: true })}
                    >
                      {s.room_id === null ? "Confirm no room" : "Confirm"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

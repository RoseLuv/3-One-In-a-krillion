import { useState } from "react";
import { adminRequest, useAdminRooms, useAdminSessions } from "../../api/admin";
import type { AdminRoom, AdminSession } from "../../api/types";
import { Badge, EmptyState, ErrorNote, Loading } from "../../components/ui";
import { useAdminMutation } from "./useAdminMutation";

// Links below this confidence are flagged for a manual choice.
export const CONFIDENCE_THRESHOLD = 0.8;

export const needsReview = (s: AdminSession) =>
  !s.link_confirmed &&
  (s.room_id === null || (s.link_confidence ?? 0) < CONFIDENCE_THRESHOLD);

const FILTERS = [
  ["all", "All", () => true],
  ["review", "Needs review", needsReview],
  ["unlinked", "Unlinked", (s: AdminSession) => s.room_id === null],
] as const;

type Filter = (typeof FILTERS)[number][0];

function Confidence({ session }: { session: AdminSession }) {
  if (session.link_confidence === null) {
    return <span className="text-xs text-muted">No score</span>;
  }
  const percent = Math.round(session.link_confidence * 100);
  const low = session.link_confidence < CONFIDENCE_THRESHOLD;
  return (
    <div className="flex items-center gap-2">
      <div aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-line-soft">
        <div
          className={`h-full ${low ? "bg-magenta" : "bg-violet"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className={`text-xs font-semibold ${low ? "text-magenta-700" : ""}`}>
        {percent}%
      </span>
    </div>
  );
}

function LinkedRoom({
  session,
  rooms,
  disabled,
  onChange,
}: {
  session: AdminSession;
  rooms: AdminRoom[];
  disabled: boolean;
  onChange: (roomId: number | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const room = rooms.find((r) => r.id === session.room_id);

  // A trusted link shows as a chip; a doubtful or missing one asks for a choice.
  if (room && !needsReview(session) && !editing) {
    return (
      <div className="flex items-center gap-2">
        <span className="chip chip-room">
          {room.code} · {room.name}
        </span>
        <button
          className="min-h-11 text-xs font-semibold text-violet-700 hover:underline"
          aria-label={`Change room for ${session.title}`}
          onClick={() => setEditing(true)}
        >
          Change
        </button>
      </div>
    );
  }
  return (
    <select
      aria-label={`Room for ${session.title}`}
      className={`input min-w-44 ${needsReview(session) ? "border-magenta" : ""}`}
      autoFocus={editing}
      disabled={disabled}
      value={session.room_id ?? ""}
      onChange={(e) => {
        setEditing(false);
        onChange(e.target.value ? Number(e.target.value) : null);
      }}
    >
      <option value="">No room</option>
      {rooms.map((r) => (
        <option key={r.id} value={r.id}>
          {r.code} – {r.name}
        </option>
      ))}
    </select>
  );
}

export function ReviewSchedule({ eventId }: { eventId: number }) {
  const sessions = useAdminSessions(eventId);
  const rooms = useAdminRooms(eventId);
  const [filter, setFilter] = useState<Filter>("all");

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
  const visible = sessions.data.filter(FILTERS.find(([key]) => key === filter)![2]);
  const busy = patch.isPending || confirmMany.isPending;

  return (
    <section className="card space-y-3">
      <h2 className="section-title">Session → room links</h2>
      <div role="group" aria-label="Filter sessions" className="flex flex-wrap gap-2">
        {FILTERS.map(([key, label, matches]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            className={filter === key ? "btn-dark" : "btn-outline"}
            onClick={() => setFilter(key)}
          >
            {label} ({sessions.data.filter(matches).length})
          </button>
        ))}
      </div>
      <ErrorNote error={patch.error ?? confirmMany.error} />

      {visible.length === 0 ? (
        <EmptyState>No sessions in this view.</EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              <tr>
                <th className="p-2">Session</th>
                <th className="p-2">Time (event time)</th>
                <th className="p-2">Room in source</th>
                <th className="p-2">Linked room</th>
                <th className="p-2">Confidence</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <tr
                  key={s.id}
                  className={`border-t border-line-soft ${
                    needsReview(s) ? "bg-magenta-faint" : ""
                  }`}
                >
                  <td className="min-w-48 p-2 font-semibold">{s.title}</td>
                  <td className="p-2 whitespace-nowrap">{s.starts_at_local.replace("T", " ")}</td>
                  <td className="p-2 italic">
                    {s.room_label_raw ? `“${s.room_label_raw}”` : "—"}
                  </td>
                  <td className="p-2">
                    <LinkedRoom
                      session={s}
                      rooms={rooms.data}
                      disabled={busy}
                      onChange={(roomId) =>
                        patch.mutate({ id: s.id, room_id: roomId, link_confirmed: true })
                      }
                    />
                  </td>
                  <td className="p-2">
                    <Confidence session={s} />
                  </td>
                  <td className="p-2 whitespace-nowrap">
                    {s.link_confirmed ? (
                      <Badge tone="green">Confirmed</Badge>
                    ) : (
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
      )}

      <footer className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
        <p className="flex-1 text-sm text-muted">
          {flagged.length === 0
            ? "Nothing left to review."
            : `${flagged.length} left to review. Changes are saved as you make them.`}
        </p>
        <button
          className="btn-primary"
          disabled={confident.length === 0 || busy}
          onClick={() => confirmMany.mutate(confident.map((s) => s.id))}
        >
          Confirm {confident.length} high-confidence links
        </button>
      </footer>
    </section>
  );
}

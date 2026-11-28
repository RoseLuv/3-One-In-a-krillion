import { useState } from "react";
import {
  adminRequest,
  useAdminFloorPlans,
  useAdminRooms,
  useAdminSessions,
} from "../../api/admin";
import type { AdminEvent, AdminFloorPlan, AdminRoom, AdminSession } from "../../api/types";
import { CheckIcon } from "../../components/icons";
import { EmptyState, ErrorNote, Loading } from "../../components/ui";
import { dayKey, dayParts, formatTime, zoneAbbreviation } from "../../lib/time";
import { useAdminMutation } from "./useAdminMutation";

// Links below this confidence are flagged for a manual choice.
export const CONFIDENCE_THRESHOLD = 0.8;

export const needsReview = (s: AdminSession) =>
  !s.link_confirmed &&
  (s.room_id === null || (s.link_confidence ?? 0) < CONFIDENCE_THRESHOLD);

const FILTERS = [
  ["all", "All sessions", () => true],
  ["review", "Needs review", needsReview],
  ["unlinked", "Unlinked", (s: AdminSession) => s.room_id === null],
] as const;

type Filter = (typeof FILTERS)[number][0];

/** What the last successful model builds produced. Hidden until there is one. */
function BuildStrip({ plans, onBack }: { plans: AdminFloorPlan[]; onBack: () => void }) {
  const built = plans.filter((p) => p.status === "ready");
  if (built.length === 0) return null;

  const rooms = built.reduce((total, p) => total + (p.geometry?.rooms.length ?? 0), 0);
  const warnings = built.flatMap((p) => p.geometry?.warnings ?? []);
  const job = built.find((p) => p.latest_job)?.latest_job;
  const detail = [
    job?.task,
    job && `prompt ${job.prompt_version}`,
    warnings.length > 0 &&
      `${warnings.length} ${warnings.length === 1 ? "warning" : "warnings"}: ${warnings.join("; ")}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="card flex flex-wrap items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-violet-tint text-violet">
        <CheckIcon />
      </span>
      <div className="min-w-48 flex-1">
        <p className="text-sm font-bold">
          Venue model built · {built.length} {built.length === 1 ? "floor" : "floors"} · {rooms}{" "}
          {rooms === 1 ? "room" : "rooms"}
        </p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
      <button className="btn-secondary" onClick={onBack}>
        Back to tagging
      </button>
    </div>
  );
}

function Confidence({ session }: { session: AdminSession }) {
  const score = session.link_confidence;
  const low = score === null || score < CONFIDENCE_THRESHOLD;
  return (
    <div className="flex items-center gap-2">
      <div aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-line-soft">
        <div
          className={`h-full ${low ? "bg-magenta" : "bg-violet"}`}
          style={{ width: `${(score ?? 0) * 100}%` }}
        />
      </div>
      <span className={`text-xs font-bold ${low ? "text-magenta-700" : ""}`}>
        {score === null ? "—" : score.toFixed(2)}
      </span>
    </div>
  );
}

const NO_ROOM = "none";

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
  const doubtful = needsReview(session);

  // A trusted link shows as a chip; a doubtful or missing one asks for a choice.
  if (!doubtful && !editing) {
    return (
      <button
        className="min-h-11 text-left"
        aria-label={`Change room for ${session.title}`}
        title="Change room"
        onClick={() => setEditing(true)}
      >
        {room ? (
          <span className="chip chip-room">
            {room.code} · {room.name}
          </span>
        ) : (
          <span className="chip border border-line text-muted">No room</span>
        )}
      </button>
    );
  }

  // "" asks for a choice; "none" records that the session really has no room.
  const value = session.room_id ?? (doubtful ? "" : NO_ROOM);
  return (
    <select
      aria-label={`Room for ${session.title}`}
      className={`input min-w-52 font-semibold ${doubtful ? "border-magenta" : ""}`}
      autoFocus={editing}
      disabled={disabled}
      value={value}
      onBlur={() => setEditing(false)}
      onChange={(e) => {
        setEditing(false);
        onChange(e.target.value === NO_ROOM ? null : Number(e.target.value));
      }}
    >
      {value === "" && (
        <option value="" disabled>
          Choose a room…
        </option>
      )}
      {rooms.map((r) => (
        <option key={r.id} value={r.id}>
          {r.code} · {r.name}
          {doubtful && r.id === session.room_id ? " (suggested)" : ""}
        </option>
      ))}
      <option value={NO_ROOM}>No room</option>
    </select>
  );
}

export function ReviewSchedule({
  event,
  onBackToTagging,
  onContinue,
}: {
  event: AdminEvent;
  onBackToTagging: () => void;
  onContinue: () => void;
}) {
  const sessions = useAdminSessions(event.id);
  const rooms = useAdminRooms(event.id);
  const plans = useAdminFloorPlans(event.id);
  const [filter, setFilter] = useState<Filter>("all");

  const patch = useAdminMutation(
    event.id,
    ({ id, ...json }: { id: number; room_id?: number | null; link_confirmed: boolean }) =>
      adminRequest(`/sessions/${id}`, { method: "PATCH", json }),
  );
  const confirmMany = useAdminMutation(event.id, async (ids: number[]) => {
    for (const id of ids) {
      await adminRequest(`/sessions/${id}`, { method: "PATCH", json: { link_confirmed: true } });
    }
  });

  if (!sessions.data || !rooms.data) {
    const error = sessions.error ?? rooms.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }
  if (sessions.data.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState>There are no sessions yet.</EmptyState>
        <button className="btn-outline" onClick={onContinue}>
          Continue to publish
        </button>
      </div>
    );
  }

  // Every unconfirmed link that has a room gets confirmed by the main button.
  const linked = sessions.data.filter((s) => !s.link_confirmed && s.room_id !== null);
  const suggested = linked.filter(needsReview).length;
  const roomless = sessions.data.filter((s) => !s.link_confirmed && s.room_id === null).length;
  const visible = sessions.data.filter(FILTERS.find(([key]) => key === filter)![2]);
  const busy = patch.isPending || confirmMany.isPending;
  const zone = zoneAbbreviation(sessions.data[0].starts_at, event.timezone);
  const remaining = [
    roomless > 0 && `${roomless} ${roomless === 1 ? "session still needs" : "sessions still need"} a room.`,
    suggested > 0 && `${suggested} suggested ${suggested === 1 ? "link" : "links"} to check.`,
  ]
    .filter(Boolean)
    .join(" ");

  const confirmAndContinue = () => {
    if (
      suggested > 0 &&
      !window.confirm(
        `This also confirms ${suggested} suggested ${
          suggested === 1 ? "link" : "links"
        } below ${CONFIDENCE_THRESHOLD} confidence. Continue?`,
      )
    ) {
      return;
    }
    confirmMany.mutate(
      linked.map((s) => s.id),
      { onSuccess: onContinue },
    );
  };

  return (
    <div className="space-y-3">
      {plans.data && <BuildStrip plans={plans.data} onBack={onBackToTagging} />}

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter sessions" className="flex flex-wrap gap-2">
          {FILTERS.map(([key, label, matches]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              className={`min-h-11 rounded-full border px-4 text-xs font-semibold ${
                filter === key
                  ? "border-plum-900 bg-plum-900 text-white"
                  : "border-line bg-white"
              }`}
              onClick={() => setFilter(key)}
            >
              {label} · {sessions.data.filter(matches).length}
            </button>
          ))}
        </div>
        <p className="ml-auto text-xs text-muted">
          Below {CONFIDENCE_THRESHOLD} confidence: choose the room
        </p>
      </div>
      <ErrorNote error={patch.error ?? confirmMany.error} />

      {visible.length === 0 ? (
        <EmptyState>No sessions in this view.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-white">
          <table className="w-full text-left text-[13px]">
            <thead className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              <tr>
                <th className="p-3">Session</th>
                <th className="p-3">Time ({zone})</th>
                <th className="p-3">Room in PDF</th>
                <th className="p-3">Linked room</th>
                <th className="p-3">Confidence</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => {
                const day = dayKey(s.starts_at, event.timezone);
                return (
                  <tr
                    key={s.id}
                    className={`border-t border-line-soft ${
                      needsReview(s) ? "bg-magenta-faint" : ""
                    }`}
                  >
                    <td className="min-w-48 px-3 py-1.5 font-semibold">{s.title}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap" title={day}>
                      {dayParts(day).weekday} {formatTime(s.starts_at, event.timezone)}–
                      {s.ends_at ? formatTime(s.ends_at, event.timezone) : "TBA"}
                    </td>
                    <td className="px-3 py-1.5 italic">
                      {s.room_label_raw ? `“${s.room_label_raw}”` : "—"}
                    </td>
                    <td className="px-3 py-1.5">
                      <LinkedRoom
                        session={s}
                        rooms={rooms.data}
                        disabled={busy}
                        onChange={(roomId) =>
                          patch.mutate({ id: s.id, room_id: roomId, link_confirmed: true })
                        }
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <Confidence session={s} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted">
          {remaining || "Nothing left to review."} Changes you make are saved straight away.
        </p>
        <button className="btn-primary" disabled={busy} onClick={confirmAndContinue}>
          Confirm links and continue
        </button>
      </footer>
    </div>
  );
}

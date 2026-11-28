import { useState } from "react";
import { adminRequest, useAdminRooms, useAdminSessions } from "../../api/admin";
import type { AdminRoom, AdminSession } from "../../api/types";
import { EmptyState, ErrorNote, Field, Loading } from "../../components/ui";
import { splitSpeakers } from "./ExtractionReview";
import { useAdminMutation } from "./useAdminMutation";

const blank = {
  title: "",
  starts_at_local: "",
  ends_at_local: "",
  room_id: "",
  room_label_raw: "",
  track: "",
  speakers: "",
  description: "",
};

type Values = typeof blank;

const valuesOf = (s: AdminSession): Values => ({
  title: s.title,
  starts_at_local: s.starts_at_local,
  ends_at_local: s.ends_at_local ?? "",
  room_id: s.room_id === null ? "" : String(s.room_id),
  room_label_raw: s.room_label_raw,
  track: s.track,
  speakers: s.speakers.join(", "),
  description: s.description,
});

const payloadOf = (v: Values) => ({
  ...v,
  ends_at_local: v.ends_at_local || null,
  room_id: v.room_id ? Number(v.room_id) : null,
  speakers: splitSpeakers(v.speakers),
});

/** Only changed fields are sent, so editing a title does not confirm a room link. */
function changedFields(before: Values, after: Values) {
  const old: Record<string, unknown> = payloadOf(before);
  return Object.fromEntries(
    Object.entries(payloadOf(after)).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(old[key]),
    ),
  );
}

function SessionForm({
  eventId,
  session,
  rooms,
  onDone,
}: {
  eventId: number;
  session: AdminSession | null;
  rooms: AdminRoom[];
  onDone: () => void;
}) {
  const initial = session ? valuesOf(session) : blank;
  const [values, setValues] = useState<Values>(initial);
  const set = (key: keyof Values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const save = useAdminMutation(
    eventId,
    () =>
      session
        ? adminRequest(`/sessions/${session.id}`, {
            method: "PATCH",
            json: changedFields(initial, values),
          })
        : adminRequest(`/events/${eventId}/sessions`, {
            method: "POST",
            json: payloadOf(values),
          }),
    onDone,
  );

  return (
    <form
      className="grid gap-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 sm:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Field label="Title" className="sm:col-span-2">
        <input className="input" required value={values.title} onChange={set("title")} />
      </Field>
      <Field label="Starts (venue time)">
        <input
          className="input"
          type="datetime-local"
          required
          value={values.starts_at_local}
          onChange={set("starts_at_local")}
        />
      </Field>
      <Field label="Ends (optional)">
        <input
          className="input"
          type="datetime-local"
          value={values.ends_at_local}
          onChange={set("ends_at_local")}
        />
      </Field>
      <Field label="Room">
        <select className="input" value={values.room_id} onChange={set("room_id")}>
          <option value="">Not assigned</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} – {r.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Room as written">
        <input className="input" value={values.room_label_raw} onChange={set("room_label_raw")} />
      </Field>
      <Field label="Track">
        <input className="input" maxLength={100} value={values.track} onChange={set("track")} />
      </Field>
      <Field label="Speakers (comma separated)">
        <input className="input" value={values.speakers} onChange={set("speakers")} />
      </Field>
      <Field label="Description" className="sm:col-span-4">
        <textarea
          className="input"
          rows={2}
          value={values.description}
          onChange={set("description")}
        />
      </Field>
      <div className="flex gap-2 sm:col-span-4">
        <button className="btn-primary" disabled={save.isPending}>
          {session ? "Save session" : "Add session"}
        </button>
        <button type="button" className="btn-secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
      <div className="sm:col-span-4">
        <ErrorNote error={save.error} />
      </div>
    </form>
  );
}

export function SessionsEditor({ eventId }: { eventId: number }) {
  const sessions = useAdminSessions(eventId);
  const rooms = useAdminRooms(eventId);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const remove = useAdminMutation(eventId, (id: number) =>
    adminRequest(`/sessions/${id}`, { method: "DELETE" }),
  );

  if (!sessions.data || !rooms.data) {
    return sessions.error ? <ErrorNote error={sessions.error} /> : <Loading />;
  }

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Sessions ({sessions.data.length})</h2>
        <button className="btn-secondary" onClick={() => setEditing("new")}>
          + Add session
        </button>
      </div>
      {editing === "new" && (
        <SessionForm
          eventId={eventId}
          session={null}
          rooms={rooms.data}
          onDone={() => setEditing(null)}
        />
      )}
      <ErrorNote error={remove.error} />
      {sessions.data.length === 0 && <EmptyState>No sessions yet.</EmptyState>}
      <ul className="divide-y divide-slate-100">
        {sessions.data.map((session) =>
          editing === session.id ? (
            <li key={session.id} className="py-2">
              <SessionForm
                eventId={eventId}
                session={session}
                rooms={rooms.data}
                onDone={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={session.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{session.title}</p>
                <p className="text-slate-500">
                  {session.starts_at_local.replace("T", " ")} –{" "}
                  {session.ends_at_local?.replace("T", " ") ?? "end TBA"} ·{" "}
                  {session.room_code ?? "no room"}
                </p>
              </div>
              <button className="btn-secondary" onClick={() => setEditing(session.id)}>
                Edit
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  if (window.confirm(`Delete “${session.title}”?`)) remove.mutate(session.id);
                }}
              >
                Delete
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

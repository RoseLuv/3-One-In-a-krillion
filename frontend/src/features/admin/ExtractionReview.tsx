import { useState } from "react";
import { adminRequest } from "../../api/admin";
import type { AdminEvent, AIJob, ExtractOutput } from "../../api/types";
import { ErrorNote, Field, Warnings } from "../../components/ui";
import { eventFields, EventInputs, eventPayload, type EventFields } from "./EventForm";
import { useAdminMutation } from "./useAdminMutation";

interface DraftSession {
  key: number;
  title: string;
  description: string;
  speakers: string;
  track: string;
  room_label: string;
  starts_at_local: string;
  ends_at_local: string;
}

interface ApplyResult {
  created: number;
  updated: number;
  deleted: number;
  linked: number;
}

export const splitSpeakers = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function initialEvent(event: AdminEvent, output: ExtractOutput): EventFields {
  const current = eventFields(event);
  // Values the PDF did not state keep what the event already has.
  const found = Object.fromEntries(
    Object.entries(output.event).filter(([, value]) => value !== null && value !== ""),
  );
  return { ...current, ...found };
}

const initialSessions = (output: ExtractOutput): DraftSession[] =>
  output.sessions.map((s, key) => ({
    key,
    title: s.title,
    description: s.description ?? "",
    speakers: s.speakers.join(", "),
    track: s.track ?? "",
    room_label: s.room_label ?? "",
    starts_at_local: s.starts_at_local,
    ends_at_local: s.ends_at_local ?? "",
  }));

/** The editable draft. Nothing reaches the event until the manager saves. */
export function ExtractionReview({
  event,
  job,
  onClose,
}: {
  event: AdminEvent;
  job: AIJob;
  onClose: () => void;
}) {
  const output = job.output as ExtractOutput;
  const [fields, setFields] = useState(() => initialEvent(event, output));
  const [sessions, setSessions] = useState(() => initialSessions(output));
  const [replace, setReplace] = useState(false);

  const apply = useAdminMutation(event.id, () =>
    adminRequest<ApplyResult>(`/events/${event.id}/apply-extraction`, {
      method: "POST",
      json: {
        job_id: job.id,
        event: eventPayload(fields),
        mode: replace ? "replace" : "merge",
        sessions: sessions.map(({ key: _key, speakers, ends_at_local, ...rest }) => ({
          ...rest,
          speakers: splitSpeakers(speakers),
          ends_at_local: ends_at_local || null,
        })),
      },
    }),
  );

  const edit = (key: number, patch: Partial<DraftSession>) =>
    setSessions((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  if (apply.data) {
    return (
      <div className="card space-y-2 border-emerald-300">
        <p className="text-sm">
          Saved: {apply.data.created} added, {apply.data.updated} updated, {apply.data.deleted}{" "}
          deleted. {apply.data.linked} matched to rooms by name.
        </p>
        <button className="btn-secondary" onClick={onClose}>
          Close draft
        </button>
      </div>
    );
  }

  return (
    <form
      className="card space-y-4 border-indigo-300"
      onSubmit={(e) => {
        e.preventDefault();
        apply.mutate();
      }}
    >
      <div>
        <h2 className="font-semibold">Review the extracted draft</h2>
        <p className="text-sm text-slate-500">
          Check it against your PDF. Nothing is saved until you press Save.
        </p>
      </div>
      <Warnings items={output.warnings} />
      <EventInputs value={fields} onChange={setFields} />

      {output.rooms_mentioned.length > 0 && (
        <div className="rounded-lg bg-slate-100 p-3 text-sm">
          <p className="font-medium">Rooms mentioned in the PDF</p>
          <p className="text-slate-500">
            Create them in the Floor plans or Tag rooms step, where you choose each room ID.
          </p>
          <ul className="mt-1 list-disc pl-5">
            {output.rooms_mentioned.map((room, i) => (
              <li key={i}>
                {room.label}
                {room.location_text && ` – ${room.location_text}`}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="font-medium">Sessions ({sessions.length})</h3>
        {sessions.map((session) => (
          <fieldset
            key={session.key}
            className={`grid gap-2 rounded-lg border p-3 sm:grid-cols-4 ${
              session.ends_at_local ? "border-slate-200" : "border-amber-400 bg-amber-50"
            }`}
          >
            <Field label="Title" className="sm:col-span-2">
              <input
                className="input"
                required
                value={session.title}
                onChange={(e) => edit(session.key, { title: e.target.value })}
              />
            </Field>
            <Field label="Starts">
              <input
                className="input"
                type="datetime-local"
                required
                value={session.starts_at_local}
                onChange={(e) => edit(session.key, { starts_at_local: e.target.value })}
              />
            </Field>
            <Field label="Ends" hint={session.ends_at_local ? undefined : "No end time found"}>
              <input
                className="input"
                type="datetime-local"
                value={session.ends_at_local}
                onChange={(e) => edit(session.key, { ends_at_local: e.target.value })}
              />
            </Field>
            <Field label="Room as written">
              <input
                className="input"
                value={session.room_label}
                onChange={(e) => edit(session.key, { room_label: e.target.value })}
              />
            </Field>
            <Field label="Track">
              <input
                className="input"
                value={session.track}
                onChange={(e) => edit(session.key, { track: e.target.value })}
              />
            </Field>
            <Field label="Speakers (comma separated)" className="sm:col-span-2">
              <input
                className="input"
                value={session.speakers}
                onChange={(e) => edit(session.key, { speakers: e.target.value })}
              />
            </Field>
            <Field label="Description" className="sm:col-span-3">
              <textarea
                className="input"
                rows={2}
                value={session.description}
                onChange={(e) => edit(session.key, { description: e.target.value })}
              />
            </Field>
            <button
              type="button"
              className="btn-danger self-end"
              onClick={() => setSessions((all) => all.filter((s) => s.key !== session.key))}
            >
              Remove
            </button>
          </fieldset>
        ))}
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={replace}
          onChange={(e) => setReplace(e.target.checked)}
        />
        <span>
          Delete existing sessions that are not in this list (this also removes participants'
          favorites for them). Sessions with the same title and start time are updated in place.
        </span>
      </label>
      <ErrorNote error={apply.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={apply.isPending}>
          Save to event
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Close without saving
        </button>
      </div>
    </form>
  );
}

import { useState } from "react";
import { adminRequest, useAdminSessions, useAdminSpeakers } from "../../api/admin";
import type { Speaker } from "../../api/types";
import { EmptyState, ErrorNote, Field, Loading } from "../../components/ui";
import { speakerKey } from "../../lib/speakers";
import { useAdminMutation } from "./useAdminMutation";

interface Row {
  name: string;
  profile: Speaker | undefined;
  /** False for a profile whose name no longer appears on any session. */
  listed: boolean;
}

function ProfileForm({ eventId, row, onDone }: { eventId: number; row: Row; onDone: () => void }) {
  const [values, setValues] = useState({
    headline: row.profile?.headline ?? "",
    bio: row.profile?.bio ?? "",
    photo_url: row.profile?.photo_url ?? "",
    link_url: row.profile?.link_url ?? "",
  });
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const save = useAdminMutation(
    eventId,
    () =>
      adminRequest(`/events/${eventId}/speakers`, {
        method: "PUT",
        json: { name: row.name, ...values },
      }),
    onDone,
  );

  return (
    <form
      className="grid gap-2 rounded-lg border border-violet-line bg-violet-tint/50 p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <p className="font-semibold sm:col-span-2">{row.name}</p>
      <Field label="Role and company" className="sm:col-span-2">
        <input
          className="input"
          maxLength={200}
          value={values.headline}
          onChange={set("headline")}
        />
      </Field>
      <Field label="About" className="sm:col-span-2">
        <textarea
          className="input"
          rows={3}
          maxLength={5000}
          value={values.bio}
          onChange={set("bio")}
        />
      </Field>
      <Field label="Photo link (https, optional)">
        <input className="input" type="url" value={values.photo_url} onChange={set("photo_url")} />
      </Field>
      <Field label="Profile link (optional)">
        <input className="input" type="url" value={values.link_url} onChange={set("link_url")} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={save.isPending}>
          Save profile
        </button>
        <button type="button" className="btn-secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
      <div className="sm:col-span-2">
        <ErrorNote error={save.error} />
      </div>
    </form>
  );
}

/** Profiles for the names listed on sessions. Every profile is optional. */
export function SpeakersEditor({ eventId }: { eventId: number }) {
  const sessions = useAdminSessions(eventId);
  const speakers = useAdminSpeakers(eventId);
  const [editing, setEditing] = useState<string | null>(null);
  const remove = useAdminMutation(eventId, (id: number) =>
    adminRequest(`/speakers/${id}`, { method: "DELETE" }),
  );

  if (!sessions.data || !speakers.data) {
    const error = sessions.error ?? speakers.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }

  const profiles = new Map(speakers.data.map((s) => [speakerKey(s.name), s]));
  const names = new Map<string, string>();
  for (const name of sessions.data.flatMap((s) => s.speakers)) {
    names.set(speakerKey(name), name);
  }
  const rows: Row[] = [...new Set([...names.keys(), ...profiles.keys()])]
    .map((key) => ({
      name: names.get(key) ?? profiles.get(key)!.name,
      profile: profiles.get(key),
      listed: names.has(key),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section className="card space-y-2">
      <h2 className="font-semibold">Speaker profiles</h2>
      <p className="text-[13px] text-muted">
        Names come from the sessions above. Saved profiles reach a published event at once.
      </p>
      <ErrorNote error={remove.error} />
      {rows.length === 0 && <EmptyState>Add speakers to a session first.</EmptyState>}
      <ul className="divide-y divide-line-soft">
        {rows.map((row) => (
          <li key={speakerKey(row.name)} className="py-2">
            {editing === row.name ? (
              <ProfileForm eventId={eventId} row={row} onDone={() => setEditing(null)} />
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{row.name}</p>
                  <p className="text-muted">
                    {!row.listed
                      ? "Not on any session"
                      : row.profile
                        ? row.profile.headline || "Profile added"
                        : "No profile"}
                  </p>
                </div>
                <button className="btn-secondary" onClick={() => setEditing(row.name)}>
                  {row.profile ? "Edit profile" : "Add profile"}
                </button>
                {row.profile && (
                  <button
                    className="btn-danger"
                    onClick={() => {
                      if (window.confirm(`Remove the profile of ${row.name}?`)) {
                        remove.mutate(row.profile!.id);
                      }
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

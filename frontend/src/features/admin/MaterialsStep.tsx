import { useState } from "react";
import { adminRequest, useAdminMaterials, useAdminSessions } from "../../api/admin";
import { MATERIAL_KINDS, type MaterialKind } from "../../api/types";
import { EmptyState, ErrorNote, Field, Loading } from "../../components/ui";
import { useAdminMutation } from "./useAdminMutation";

const KIND_LABELS: Record<MaterialKind, string> = {
  presentation: "Presentation",
  photos: "Photos",
  recording: "Recording",
  document: "Document",
  link: "Other link",
};

const blank = { kind: "presentation" as MaterialKind, title: "", url: "", session_id: "" };

export function MaterialsStep({ eventId }: { eventId: number }) {
  const materials = useAdminMaterials(eventId);
  const sessions = useAdminSessions(eventId);
  const [values, setValues] = useState(blank);

  const add = useAdminMutation(
    eventId,
    () =>
      adminRequest(`/events/${eventId}/materials`, {
        method: "POST",
        json: { ...values, session_id: values.session_id ? Number(values.session_id) : null },
      }),
    // Keep the type and session: several files often belong together.
    () => setValues((v) => ({ ...v, title: "", url: "" })),
  );
  const remove = useAdminMutation(eventId, (id: number) =>
    adminRequest(`/materials/${id}`, { method: "DELETE" }),
  );

  if (!materials.data || !sessions.data) {
    const error = materials.error ?? sessions.error;
    return error ? <ErrorNote error={error} /> : <Loading />;
  }

  const sessionLabel = (id: number | null) => {
    const session = sessions.data.find((s) => s.id === id);
    return session
      ? `${session.starts_at_local.replace("T", " ")} · ${session.title}`
      : "Whole event";
  };

  return (
    <div className="max-w-3xl space-y-3">
      <form
        className="card grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <Field label="Type">
          <select
            className="input"
            value={values.kind}
            onChange={(e) => setValues({ ...values, kind: e.target.value as MaterialKind })}
          >
            {MATERIAL_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Belongs to">
          <select
            className="input"
            value={values.session_id}
            onChange={(e) => setValues({ ...values, session_id: e.target.value })}
          >
            <option value="">Whole event</option>
            {sessions.data.map((s) => (
              <option key={s.id} value={s.id}>
                {sessionLabel(s.id)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Title" className="sm:col-span-2">
          <input
            className="input"
            required
            maxLength={200}
            value={values.title}
            onChange={(e) => setValues({ ...values, title: e.target.value })}
          />
        </Field>
        <Field
          label="Link"
          hint="The file stays where it is. Check that people without an account can open it."
          className="sm:col-span-2"
        >
          <input
            className="input"
            type="url"
            required
            maxLength={2000}
            placeholder="https://"
            value={values.url}
            onChange={(e) => setValues({ ...values, url: e.target.value })}
          />
        </Field>
        <div className="space-y-2 sm:col-span-2">
          <button className="btn-primary" disabled={add.isPending}>
            Add link
          </button>
          <ErrorNote error={add.error} />
        </div>
      </form>

      <section className="card space-y-2">
        <h2 className="font-semibold">Shared ({materials.data.length})</h2>
        <ErrorNote error={remove.error} />
        {materials.data.length === 0 && <EmptyState>Nothing is shared yet.</EmptyState>}
        <ul className="divide-y divide-line-soft">
          {materials.data.map((material) => (
            <li key={material.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  <a
                    href={material.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-violet-700 hover:underline"
                  >
                    {material.title}
                  </a>
                </p>
                <p className="text-muted">
                  {KIND_LABELS[material.kind]} · {sessionLabel(material.session_id)}
                </p>
              </div>
              <button
                className="btn-danger"
                onClick={() => {
                  if (window.confirm(`Remove “${material.title}”?`)) remove.mutate(material.id);
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

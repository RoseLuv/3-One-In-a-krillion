import { useState } from "react";
import { adminRequest } from "../../api/admin";
import type { AdminEvent } from "../../api/types";
import { ErrorNote, Field } from "../../components/ui";
import { TimezoneSelect } from "./TimezoneSelect";
import { useAdminMutation } from "./useAdminMutation";

export interface EventFields {
  name: string;
  timezone: string;
  description: string;
  starts_on: string;
  ends_on: string;
  venue_name: string;
  venue_address: string;
}

export const eventFields = (event: AdminEvent): EventFields => ({
  name: event.name,
  timezone: event.timezone,
  description: event.description,
  starts_on: event.starts_on ?? "",
  ends_on: event.ends_on ?? "",
  venue_name: event.venue_name,
  venue_address: event.venue_address,
});

export const eventPayload = (fields: EventFields) => ({
  ...fields,
  starts_on: fields.starts_on || null,
  ends_on: fields.ends_on || null,
});

export function EventInputs({
  value,
  onChange,
}: {
  value: EventFields;
  onChange: (value: EventFields) => void;
}) {
  const set = (key: keyof EventFields) => (text: string) => onChange({ ...value, [key]: text });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Name">
        <input
          className="input"
          required
          maxLength={200}
          value={value.name}
          onChange={(e) => set("name")(e.target.value)}
        />
      </Field>
      <Field label="Time zone of the venue">
        <TimezoneSelect value={value.timezone} onChange={set("timezone")} />
      </Field>
      <Field label="First day">
        <input
          className="input"
          type="date"
          value={value.starts_on}
          onChange={(e) => set("starts_on")(e.target.value)}
        />
      </Field>
      <Field label="Last day">
        <input
          className="input"
          type="date"
          value={value.ends_on}
          onChange={(e) => set("ends_on")(e.target.value)}
        />
      </Field>
      <Field label="Venue name">
        <input
          className="input"
          maxLength={200}
          value={value.venue_name}
          onChange={(e) => set("venue_name")(e.target.value)}
        />
      </Field>
      <Field label="Venue address">
        <input
          className="input"
          maxLength={500}
          value={value.venue_address}
          onChange={(e) => set("venue_address")(e.target.value)}
        />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <textarea
          className="input"
          rows={3}
          value={value.description}
          onChange={(e) => set("description")(e.target.value)}
        />
      </Field>
    </div>
  );
}

export function EventForm({ event }: { event: AdminEvent }) {
  const [fields, setFields] = useState(() => eventFields(event));
  const changed = JSON.stringify(fields) !== JSON.stringify(eventFields(event));
  const save = useAdminMutation(event.id, () =>
    adminRequest<AdminEvent>(`/events/${event.id}`, {
      method: "PATCH",
      json: eventPayload(fields),
    }),
  );

  return (
    <form
      className="card space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h2 className="font-semibold">Event details</h2>
      <EventInputs value={fields} onChange={setFields} />
      {fields.timezone !== event.timezone && (
        <p className="text-sm text-amber-800">
          Session clock times stay the same (10:00 stays 10:00) and are re-read in the new zone.
        </p>
      )}
      <ErrorNote error={save.error} />
      <button className="btn-primary" disabled={save.isPending || !changed}>
        {changed ? "Save details" : "All changes saved"}
      </button>
    </form>
  );
}

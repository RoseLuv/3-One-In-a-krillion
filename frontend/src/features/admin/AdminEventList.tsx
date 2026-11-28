import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { adminKeys, adminRequest, useAdminEvents } from "../../api/admin";
import type { AdminEvent } from "../../api/types";
import { Badge, EmptyState, ErrorNote, Field, Loading } from "../../components/ui";
import { formatDateRange } from "../../lib/time";
import { TimezoneSelect } from "./TimezoneSelect";

export function AdminEventList() {
  const events = useAdminEvents();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  );

  const create = useMutation({
    mutationFn: () =>
      adminRequest<AdminEvent>("/events", { method: "POST", json: { name, timezone } }),
    onSuccess: async (event) => {
      await queryClient.invalidateQueries({ queryKey: adminKeys.events });
      void navigate(`/admin/events/${event.id}`);
    },
  });

  return (
    <main className="mx-auto grid max-w-6xl items-start gap-6 px-8 py-7 max-sm:px-4 md:grid-cols-[1fr_20rem]">
      <section className="space-y-3">
        <h1 className="screen-title">Your events</h1>
        {events.isPending && <Loading />}
        <ErrorNote error={events.error} />
        {events.data?.length === 0 && <EmptyState>Create your first event.</EmptyState>}
        {events.data?.map((event) => (
          <Link
            key={event.id}
            to={`/admin/events/${event.id}`}
            className="card flex items-center gap-3 hover:border-violet-line"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{event.name}</p>
              <p className="text-sm text-muted">
                {formatDateRange(event.starts_on, event.ends_on) || event.timezone}
              </p>
            </div>
            <Badge tone={event.is_published ? "green" : "slate"}>
              {event.is_published ? "Published" : "Draft"}
            </Badge>
          </Link>
        ))}
      </section>

      <form
        className="card space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <h2 className="section-title">New event</h2>
        <Field label="Name">
          <input
            className="input"
            required
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Time zone of the venue">
          <TimezoneSelect value={timezone} onChange={setTimezone} />
        </Field>
        <ErrorNote error={create.error} />
        <button className="btn-primary w-full" disabled={create.isPending}>
          Create event
        </button>
      </form>
    </main>
  );
}

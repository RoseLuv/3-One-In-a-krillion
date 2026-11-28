import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { adminKeys, adminRequest, useAdminEvents } from "../../api/admin";
import type { AdminEvent } from "../../api/types";
import { ChevronRightIcon, PlusIcon } from "../../components/icons";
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
    <main className="mx-auto grid max-w-6xl animate-rise items-start gap-6 px-8 py-8 max-sm:px-4 md:grid-cols-[1fr_22rem]">
      <section className="space-y-3">
        <header className="space-y-1 pb-2">
          <h1 className="screen-title">Your events</h1>
          <p className="text-sm text-muted">Open an event to edit it, or create a new one.</p>
        </header>
        {events.isPending && <Loading />}
        <ErrorNote error={events.error} />
        {events.data?.length === 0 && <EmptyState>Create your first event.</EmptyState>}
        {events.data?.map((event) => (
          <Link
            key={event.id}
            to={`/admin/events/${event.id}`}
            className="card card-link flex items-center gap-4"
          >
            <span
              aria-hidden
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-plum-900 font-display text-xl font-extrabold text-pink-on-dark uppercase"
            >
              {event.name.charAt(0)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold">{event.name}</p>
              <p className="text-sm text-muted">
                {formatDateRange(event.starts_on, event.ends_on) || event.timezone}
              </p>
            </div>
            <Badge tone={event.is_published ? "green" : "slate"}>
              {event.is_published ? "Published" : "Draft"}
            </Badge>
            <ChevronRightIcon className="size-5 shrink-0 text-muted" />
          </Link>
        ))}
      </section>

      <form
        className="card space-y-4 p-5 md:sticky md:top-6"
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
        <button className="btn-primary min-h-12 w-full" disabled={create.isPending}>
          <PlusIcon className="size-4" />
          Create event
        </button>
      </form>
    </main>
  );
}

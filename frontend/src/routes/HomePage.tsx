import { Link } from "react-router-dom";
import { useEvents } from "../api/public";
import { EmptyState, ErrorNote, Loading } from "../components/ui";
import { formatDateRange } from "../lib/time";

export function HomePage() {
  const { data, error, isPending } = useEvents();
  return (
    <>
      <header className="on-plum bg-plum-900 text-white">
        <div className="mx-auto flex max-w-3xl items-end gap-3 px-5 pt-8 pb-5">
          <h1 className="screen-title flex-1">Events</h1>
          <Link
            to="/admin"
            className="inline-flex min-h-11 items-center rounded-control border border-plum-line px-4 text-sm font-semibold hover:bg-plum-800"
          >
            Organiser login
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-3 px-5 py-4">
        {isPending && <Loading />}
        <ErrorNote error={error} />
        {data?.length === 0 && <EmptyState>No events are published yet.</EmptyState>}
        <ul className="space-y-2.5">
          {data?.map((event) => (
            <li key={event.slug}>
              <Link to={`/e/${event.slug}`} className="card block hover:border-magenta">
                <p className="eyebrow">
                  {[formatDateRange(event.starts_on, event.ends_on), event.venue_name]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <h2 className="section-title mt-1">{event.name}</h2>
                {event.description && (
                  <p className="mt-1 line-clamp-2 text-[13px] text-muted">{event.description}</p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}

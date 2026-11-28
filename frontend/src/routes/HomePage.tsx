import { Link } from "react-router-dom";
import { useEvents } from "../api/public";
import { EmptyState, ErrorNote, Loading } from "../components/ui";
import { formatDateRange } from "../lib/time";

export function HomePage() {
  const { data, error, isPending } = useEvents();
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Events</h1>
        <Link to="/admin" className="text-sm text-slate-500 hover:underline">
          Organiser login
        </Link>
      </header>
      {isPending && <Loading />}
      <ErrorNote error={error} />
      {data?.length === 0 && <EmptyState>No events are published yet.</EmptyState>}
      <ul className="space-y-3">
        {data?.map((event) => (
          <li key={event.slug}>
            <Link to={`/e/${event.slug}`} className="card block hover:border-indigo-300">
              <h2 className="text-lg font-semibold">{event.name}</h2>
              <p className="text-sm text-slate-600">
                {[formatDateRange(event.starts_on, event.ends_on), event.venue_name]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {event.description && (
                <p className="mt-1 line-clamp-2 text-sm text-slate-500">{event.description}</p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

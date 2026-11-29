import { Link, useMatch, useNavigate } from "react-router-dom";
import { useAdminEvents } from "../../api/admin";
import { MapIcon } from "../../components/icons";
import { Badge } from "../../components/ui";
import { mayDiscard } from "./unsaved";

/** The plum top bar: product name, event switcher, publish state and account. */
export function AdminHeader({ email, onLogout }: { email: string; onLogout: () => void }) {
  const events = useAdminEvents();
  const navigate = useNavigate();
  const match = useMatch("/admin/events/:id");
  const current = events.data?.find((e) => e.id === Number(match?.params.id));
  const barLink =
    "inline-flex min-h-11 items-center rounded-control px-2 text-sm text-on-dark-muted hover:text-white";

  return (
    <header className="on-plum bg-plum-900 text-white">
      <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2">
        <Link to="/admin" className="flex min-h-11 items-center gap-2 font-bold">
          <span className="flex size-9 items-center justify-center rounded-control bg-magenta">
            <MapIcon />
          </span>
          Venue Manager
        </Link>
        {current && (
          <>
            <select
              aria-label="Switch event"
              className="min-h-11 max-w-60 rounded-control border border-plum-line bg-plum-900 px-3 text-sm font-semibold"
              value={current.id}
              onChange={(e) => {
                if (mayDiscard()) void navigate(`/admin/events/${e.target.value}`);
              }}
            >
              {events.data?.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </select>
            <Badge tone={current.is_published ? "green" : "slate"}>
              {current.is_published ? "Published" : "Draft"}
            </Badge>
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          {current?.is_published && (
            // A new tab, to move to the TV while the organiser area stays open here.
            <a
              href={`/admin/events/${current.id}/screen`}
              target="_blank"
              rel="noreferrer"
              className={barLink}
            >
              TV screen
            </a>
          )}
          <Link to="/" className={barLink}>
            Public site
          </Link>
          <span
            role="img"
            aria-label={`Signed in as ${email}`}
            title={email}
            className="flex size-9 items-center justify-center rounded-full bg-violet text-xs font-bold uppercase"
          >
            {email.slice(0, 2)}
          </span>
          <button className={barLink} onClick={onLogout}>
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}

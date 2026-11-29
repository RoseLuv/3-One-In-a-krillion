import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAdminEvent } from "../../../api/admin";
import { useEvent } from "../../../api/public";
import { LanguageSwitcher } from "../../../components/LanguageSwitcher";
import { ErrorNote, Loading } from "../../../components/ui";
import { useI18n } from "../../../lib/i18n";
import { publicOrigin, usePageMeta } from "../../../lib/pageMeta";
import { TvBoard } from "./TvBoard";

/** A phone cannot open an address that points at the computer showing the code. */
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

function useFullscreen() {
  const [active, setActive] = useState(() => document.fullscreenElement !== null);
  useEffect(() => {
    const update = () => setActive(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  return {
    active,
    supported: document.fullscreenEnabled,
    // The browser may refuse; the screen still works in a normal window.
    enter: () => void document.documentElement.requestFullscreen().catch(() => {}),
  };
}

function Notice({ children }: { children: string }) {
  return <p className="m-auto max-w-md p-6 text-center">{children}</p>;
}

function PublishedBoard({ slug }: { slug: string }) {
  // The public feed refreshes itself, so schedule changes reach the screen.
  const event = useEvent(slug);
  const { t } = useI18n();
  if (!event.data) {
    return (
      <div className="m-auto p-6">
        {event.error ? <ErrorNote error={event.error} /> : <Loading label={t("common.loading")} />}
      </div>
    );
  }
  return <TvBoard event={event.data} />;
}

/** /admin/events/:id/screen — for a TV at the entrance. Organisers only. */
export function TvScreen() {
  const id = Number(useParams().id);
  const event = useAdminEvent(id);
  const fullscreen = useFullscreen();
  usePageMeta({
    title: event.data ? `TV screen · ${event.data.name}` : "TV screen",
    noIndex: true,
  });

  return (
    <main className="on-plum flex h-dvh flex-col overflow-hidden bg-plum-900 text-white portrait:overflow-y-auto">
      {/* The organiser's controls. Full screen hides them from visitors. */}
      {!fullscreen.active && (
        <div className="flex flex-wrap items-center gap-3 border-b border-plum-line px-4 py-2 text-sm">
          <Link
            to={`/admin/events/${id}?step=publish`}
            className="inline-flex min-h-11 items-center text-on-dark-muted hover:text-white"
          >
            Back to organiser
          </Link>
          {LOCAL_HOSTS.includes(new URL(publicOrigin()).hostname) && (
            <p role="alert" className="rounded-control bg-amber-50 px-3 py-1.5 text-amber-900">
              Phones cannot open this QR code. Open this page using your network or public
              address instead of {window.location.hostname}.
            </p>
          )}
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            {fullscreen.supported && (
              <button className="btn-primary" onClick={fullscreen.enter}>
                Full screen
              </button>
            )}
          </div>
        </div>
      )}

      {!event.data ? (
        <div className="m-auto p-6">
          {event.error ? <ErrorNote error={event.error} /> : <Loading />}
        </div>
      ) : event.data.is_published ? (
        <PublishedBoard slug={event.data.slug} />
      ) : (
        <Notice>
          Publish this event first. Until then, visitors who scan the code cannot open it.
        </Notice>
      )}
    </main>
  );
}

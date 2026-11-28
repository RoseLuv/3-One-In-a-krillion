import { Link } from "react-router-dom";
import { useEvents } from "../api/public";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { EmptyState, ErrorNote, Loading } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { SITE_NAME, siteUrl, usePageMeta } from "../lib/pageMeta";
import { formatDateRange } from "../lib/time";

export function HomePage() {
  const { data, error, isPending } = useEvents();
  const { t } = useI18n();
  usePageMeta({ title: SITE_NAME, description: t("home.description"), url: siteUrl("/") });
  return (
    <>
      <header className="on-plum bg-plum-900 text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-end gap-3 px-5 pt-8 pb-5">
          <h1 className="screen-title flex-1">{SITE_NAME}</h1>
          <LanguageSwitcher />
          <Link
            to="/admin"
            className="inline-flex min-h-11 items-center rounded-control border border-plum-line px-4 text-sm font-semibold hover:bg-plum-800"
          >
            {t("home.organiser")}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-3 px-5 py-4">
        {isPending && <Loading label={t("common.loading")} />}
        <ErrorNote error={error} />
        {data?.length === 0 && <EmptyState>{t("home.empty")}</EmptyState>}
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

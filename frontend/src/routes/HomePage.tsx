import { Link } from "react-router-dom";
import { useEvents } from "../api/public";
import { useOfflineView } from "../api/offlineCache";
import type { EventSummary } from "../api/types";
import { Orbit } from "../components/Decor";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { ChevronRightIcon, PinIcon } from "../components/icons";
import { EmptyState, ErrorNote, Loading } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { SITE_NAME, siteUrl, usePageMeta } from "../lib/pageMeta";
import { dayAndMonth, dayKey, formatDateRange } from "../lib/time";
import { useNow } from "../lib/useNow";

/** Whether the event is today, still to come or over, judged in its own time zone. */
function Status({ event, now }: { event: EventSummary; now: Date }) {
  const { t, tn } = useI18n();
  if (!event.starts_on) return null;
  const today = dayKey(now, event.timezone);
  const end = event.ends_on ?? event.starts_on;
  if (today > end) {
    return <span className="chip border border-line text-muted">{t("common.ended")}</span>;
  }
  if (today >= event.starts_on) {
    return (
      <span className="chip bg-magenta text-white">
        <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" />
        {t("home.today")}
      </span>
    );
  }
  const days = Math.round((Date.parse(event.starts_on) - Date.parse(today)) / 86_400_000);
  return <span className="chip chip-track">{tn("home.inDays", days)}</span>;
}

function EventCard({ event, now }: { event: EventSummary; now: Date }) {
  const date = event.starts_on ? dayAndMonth(event.starts_on) : null;
  return (
    <article className="card card-link relative flex items-center gap-4">
      {date && (
        <p
          aria-hidden
          className="flex size-16 shrink-0 flex-col items-center justify-center rounded-[18px] bg-plum-900 text-white"
        >
          <span className="font-display text-2xl leading-none font-extrabold">{date.day}</span>
          <span className="mt-1 text-[11px] font-bold text-pink-on-dark uppercase">
            {date.month}
          </span>
        </p>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <Status event={event} now={now} />
        <h2 className="font-display text-xl leading-tight font-extrabold break-words">
          <Link to={`/e/${event.slug}`} className="stretched">
            {event.name}
          </Link>
        </h2>
        <p className="text-[12.5px] text-muted">
          {formatDateRange(event.starts_on, event.ends_on)}
        </p>
        {event.venue_name && (
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
            <PinIcon className="size-3.5 shrink-0" />
            {event.venue_name}
          </p>
        )}
        {event.description && (
          <p className="line-clamp-2 text-[13px] text-muted-2">{event.description}</p>
        )}
      </div>
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-magenta-tint text-magenta-700"
      >
        <ChevronRightIcon />
      </span>
    </article>
  );
}

export function HomePage() {
  const { data, error, isPending } = useEvents();
  const { t } = useI18n();
  const offline = useOfflineView();
  const now = useNow();
  usePageMeta({ title: SITE_NAME, description: t("home.description"), url: siteUrl("/") });
  return (
    <>
      <header className="on-plum relative overflow-hidden rounded-b-[32px] bg-plum-900 text-white shadow-lift">
        <Orbit className="-top-14 -right-14 size-56" />
        <div className="relative mx-auto max-w-3xl animate-rise space-y-6 px-5 pt-4 pb-8">
          <div className="flex items-center justify-between gap-2">
            <LanguageSwitcher />
            <Link
              to="/admin"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-semibold whitespace-nowrap text-plum-900 transition-all hover:-translate-y-px hover:shadow-lift active:scale-[0.98] sm:px-5 sm:text-sm"
            >
              {t("home.organiser")}
              <ChevronRightIcon className="size-4" />
            </Link>
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-[44px] leading-none font-extrabold tracking-[-0.02em]">
              {SITE_NAME}
            </h1>
            <p className="max-w-xs text-sm leading-relaxed text-on-dark-muted">
              {t("home.description")}
            </p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-3 px-5 py-5">
        {offline && (
          <p role="status" className="bg-amber-50 rounded-[18px] px-5 py-2 text-sm text-amber-900">
            {t("common.offline")}
          </p>
        )}
        {isPending && <Loading label={t("common.loading")} />}
        <ErrorNote error={error} />
        {data?.length === 0 && <EmptyState>{t("home.empty")}</EmptyState>}
        <ul className="space-y-3">
          {data?.map((event, index) => (
            <li
              key={event.slug}
              className="animate-rise"
              style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}
            >
              <EventCard event={event} now={now} />
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}

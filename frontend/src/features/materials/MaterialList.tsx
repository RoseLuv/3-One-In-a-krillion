import { Link } from "react-router-dom";
import type { Material, MaterialKind } from "../../api/types";
import { AppHeader } from "../../components/AppHeader";
import {
  ArrowRightIcon,
  FileIcon,
  ImageIcon,
  LinkIcon,
  PlayIcon,
} from "../../components/icons";
import { EmptyState } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { formatShortDay, formatTime, dayKey } from "../../lib/time";
import { sessionPath, useEventData } from "../schedule/eventData";

const ICONS: Record<MaterialKind, typeof FileIcon> = {
  presentation: FileIcon,
  document: FileIcon,
  photos: ImageIcon,
  recording: PlayIcon,
  link: LinkIcon,
};

export function MaterialList({ materials }: { materials: Material[] }) {
  const { t } = useI18n();
  return (
    <ul className="space-y-2">
      {materials.map((material) => {
        const Icon = ICONS[material.kind];
        return (
          <li key={material.id}>
            <a
              href={material.url}
              target="_blank"
              rel="noopener noreferrer"
              className="card card-link flex min-h-16 items-center gap-3 p-3"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-violet text-white">
                <Icon />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug font-semibold break-words">
                  {material.title}
                </span>
                <span className="block text-xs text-muted-2">
                  {t(`materials.kind.${material.kind}`)}
                </span>
              </span>
              <ArrowRightIcon className="size-4 shrink-0 -rotate-45 text-muted" />
              <span className="sr-only">{t("materials.newTab")}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Everything shared for the event: its own files first, then per session. */
export function MaterialsPage() {
  const { event, sessions, materials } = useEventData();
  const { t } = useI18n();
  const known = new Set(sessions.map((s) => s.id));
  const general = materials.filter((m) => m.session_id === null || !known.has(m.session_id));
  const bySession = sessions
    .map((session) => ({
      session,
      items: materials.filter((m) => m.session_id === session.id),
    }))
    .filter(({ items }) => items.length > 0);

  return (
    <>
      <AppHeader eyebrow={event.name} title={t("materials.title")} />
      <div className="mx-auto max-w-3xl space-y-5 px-5 pt-3">
        {materials.length === 0 && <EmptyState>{t("materials.empty")}</EmptyState>}
        {general.length > 0 && (
          <section className="space-y-2">
            <h2 className="section-title">{t("materials.event")}</h2>
            <MaterialList materials={general} />
          </section>
        )}
        {bySession.map(({ session, items }) => (
          <section key={session.id} className="space-y-2">
            <h2 className="text-[15px] leading-snug font-semibold">
              <Link
                to={sessionPath(event.slug, session.id)}
                className="block py-1 hover:underline"
              >
                {session.title}
              </Link>
              <span className="block text-xs font-normal text-muted">
                {formatShortDay(dayKey(session.starts_at, event.timezone))} ·{" "}
                {formatTime(session.starts_at, event.timezone)}
              </span>
            </h2>
            <MaterialList materials={items} />
          </section>
        ))}
      </div>
    </>
  );
}

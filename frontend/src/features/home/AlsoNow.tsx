import { Link } from "react-router-dom";
import type { Session } from "../../api/types";
import { ErrorNote } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { useFavorites } from "../favorites/useFavorites";
import { sessionPath, useEventData } from "../schedule/eventData";
import { siblings } from "../schedule/slots";
import { useRoomText } from "./useRoomText";

/** The other live sessions, with a way to switch between parallel ones. */
export function AlsoNow({ others, current }: { others: Session[]; current: Session | undefined }) {
  const { event, sessions } = useEventData();
  const { sessionIds, choose } = useFavorites();
  const { t } = useI18n();
  const roomText = useRoomText();

  const switchTo = (session: Session) =>
    choose.mutate({
      pick: session.id,
      drop: siblings(session, sessions)
        .map((s) => s.id)
        .filter((id) => sessionIds.has(id)),
    });

  return (
    <>
      <ErrorNote error={choose.error} />
      {others.length > 0 && (
        <section className="space-y-2">
          <h2 className="eyebrow text-muted">{t("today.alsoNow")}</h2>
          <ul className="space-y-2">
            {others.map((session) => (
              <li key={session.id} className="card flex items-center gap-3">
                <Link to={sessionPath(event.slug, session.id)} className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{session.title}</span>
                  <span className="block text-xs text-muted">{roomText(session)}</span>
                </Link>
                {/* Switching only makes sense within the same slot. */}
                {current && Date.parse(session.starts_at) === Date.parse(current.starts_at) && (
                  <button
                    className="btn-secondary shrink-0"
                    disabled={choose.isPending}
                    onClick={() => switchTo(session)}
                  >
                    {t("today.switch")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

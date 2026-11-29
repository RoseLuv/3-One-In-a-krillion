import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ensureParticipant, participantRequest, tokenStore } from "../../api/participant";
import { AppHeader } from "../../components/AppHeader";
import { CalendarIcon, ChevronRightIcon, LinkIcon, PinIcon } from "../../components/icons";
import { EmptyState, ErrorNote } from "../../components/ui";
import { useI18n } from "../../lib/i18n";
import { publicOrigin } from "../../lib/pageMeta";
import { markDone } from "../../lib/readiness";
import { formatShortDay, groupByDay, zoneAbbreviation } from "../../lib/time";
import { useNow } from "../../lib/useNow";
import { notificationsSupported } from "../notify/permission";
import { roomPath, useEventData } from "../schedule/eventData";
import { NowNextBar } from "../schedule/NowNextBar";
import { SessionCard } from "../schedule/SessionCard";
import { useFavorites } from "./useFavorites";
import { useMe, useParticipantToken, useSetNotifyMinutes } from "./useParticipant";

/**
 * Handles /e/:slug/favorites?t=…. It always asks first: following a link must not
 * silently replace the favorites already saved on this device.
 */
function ImportBanner() {
  const [params, setParams] = useSearchParams();
  const current = useParticipantToken();
  const { t } = useI18n();
  const [error, setError] = useState<unknown>(null);
  const shared = params.get("t");

  const clearParam = () =>
    setParams(
      (previous) => {
        previous.delete("t");
        return previous;
      },
      { replace: true },
    );

  if (!shared || shared === current) return null;

  const accept = async () => {
    try {
      await participantRequest(shared, "/api/participants/me"); // check it first
      tokenStore.set(shared);
      clearParam();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="card space-y-2 border-violet-line bg-violet-tint">
      <p className="text-sm">
        {t("fav.importBody")}
        {current && t("fav.importReplace")} {t("fav.importWarning")}
      </p>
      <div className="flex gap-2">
        <button className="btn-primary" onClick={() => void accept()}>
          {t("fav.importAccept")}
        </button>
        <button className="btn-outline" onClick={clearParam}>
          {t("fav.importIgnore")}
        </button>
      </div>
      <ErrorNote error={error} />
    </div>
  );
}

function CopyButton({
  text,
  label,
  onCopied,
}: {
  text: string;
  label: string;
  onCopied?: () => void;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  return (
    <div className="space-y-1">
      <button
        className="btn-secondary w-full border-violet-line bg-white"
        onClick={() => {
          // The clipboard API exists only on HTTPS and localhost.
          void (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(
            () => {
              setStatus("copied");
              onCopied?.();
            },
            () => setStatus("manual"),
          );
        }}
      >
        <LinkIcon className="size-4" />
        {status === "copied" ? t("common.copied") : label}
      </button>
      {status === "manual" && (
        <input
          aria-label={label}
          readOnly
          className="input"
          value={text}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}

function CalendarCard({ token }: { token: string }) {
  const { event } = useEventData();
  const { t } = useI18n();
  const added = () => markDone(event.slug, "calendar");
  const me = useMe();
  const setMinutes = useSetNotifyMinutes();
  const [permission, setPermission] = useState(
    notificationsSupported() ? Notification.permission : null,
  );
  const feedPath = `/api/calendar/${token}.ics`;
  const choices = [...new Set([0, 5, 10, 15, 30, 60, me.data?.notify_minutes_before ?? 10])].sort(
    (a, b) => a - b,
  );

  return (
    <section className="space-y-2.5 rounded-panel border border-violet-line bg-violet-tint p-4">
      <h2 className="text-[15px] font-bold">{t("fav.calendarTitle")}</h2>
      <p className="text-[13px] text-muted-2">{t("fav.calendarBody")}</p>
      <a
        className="btn-primary w-full"
        href={`webcal://${window.location.host}${feedPath}`}
        onClick={added}
      >
        <CalendarIcon className="size-4" />
        {t("fav.subscribe")}
      </a>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-40 flex-1 text-xs font-semibold">
          <span className="mb-1 block">{t("fav.remindMe")}</span>
          <select
            className="input"
            value={me.data?.notify_minutes_before ?? 10}
            disabled={!me.data || setMinutes.isPending}
            onChange={(e) => setMinutes.mutate(Number(e.target.value))}
          >
            {choices.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0
                  ? t("fav.atStart")
                  : t("fav.minutesBefore", { count: minutes })}
              </option>
            ))}
          </select>
        </label>
        <CopyButton
          text={publicOrigin() + feedPath}
          label={t("common.copyLink")}
          onCopied={added}
        />
      </div>
      <p className="text-xs text-muted-2">{t("fav.remindersNote")}</p>
      {permission === "default" && (
        <button
          className="btn-secondary w-full border-violet-line bg-white"
          onClick={() => void Notification.requestPermission().then(setPermission)}
        >
          {t("fav.allowNotifications")}
        </button>
      )}
      {permission === "denied" && (
        <p className="text-xs text-muted-2">{t("fav.notificationsBlocked")}</p>
      )}
      <ErrorNote error={setMinutes.error} />
    </section>
  );
}

/** The calendar feed needs an anonymous participant, which saving normally creates. */
function CalendarSetup() {
  const { t } = useI18n();
  const [error, setError] = useState<unknown>(null);
  return (
    <div className="space-y-2">
      <button
        className="btn-secondary w-full"
        onClick={() => void ensureParticipant().then(() => setError(null), setError)}
      >
        <CalendarIcon className="size-4" />
        {t("fav.setUpCalendar")}
      </button>
      <ErrorNote error={error} />
    </div>
  );
}

function OtherDevice({ token, slug }: { token: string; slug: string }) {
  const { t } = useI18n();
  return (
    <section className="card space-y-2">
      <h2 className="text-[15px] font-semibold">{t("fav.anotherDevice")}</h2>
      <p className="text-xs text-muted">{t("fav.anotherDeviceBody")}</p>
      <CopyButton
        text={`${publicOrigin()}/e/${slug}/favorites?t=${token}`}
        label={t("fav.copyFavorites")}
      />
    </section>
  );
}

export function MyFavorites() {
  const { event, rooms, sessions } = useEventData();
  const { sessionIds, roomIds } = useFavorites();
  const token = useParticipantToken();
  const now = useNow();
  const { t, tn } = useI18n();

  const favoriteRooms = rooms.filter((r) => roomIds.has(r.id));
  // A favorite room means every session in it, including ones added later.
  const mine = sessions.filter(
    (s) => sessionIds.has(s.id) || (s.room_id !== null && roomIds.has(s.room_id)),
  );

  return (
    <>
      <AppHeader
        eyebrow={event.name}
        title={t("fav.title")}
        meta={t("schedule.timesIn", { zone: zoneAbbreviation(now, event.timezone) })}
      />
      <div className="mx-auto max-w-3xl space-y-4 px-5 pt-3">
        <ImportBanner />
        <NowNextBar now={now} />
        {token ? <CalendarCard token={token} /> : <CalendarSetup />}

        {favoriteRooms.length > 0 && (
          <section>
            <h2 className="eyebrow mb-2 text-muted">{t("fav.roomsFollowed")}</h2>
            <ul className="space-y-2">
              {favoriteRooms.map((room) => {
                const count = sessions.filter((s) => s.room_id === room.id).length;
                return (
                  <li key={room.id}>
                    <Link
                      to={roomPath(event.slug, room.code)}
                      className="card flex items-center gap-3 hover:border-magenta"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-magenta-tint text-magenta">
                        <PinIcon />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold">{room.name}</span>
                        <span className="block text-[12.5px] text-muted">
                          {room.code} · {tn("fav.included", count)}
                        </span>
                      </span>
                      <ChevronRightIcon className="size-5 shrink-0 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {mine.length === 0 ? (
          <EmptyState>{t("fav.empty")}</EmptyState>
        ) : (
          groupByDay(mine, event.timezone).map(([day, items]) => (
            <section key={day}>
              <h2 className="eyebrow mb-2 text-muted">
                {t("fav.sessionsOn", { day: formatShortDay(day) })}
              </h2>
              <div className="space-y-2.5">
                {items.map((session) => (
                  <SessionCard key={session.id} session={session} now={now} variant="favorite" />
                ))}
              </div>
            </section>
          ))
        )}

        {token && <OtherDevice token={token} slug={event.slug} />}
      </div>
    </>
  );
}

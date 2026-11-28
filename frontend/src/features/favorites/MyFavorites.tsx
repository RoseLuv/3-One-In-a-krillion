import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { participantRequest, tokenStore } from "../../api/participant";
import { EmptyState, ErrorNote } from "../../components/ui";
import { useNow } from "../../lib/useNow";
import { notificationsSupported } from "../notify/permission";
import { roomPath, useEventData } from "../schedule/eventData";
import { RoomSchedule } from "../schedule/RoomSchedule";
import { FavoriteButton } from "./FavoriteButton";
import { useFavorites } from "./useFavorites";
import { useMe, useParticipantToken, useSetNotifyMinutes } from "./useParticipant";

/**
 * Handles /e/:slug/favorites?t=…. It always asks first: following a link must not
 * silently replace the favorites already saved on this device.
 */
function ImportBanner() {
  const [params, setParams] = useSearchParams();
  const current = useParticipantToken();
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
        This link carries saved favorites. Use them on this device?
        {current && " They replace the favorites currently saved here."} Only accept a link you
        created yourself.
      </p>
      <div className="flex gap-2">
        <button className="btn-primary" onClick={() => void accept()}>
          Use these favorites
        </button>
        <button className="btn-outline" onClick={clearParam}>
          Ignore
        </button>
      </div>
      <ErrorNote error={error} />
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  return (
    <div className="space-y-1">
      <button
        className="btn-secondary w-full border-violet-line bg-white"
        onClick={() => {
          // The clipboard API exists only on HTTPS and localhost.
          void (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(
            () => setStatus("copied"),
            () => setStatus("manual"),
          );
        }}
      >
        {status === "copied" ? "Copied" : label}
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
      <h2 className="section-title">Your calendar</h2>
      <p className="text-[13px] text-muted-2">
        The feed updates itself when times or rooms change. How often depends on your calendar app.
      </p>
      <a className="btn-primary w-full" href={`webcal://${window.location.host}${feedPath}`}>
        Subscribe to my calendar feed
      </a>
      <label className="flex items-center gap-3 text-sm font-semibold">
        Remind me
        <select
          className="input w-auto flex-1"
          value={me.data?.notify_minutes_before ?? 10}
          disabled={!me.data || setMinutes.isPending}
          onChange={(e) => setMinutes.mutate(Number(e.target.value))}
        >
          {choices.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes === 0 ? "at the start" : `${minutes} min before`}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-muted-2">
        On-site reminders work only while this site is open. Subscribe to the calendar to be
        reminded when it is closed.
      </p>
      {permission === "default" && (
        <button
          className="btn-secondary w-full border-violet-line bg-white"
          onClick={() => void Notification.requestPermission().then(setPermission)}
        >
          Allow browser notifications
        </button>
      )}
      {permission === "denied" && (
        <p className="text-xs text-muted-2">
          Browser notifications are blocked. Reminders still appear on this page.
        </p>
      )}
      <ErrorNote error={setMinutes.error} />
      <CopyButton text={window.location.origin + feedPath} label="Copy link" />
    </section>
  );
}

function OtherDevice({ token, slug }: { token: string; slug: string }) {
  return (
    <section className="card space-y-2">
      <h2 className="text-[15px] font-semibold">Another device</h2>
      <p className="text-xs text-muted">
        Anyone with this link or your calendar address can see and change your favorites.
      </p>
      <CopyButton
        text={`${window.location.origin}/e/${slug}/favorites?t=${token}`}
        label="Copy my favorites link"
      />
    </section>
  );
}

export function MyFavorites() {
  const { event, rooms, sessions } = useEventData();
  const { sessionIds, roomIds } = useFavorites();
  const token = useParticipantToken();
  const now = useNow();

  const favoriteRooms = rooms.filter((r) => roomIds.has(r.id));
  // A favorite room means every session in it, including ones added later.
  const mine = sessions.filter(
    (s) => sessionIds.has(s.id) || (s.room_id !== null && roomIds.has(s.room_id)),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h2 className="section-title">My favorites</h2>
      <ImportBanner />
      {token && <CalendarCard token={token} />}

      {favoriteRooms.length > 0 && (
        <section>
          <h2 className="eyebrow mb-2">Followed rooms</h2>
          <ul className="space-y-2">
            {favoriteRooms.map((room) => (
              <li key={room.id} className="card flex items-center gap-2 py-2">
                <span className="chip chip-room">{room.code}</span>
                <Link
                  to={roomPath(event.slug, room.code)}
                  className="min-w-0 flex-1 py-3 text-[15px] font-semibold hover:underline"
                >
                  {room.name}
                </Link>
                <FavoriteButton target={{ room_id: room.id }} name={room.name} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="section-title mb-2">My sessions</h2>
        {mine.length === 0 ? (
          <EmptyState>Tap the heart on a session or room to collect it here.</EmptyState>
        ) : (
          <RoomSchedule sessions={mine} now={now} />
        )}
      </section>

      {token && <OtherDevice token={token} slug={event.slug} />}
    </div>
  );
}

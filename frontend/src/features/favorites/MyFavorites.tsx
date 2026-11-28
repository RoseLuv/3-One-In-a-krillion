import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { participantRequest, tokenStore } from "../../api/participant";
import { Badge, EmptyState, ErrorNote } from "../../components/ui";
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
    <div className="card space-y-2 border-indigo-300 bg-indigo-50">
      <p className="text-sm">
        This link carries saved favorites. Use them on this device?
        {current && " They replace the favorites currently saved here."} Only accept a link you
        created yourself.
      </p>
      <div className="flex gap-2">
        <button className="btn-primary" onClick={() => void accept()}>
          Use these favorites
        </button>
        <button className="btn-secondary" onClick={clearParam}>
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
        className="btn-secondary"
        onClick={() => {
          // The clipboard API exists only on HTTPS and localhost.
          void (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(
            () => setStatus("copied"),
            () => setStatus("manual"),
          );
        }}
      >
        {status === "copied" ? "Copied ✓" : label}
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

function Settings({ token, slug }: { token: string; slug: string }) {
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
    <div className="grid gap-4 md:grid-cols-3">
      <section className="card space-y-2">
        <h2 className="font-semibold">Reminders</h2>
        <label className="flex items-center gap-2 text-sm">
          Remind me
          <select
            className="input w-auto"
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
        <p className="text-xs text-slate-500">
          On-site reminders work only while this site is open. Subscribe to the calendar to be
          reminded when it is closed.
        </p>
        {permission === "default" && (
          <button
            className="btn-secondary"
            onClick={() => void Notification.requestPermission().then(setPermission)}
          >
            Allow browser notifications
          </button>
        )}
        {permission === "denied" && (
          <p className="text-xs text-amber-800">
            Browser notifications are blocked. Reminders still appear on this page.
          </p>
        )}
        <ErrorNote error={setMinutes.error} />
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Your calendar</h2>
        <p className="text-xs text-slate-500">
          A subscription updates itself when times or rooms change. How often depends on your
          calendar app.
        </p>
        <a className="btn-primary" href={`webcal://${window.location.host}${feedPath}`}>
          Subscribe in calendar app
        </a>
        <CopyButton text={window.location.origin + feedPath} label="Copy calendar address" />
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Another device</h2>
        <p className="text-xs text-slate-500">
          Anyone with this link or your calendar address can see and change your favorites.
        </p>
        <CopyButton
          text={`${window.location.origin}/e/${slug}/favorites?t=${token}`}
          label="Copy my favorites link"
        />
      </section>
    </div>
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
    <div className="space-y-4">
      <ImportBanner />
      {token && <Settings token={token} slug={event.slug} />}

      {favoriteRooms.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Favorite rooms</h2>
          <ul className="flex flex-wrap gap-2">
            {favoriteRooms.map((room) => (
              <li key={room.id} className="card flex items-center gap-2 py-2">
                <Badge>{room.code}</Badge>
                <Link to={roomPath(event.slug, room.code)} className="hover:underline">
                  {room.name}
                </Link>
                <FavoriteButton target={{ room_id: room.id }} name={room.name} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-lg font-semibold">My sessions</h2>
        {mine.length === 0 ? (
          <EmptyState>Tap ☆ on a session or room to collect it here.</EmptyState>
        ) : (
          <RoomSchedule sessions={mine} now={now} showRoom />
        )}
      </section>
    </div>
  );
}

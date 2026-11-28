import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { useEvent } from "../../api/public";
import { BellIcon } from "../../components/icons";
import { useNow } from "../../lib/useNow";

export interface Toast {
  id: string;
  title: string;
  body: string;
  /** Start time in milliseconds, on this device's clock. */
  startsAt: number;
  /** Start time as shown, in the event's zone. */
  startLabel: string;
  eventSlug: string;
  roomCode: string | null;
}

let toasts: Toast[] = [];
const listeners = new Set<() => void>();

function update(next: Toast[]) {
  toasts = next;
  listeners.forEach((listener) => listener());
}

export function pushToast(toast: Toast) {
  update([...toasts.filter((t) => t.id !== toast.id), toast]);
}

const dismiss = (id: string) => update(toasts.filter((t) => t.id !== id));

function ReminderCard({ toast }: { toast: Toast }) {
  const now = useNow(15_000);
  const minutes = Math.ceil((toast.startsAt - now.getTime()) / 60_000);
  // Only offer the map when the event really has one.
  const hasMap = useEvent(toast.eventSlug).data?.has_map ?? false;
  const code = toast.roomCode && encodeURIComponent(toast.roomCode);

  return (
    <div className="on-plum pointer-events-auto rounded-card bg-plum-900 p-3.5 text-white shadow-[0_14px_34px_rgba(42,11,51,.35)]">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-magenta">
          <BellIcon />
        </span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow text-pink-on-dark">
            {minutes > 0 ? `Starts in ${minutes} min` : "Started"} · {toast.startLabel}
          </p>
          <p className="text-[15px] leading-[1.3] font-semibold">{toast.title}</p>
          <p className="text-[13px] text-on-dark-muted">{toast.body}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        {code && (
          <Link
            to={
              hasMap
                ? `/e/${toast.eventSlug}/map?room=${code}`
                : `/e/${toast.eventSlug}/rooms/${code}`
            }
            onClick={() => dismiss(toast.id)}
            className="btn-outline flex-1 border-white text-plum-900"
          >
            {hasMap ? "Show on map" : "View room"}
          </Link>
        )}
        <button
          onClick={() => dismiss(toast.id)}
          className="min-h-11 flex-1 rounded-control border border-plum-line px-4 text-sm font-semibold hover:bg-plum-800"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

export function Toasts() {
  const items = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => toasts,
  );

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-3 top-3 z-50 mx-auto flex max-h-[80vh] max-w-sm flex-col gap-2 overflow-y-auto"
    >
      {items.map((toast) => (
        <ReminderCard key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

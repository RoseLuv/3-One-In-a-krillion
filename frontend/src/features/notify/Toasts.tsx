import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";

export interface Toast {
  id: string;
  title: string;
  body: string;
  href?: string;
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
      aria-live="polite"
      className="fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96"
    >
      {items.map((toast) => (
        <div key={toast.id} className="card flex items-start gap-3 border-indigo-300 shadow-lg">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{toast.title}</p>
            <p className="text-sm text-slate-600">{toast.body}</p>
            {toast.href && (
              <Link
                to={toast.href}
                onClick={() => dismiss(toast.id)}
                className="text-sm font-medium text-indigo-700 hover:underline"
              >
                View room
              </Link>
            )}
          </div>
          <button onClick={() => dismiss(toast.id)} aria-label="Dismiss" className="text-slate-400">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

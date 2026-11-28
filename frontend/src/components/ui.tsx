import type { ReactNode } from "react";
import { AlertIcon, InboxIcon } from "./icons";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p
      role="status"
      className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted"
    >
      <span
        aria-hidden
        className="size-8 animate-spin rounded-full border-[3px] border-magenta-tint border-t-magenta"
      />
      {label}
    </p>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2.5 rounded-control border border-red-200 bg-red-50 p-3 text-sm text-red-800"
    >
      <AlertIcon className="mt-0.5 size-4 shrink-0" />
      <span>{error instanceof Error ? error.message : String(error)}</span>
    </p>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-violet-line bg-white px-6 py-8 text-center text-sm text-muted">
      <span
        aria-hidden
        className="flex size-12 items-center justify-center rounded-full bg-violet-tint text-violet-700"
      >
        <InboxIcon />
      </span>
      <div className="max-w-xs">{children}</div>
    </div>
  );
}

export function Field({
  label,
  hint,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

const TONES = {
  slate: "border border-line bg-white text-muted",
  green: "bg-violet-tint text-violet-700",
  amber: "bg-magenta-tint text-magenta-700",
  red: "bg-red-100 text-red-800",
  indigo: "bg-violet-tint text-violet-700",
  live: "bg-magenta text-white",
};

export function Badge({
  tone = "slate",
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-chip px-2.5 py-1 text-[10px] font-bold tracking-[0.08em] uppercase ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Warnings({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-control border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-medium">Warnings</p>
      <ul className="mt-1 list-disc pl-5">
        {items.map((warning, index) => (
          <li key={index}>{warning}</li>
        ))}
      </ul>
    </div>
  );
}

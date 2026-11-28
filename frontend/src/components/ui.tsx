import type { ReactNode } from "react";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p role="status" className="animate-pulse py-6 text-center text-sm text-muted">
      {label}
    </p>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-control border border-red-200 bg-red-50 p-3 text-sm text-red-800"
    >
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-white p-6 text-center text-sm text-muted">
      {children}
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
      className={`inline-block rounded-chip px-1.5 py-0.5 text-[10px] font-bold tracking-[0.08em] uppercase ${TONES[tone]}`}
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

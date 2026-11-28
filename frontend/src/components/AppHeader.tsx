import type { ReactNode } from "react";

/** The plum participant header. Each screen sets its own content. */
export function AppHeader({
  eyebrow,
  title,
  meta,
  action,
  children,
  width = "max-w-3xl",
}: {
  eyebrow?: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  /** Matches the width of the content below. */
  width?: string;
}) {
  return (
    <header className="on-plum bg-plum-900 text-white">
      <div className={`mx-auto px-5 pt-5 pb-4 ${width}`}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            {eyebrow && <p className="eyebrow text-pink-on-dark">{eyebrow}</p>}
            <h1 className="screen-title">{title}</h1>
            {meta && <p className="text-[13px] text-on-dark-muted">{meta}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    </header>
  );
}

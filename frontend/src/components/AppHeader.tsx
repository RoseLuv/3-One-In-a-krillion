import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftIcon } from "./icons";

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
      <div className={`mx-auto px-5 pt-2 pb-4 md:pt-5 ${width}`}>
        {/* The way back to the home page. On wider screens the sidebar has it. */}
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-on-dark-muted hover:text-white md:hidden"
        >
          <ArrowLeftIcon className="size-4" />
          All events
        </Link>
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

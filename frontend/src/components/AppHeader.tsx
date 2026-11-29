import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftIcon } from "./icons";

/** The light participant header. Each screen sets its own content. */
export function AppHeader({
  eyebrow,
  title,
  meta,
  action,
  children,
  width = "max-w-3xl",
  back,
}: {
  eyebrow?: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  /** Matches the width of the content below. */
  width?: string;
  /** Where the round back button leads on phones. Without it there is no button. */
  back?: { to: string; label: string };
}) {
  return (
    <header>
      <div className={`mx-auto animate-rise px-5 pt-4 pb-1 md:pt-6 ${width}`}>
        {/* Phones only: on wider screens the sidebar handles navigation. */}
        {(back || action) && (
          <div className="mb-3 flex items-start gap-3 md:hidden">
            {back && (
              <Link to={back.to} aria-label={back.label} title={back.label} className="icon-btn">
                <ArrowLeftIcon />
              </Link>
            )}
            {action && <div className="ml-auto">{action}</div>}
          </div>
        )}
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1 className="screen-title">{title}</h1>
            {meta && <p className="text-[12.5px] text-muted">{meta}</p>}
          </div>
          {action && <div className="hidden md:block">{action}</div>}
        </div>
        {children}
      </div>
    </header>
  );
}

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n";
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
  /** Where the round back button leads on phones. Defaults to the list of events. */
  back?: { to: string; label: string };
}) {
  const { t } = useI18n();
  return (
    <header>
      <div className={`mx-auto animate-rise px-5 pt-4 pb-1 md:pt-6 ${width}`}>
        {/* On wider screens the sidebar already leads back. */}
        <div className="mb-3 flex items-start justify-between gap-3 md:hidden">
          <Link
            to={back?.to ?? "/"}
            aria-label={back?.label ?? t("common.allEvents")}
            title={back?.label ?? t("common.allEvents")}
            className="icon-btn"
          >
            <ArrowLeftIcon />
          </Link>
          {action}
        </div>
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

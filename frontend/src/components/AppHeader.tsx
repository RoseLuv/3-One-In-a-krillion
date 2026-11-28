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
}: {
  eyebrow?: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  /** Matches the width of the content below. */
  width?: string;
}) {
  const { t } = useI18n();
  return (
    <header>
      <div className={`mx-auto px-5 pt-2 pb-1 md:pt-5 ${width}`}>
        {/* The way back to the home page. On wider screens the sidebar has it. */}
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-ink md:hidden"
        >
          <ArrowLeftIcon className="size-4" />
          {t("common.allEvents")}
        </Link>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1 className="screen-title">{title}</h1>
            {meta && <p className="text-[12.5px] text-muted">{meta}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    </header>
  );
}

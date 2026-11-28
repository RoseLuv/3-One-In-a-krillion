import { GlobeIcon } from "./icons";
import { LOCALES, LOCALE_NAMES, useI18n } from "../lib/i18n";

/**
 * A two-language switch, drawn as one segmented control. With two languages a
 * select would hide the alternative behind a tap, so both are always visible.
 */
export function LanguageSwitcher({
  variant = "on-plum",
}: {
  variant?: "on-plum" | "light";
}) {
  const { locale, setLocale, t } = useI18n();
  const dark = variant === "on-plum";

  return (
    <div
      role="group"
      aria-label={t("common.language")}
      className={`flex shrink-0 items-center gap-0.5 rounded-[14px] p-0.5 ${
        dark ? "bg-plum-800" : "border border-line bg-white"
      }`}
    >
      <GlobeIcon
        className={`ml-1.5 size-4 ${dark ? "text-on-dark-muted" : "text-muted"}`}
      />
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={locale === option}
          lang={option}
          title={LOCALE_NAMES[option]}
          onClick={() => setLocale(option)}
          className={`min-h-9 min-w-10 rounded-[10px] px-2 text-xs font-bold uppercase ${
            locale === option
              ? dark
                ? "bg-white text-plum-900"
                : "bg-plum-900 text-white"
              : dark
                ? "text-white"
                : "text-muted"
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

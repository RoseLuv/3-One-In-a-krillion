import { AlertIcon, HeartIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { askForNotificationsOnce } from "../notify/permission";
import { useFavorites, type FavoriteTarget } from "./useFavorites";

interface Props {
  target: FavoriteTarget;
  /** What is being favorited, for the accessible name. */
  name: string;
  /**
   * "icon" is the bare 44px heart, "soft" the same on a tinted circle and "tile"
   * a filled circle. "room-on-plum" is the labelled follow button in the room page
   * header.
   */
  variant?: "icon" | "soft" | "tile" | "room-on-plum";
}

export function FavoriteButton({ target, name, variant = "icon" }: Props) {
  const { sessionIds, roomIds, toggle } = useFavorites();
  const { t } = useI18n();
  const active =
    "session_id" in target ? sessionIds.has(target.session_id) : roomIds.has(target.room_id);
  const label = active ? t("fav.followingRoom") : t("fav.followRoom");

  const styles = {
    icon: `size-11 rounded-full ${
      active ? "text-magenta" : "text-muted hover:bg-magenta-tint"
    }`,
    soft: `size-11 rounded-full bg-magenta-tint ${active ? "text-magenta" : "text-muted"}`,
    tile: `size-11 rounded-full border ${
      active
        ? "border-magenta bg-magenta text-white"
        : "border-line bg-white text-muted hover:border-magenta"
    }`,
    "room-on-plum": `min-h-12 w-full rounded-[14px] border px-4 text-sm font-semibold text-white ${
      active ? "border-magenta bg-magenta" : "border-plum-line hover:bg-plum-800"
    }`,
  };

  return (
    <button
      type="button"
      aria-pressed={active}
      // A labelled button is named by its visible text.
      aria-label={
        variant !== "room-on-plum"
          ? t(active ? "fav.remove" : "fav.add", { name })
          : undefined
      }
      title={toggle.error?.message}
      disabled={toggle.isPending}
      onClick={() => {
        if (!active) askForNotificationsOnce();
        toggle.mutate({ target, on: !active });
      }}
      className={`inline-flex shrink-0 items-center justify-center gap-2 transition-all duration-150 hover:scale-105 active:scale-90 disabled:opacity-50 ${styles[variant]}`}
    >
      <HeartIcon className={`size-5 ${active ? "fill-current" : ""}`} />
      {variant === "room-on-plum" && <span>{label}</span>}
      {toggle.error && (
        <>
          <AlertIcon className="size-4 text-red-600" />
          <span role="alert" className="sr-only">
            {toggle.error.message}
          </span>
        </>
      )}
    </button>
  );
}

import { AlertIcon, HeartIcon } from "../../components/icons";
import { askForNotificationsOnce } from "../notify/permission";
import { useFavorites, type FavoriteTarget } from "./useFavorites";

interface Props {
  target: FavoriteTarget;
  /** What is being favorited, for the accessible name. */
  name: string;
  /**
   * "icon" is the 44px heart. The "room" variants are labelled buttons that follow
   * a room; "room-on-plum" is for dark headers.
   */
  variant?: "icon" | "room" | "room-on-plum";
}

export function FavoriteButton({ target, name, variant = "icon" }: Props) {
  const { sessionIds, roomIds, toggle } = useFavorites();
  const active =
    "session_id" in target ? sessionIds.has(target.session_id) : roomIds.has(target.room_id);
  const label = active ? "Following this room · all sessions" : "Follow this room";

  const styles = {
    icon: `size-11 rounded-full ${
      active ? "text-magenta" : "text-muted hover:bg-magenta-tint"
    }`,
    room: `min-h-11 rounded-control border px-4 text-sm font-semibold ${
      active
        ? "border-magenta bg-magenta text-white"
        : "border-line bg-white text-ink hover:border-magenta"
    }`,
    "room-on-plum": `min-h-11 rounded-control border px-4 text-sm font-semibold text-white ${
      active ? "border-magenta bg-magenta" : "border-plum-line hover:bg-plum-800"
    }`,
  };

  return (
    <button
      type="button"
      aria-pressed={active}
      // A labelled button is named by its visible text.
      aria-label={
        variant === "icon"
          ? `${active ? "Remove from" : "Add to"} favorites: ${name}`
          : undefined
      }
      title={toggle.error?.message}
      disabled={toggle.isPending}
      onClick={() => {
        if (!active) askForNotificationsOnce();
        toggle.mutate({ target, on: !active });
      }}
      className={`inline-flex shrink-0 items-center justify-center gap-2 transition disabled:opacity-50 ${styles[variant]}`}
    >
      <HeartIcon className={`size-5 ${active ? "fill-current" : ""}`} />
      {variant !== "icon" && <span>{label}</span>}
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

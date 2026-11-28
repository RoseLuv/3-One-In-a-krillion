import { askForNotificationsOnce } from "../notify/permission";
import { useFavorites, type FavoriteTarget } from "./useFavorites";

interface Props {
  target: FavoriteTarget;
  /** What is being favorited, for the accessible name. */
  name: string;
  label?: string;
}

export function FavoriteButton({ target, name, label }: Props) {
  const { sessionIds, roomIds, toggle } = useFavorites();
  const active =
    "session_id" in target ? sessionIds.has(target.session_id) : roomIds.has(target.room_id);

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${active ? "Remove" : "Add"} favorite: ${name}`}
      title={toggle.error ? toggle.error.message : active ? "Remove favorite" : "Add favorite"}
      disabled={toggle.isPending}
      onClick={() => {
        if (!active) askForNotificationsOnce();
        toggle.mutate({ target, on: !active });
      }}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm transition disabled:opacity-50 ${
        active ? "bg-amber-100 text-amber-700" : "text-slate-500 hover:bg-slate-100"
      }`}
    >
      <span aria-hidden>{active ? "★" : "☆"}</span>
      {label && <span>{label}</span>}
      {toggle.error && <span aria-hidden>⚠️</span>}
    </button>
  );
}

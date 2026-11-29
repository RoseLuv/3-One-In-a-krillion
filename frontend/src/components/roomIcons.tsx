// What a room is for, drawn as a feather-style icon. Keep the keys in sync with
// ROOM_ICONS in backend/app/schemas/admin.py.
import type { ReactNode } from "react";
import { useI18n } from "../lib/i18n";

export const ROOM_ICONS = [
  "lecture",
  "workshop",
  "meeting",
  "food",
  "coffee",
  "wc",
  "games",
  "lounge",
  "info",
  "wardrobe",
  "expo",
  "first_aid",
] as const;
export type RoomIconKey = (typeof ROOM_ICONS)[number];

export const isRoomIcon = (value: string | null | undefined): value is RoomIconKey =>
  !!value && (ROOM_ICONS as readonly string[]).includes(value);

/** English names, for the organiser area (it is not translated). */
export const ROOM_ICON_NAMES: Record<RoomIconKey, string> = {
  lecture: "Lecture hall",
  workshop: "Workshop",
  meeting: "Meeting room",
  food: "Food",
  coffee: "Coffee",
  wc: "Toilets",
  games: "Game room",
  lounge: "Lounge",
  info: "Info / registration",
  wardrobe: "Cloakroom",
  expo: "Exhibition",
  first_aid: "First aid",
};

export const ROOM_ICON_PATHS: Record<RoomIconKey, ReactNode> = {
  lecture: <path d="M3 4h18M4 4v10h16V4M12 14v3M8 21l4-4 4 4" />,
  workshop: (
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  ),
  meeting: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  food: <path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7" />,
  coffee: <path d="M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8zM6 1v3M10 1v3M14 1v3" />,
  wc: (
    <>
      <circle cx="6.5" cy="4" r="1.6" />
      <path d="M4.5 22v-6.5H3.5V9.5a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5v6H8.5V22" />
      <circle cx="17.5" cy="4" r="1.6" />
      <path d="M16 22v-5h-2.5l2-8h4l2 8H19v5M12 2v20" />
    </>
  ),
  games: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="6" />
      <path d="M6 12h4M8 10v4M15 13h.01M18 11h.01" />
    </>
  ),
  lounge: (
    <>
      <path d="M20 9V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v2" />
      <path d="M2 11a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" />
      <path d="M4 18v2M20 18v2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </>
  ),
  wardrobe: <path d="M12 6a2 2 0 1 1 2 2c-1 0-2 .5-2 1.5v.5M12 10l-9 7a1 1 0 0 0 .6 1.8h16.8A1 1 0 0 0 21 17z" />,
  expo: (
    <path d="M3 9l1.5-5h15L21 9M3 9h18v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8M10 21v-5h4v5" />
  ),
  first_aid: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
};

/** The icon alone. Decorative unless `title` is given. */
export function RoomIcon({
  icon,
  className = "size-4",
  title,
}: {
  icon: RoomIconKey;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {ROOM_ICON_PATHS[icon]}
    </svg>
  );
}

/** The room's icon with its translated name as the accessible label, or nothing. */
export function RoomKindIcon({ icon, className }: { icon: string | null | undefined; className?: string }) {
  const { t } = useI18n();
  if (!isRoomIcon(icon)) return null;
  return <RoomIcon icon={icon} className={className} title={t(`roomIcon.${icon}`)} />;
}

/** Organiser picker: a grid of icon buttons plus "none". */
export function RoomIconPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (icon: string) => void;
}) {
  const button = (selected: boolean) =>
    `flex size-11 items-center justify-center rounded-control border ${
      selected ? "border-magenta bg-magenta-tint text-magenta-700" : "border-line bg-white text-ink hover:bg-ground"
    }`;
  return (
    <div role="radiogroup" aria-label="Room icon" className="flex flex-wrap gap-1.5">
      <button
        type="button"
        role="radio"
        aria-checked={!value}
        title="No icon"
        className={`${button(!value)} text-[11px] font-semibold`}
        onClick={() => onChange("")}
      >
        None
      </button>
      {ROOM_ICONS.map((key) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          title={ROOM_ICON_NAMES[key]}
          aria-label={ROOM_ICON_NAMES[key]}
          className={button(value === key)}
          onClick={() => onChange(key)}
        >
          <RoomIcon icon={key} className="size-5" />
        </button>
      ))}
    </div>
  );
}

/** The room's icon named in English, for the organiser area; nothing without one. */
export function AdminRoomIcon({ icon, className }: { icon: string | null | undefined; className?: string }) {
  if (!isRoomIcon(icon)) return null;
  return <RoomIcon icon={icon} className={className} title={ROOM_ICON_NAMES[icon]} />;
}

/** "🍴 Food" style chip for participant screens; nothing when the room has no icon. */
export function RoomKindChip({ icon, className = "" }: { icon: string | null | undefined; className?: string }) {
  const { t } = useI18n();
  if (!isRoomIcon(icon)) return null;
  return (
    <span className={`chip inline-flex items-center gap-1 ${className}`}>
      <RoomIcon icon={icon} className="size-3.5" />
      {t(`roomIcon.${icon}`)}
    </span>
  );
}

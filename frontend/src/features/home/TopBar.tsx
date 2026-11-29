import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { useEventData } from "../schedule/eventData";

export function TopBar({ onPlum = false }: { onPlum?: boolean }) {
  const { event } = useEventData();
  return (
    <div className="flex items-center gap-3">
      <p className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-tight font-bold tracking-[0.04em] uppercase">
        {event.name}
      </p>
      <div className="md:hidden">
        <LanguageSwitcher variant={onPlum ? "on-plum" : "light"} />
      </div>
    </div>
  );
}

import { Link } from "react-router-dom";
import { ChevronRightIcon } from "../../components/icons";
import { useI18n } from "../../lib/i18n";
import { MaterialList } from "../materials/MaterialList";
import { useEventData } from "../schedule/eventData";

/** The latest slides, photos and other links. */
export function SharedFiles() {
  const { event, materials } = useEventData();
  const { t } = useI18n();
  return (
    <section className="space-y-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="section-title">{t("materials.title")}</h2>
        {materials.length > 0 && (
          <Link to={`/e/${event.slug}/materials`} className="text-link">
            {t("materials.all")} ({materials.length})
            <ChevronRightIcon className="size-4" />
          </Link>
        )}
      </header>
      {materials.length === 0 ? (
        <p className="rounded-card border border-violet-line bg-violet-tint p-3.5 text-[13px] text-muted-2">
          {t("materials.empty")}
        </p>
      ) : (
        // The newest first: that is what people come back for.
        <MaterialList materials={materials.slice(-3).reverse()} />
      )}
    </section>
  );
}

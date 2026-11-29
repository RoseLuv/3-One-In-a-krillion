import type { Session } from "../../api/types";
import { useI18n } from "../../lib/i18n";
import { useEventData } from "../schedule/eventData";

/** Where a session takes place, even when it is not linked to a known room. */
export function useRoomText() {
  const { rooms } = useEventData();
  const { t } = useI18n();
  return (session: Session) =>
    rooms.find((r) => r.id === session.room_id)?.name ??
    (session.room_label_raw || t("schedule.roomTba"));
}

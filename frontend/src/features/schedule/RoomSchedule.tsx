import type { Session } from "../../api/types";
import { EmptyState } from "../../components/ui";
import { formatDay, groupByDay } from "../../lib/time";
import { useEventData } from "./eventData";
import { SessionCard } from "./SessionCard";

/** Session cards grouped by day. */
export function RoomSchedule({ sessions, now }: { sessions: Session[]; now: Date }) {
  const { event } = useEventData();
  if (sessions.length === 0) return <EmptyState>No sessions scheduled.</EmptyState>;
  return (
    <div className="space-y-4">
      {groupByDay(sessions, event.timezone).map(([day, items]) => (
        <section key={day}>
          <h3 className="eyebrow mb-2">{formatDay(day)}</h3>
          <div className="space-y-2.5">
            {items.map((session) => (
              <SessionCard key={session.id} session={session} now={now} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

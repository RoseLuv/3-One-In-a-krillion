import type { Session } from "../../api/types";
import { EmptyState } from "../../components/ui";
import { formatDay, groupByDay } from "../../lib/time";
import { useEventData } from "./eventData";
import { SessionCard } from "./SessionCard";

export function RoomSchedule({
  sessions,
  now,
  showRoom = false,
}: {
  sessions: Session[];
  now: Date;
  /** Set when the list mixes sessions from several rooms. */
  showRoom?: boolean;
}) {
  const { event } = useEventData();
  if (sessions.length === 0) return <EmptyState>No sessions scheduled.</EmptyState>;
  return (
    <div className="space-y-4">
      {groupByDay(sessions, event.timezone).map(([day, items]) => (
        <section key={day}>
          <h3 className="mb-2 text-sm font-semibold text-slate-500">{formatDay(day)}</h3>
          <div className="space-y-2">
            {items.map((session) => (
              <SessionCard key={session.id} session={session} now={now} hideRoom={!showRoom} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

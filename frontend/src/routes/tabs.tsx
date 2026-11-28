import { Link, Navigate, useParams } from "react-router-dom";
import { useFloorPlans } from "../api/public";
import { EmptyState, ErrorNote, Loading } from "../components/ui";
import { MapView } from "../features/map/MapView";
import { RoomPanel } from "../features/rooms/RoomPanel";
import { useEventData } from "../features/schedule/eventData";

/** Without a ready plan, the room list is the primary view. */
export function EventIndex() {
  const { event } = useEventData();
  return <Navigate to={event.has_map ? "map" : "rooms"} replace />;
}

export function MapTab() {
  const { event } = useEventData();
  const plans = useFloorPlans(event.slug, event.has_map);

  if (!event.has_map || plans.data?.length === 0) {
    return <Navigate to={`/e/${event.slug}/rooms`} replace />;
  }
  if (!plans.data) {
    return plans.error ? <ErrorNote error={plans.error} /> : <Loading label="Loading map…" />;
  }
  return <MapView plans={plans.data} />;
}

export function RoomPage() {
  const { code } = useParams();
  const { event, rooms } = useEventData();
  const room = rooms.find((r) => r.code === code);
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Link to={`/e/${event.slug}/rooms`} className="text-sm text-indigo-700 hover:underline">
        ← All rooms
      </Link>
      {room ? <RoomPanel room={room} /> : <EmptyState>This room does not exist.</EmptyState>}
    </div>
  );
}

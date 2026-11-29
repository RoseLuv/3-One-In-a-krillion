import { AddFloorForm } from "./AddFloorForm";
import { FloorList } from "./FloorList";
import { RoomsEditor } from "./RoomsEditor";

export function FloorPlanStep({ eventId }: { eventId: number }) {
  return (
    <div className="space-y-3">
      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">Floor plans (optional)</h2>
          <p className="text-sm text-muted">
            Add each floor by uploading its plan (PDF, PNG or JPG), or draw it from blank. Skip
            this to run the event as a room list.
          </p>
          <p className="text-sm text-muted">
            An upload is a private reference. Participants never see it: their map shows your
            floor drawing, which you make in the next step.
          </p>
        </div>
        <FloorList eventId={eventId} />
        <AddFloorForm eventId={eventId} />
      </section>

      <RoomsEditor eventId={eventId} />
    </div>
  );
}

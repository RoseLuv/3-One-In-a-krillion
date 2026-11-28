import { useState } from "react";
import { adminRequest } from "../../api/admin";
import type { AdminFloorPlan, Drawing, Point } from "../../api/types";
import { hasContent } from "../map/drawing";
import { ErrorNote, Loading, Warnings } from "../../components/ui";
import { useAdminMutation } from "./useAdminMutation";

/** Where a room is. Its name and ID are left to the manager. */
export interface ProposedRoom {
  outline: Point[];
  confidence: number;
}

export interface AnalyzeResult {
  drawing: Drawing | null;
  rooms: ProposedRoom[];
  warnings: string[];
  job_id: number | null;
}

/**
 * "Let the AI do it": trace the floor drawing from the uploaded plan and/or propose rooms.
 * The drawing is saved (and stays editable); rooms come back as proposals to review.
 */
export function AiPlanAssist({
  eventId,
  plan,
  findRooms,
  onResult,
}: {
  eventId: number;
  plan: AdminFloorPlan;
  /** Also propose rooms (the Tag rooms step). The Floor drawing step only draws. */
  findRooms: boolean;
  /** Returns how many proposed rooms were actually added (the rest were already outlined). */
  onResult: (result: AnalyzeResult) => number | void;
}) {
  const hasDrawing = hasContent(plan.drawing);
  const [draw, setDraw] = useState(!hasDrawing);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [added, setAdded] = useState(0);

  const analyze = useAdminMutation(
    eventId,
    () =>
      adminRequest<AnalyzeResult>(`/floor-plans/${plan.id}/analyze`, {
        method: "POST",
        json: { draw, rooms: findRooms },
      }),
    (next) => {
      setResult(next);
      setAdded(onResult(next) ?? next.rooms.length);
    },
  );

  const busy = analyze.isPending;
  const nothing = !draw && !findRooms;

  return (
    <section className="space-y-2 rounded-card border border-violet-line bg-violet-tint p-3.5">
      <h3 className="text-sm font-bold">Let the AI do it</h3>
      <p className="text-xs text-muted-2">
        {findRooms
          ? "The AI reads your uploaded plan and outlines where the rooms are. You give each one its ID and name, adjust its size, then save."
          : "The floor is traced from the walls and columns on your uploaded plan. You can edit the drawing afterwards."}
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={draw} onChange={(e) => setDraw(e.target.checked)} />
        Draw the floor from the plan
        {hasDrawing && <span className="text-xs text-magenta-700">(replaces your drawing)</span>}
      </label>
      <button
        className="btn-primary w-full"
        disabled={busy || nothing}
        onClick={() => {
          if (draw && hasDrawing && !window.confirm("Replace your floor drawing with the traced one?")) return;
          analyze.mutate();
        }}
      >
        {busy ? "Working…" : findRooms ? "Find rooms with AI" : "Draw the floor with AI"}
      </button>
      {busy && (
        <Loading label={findRooms ? "Reading the plan. This takes up to a minute." : "Tracing the plan…"} />
      )}
      <ErrorNote error={analyze.error} />
      {result && !busy && (
        <p className="text-xs font-semibold text-violet-700">
          {result.drawing && `Floor drawn: ${result.drawing.walls.length} walls, ${result.drawing.columns.length} columns. `}
          {findRooms &&
            `${added} new room outline(s) added` +
              (result.rooms.length > added ? `, ${result.rooms.length - added} were already outlined` : "") +
              ". Click each new one to give it an ID and a name."}
        </p>
      )}
      {result && <Warnings items={result.warnings} />}
    </section>
  );
}

import { useRef, useState } from "react";
import { adminRequest, useAdminFloorPlans } from "../../api/admin";
import type { UploadedFloorPlan } from "../../api/types";
import { Badge, ErrorNote, Field } from "../../components/ui";
import { MAX_UPLOAD_MB } from "./PdfUpload";
import { RoomsEditor } from "./RoomsEditor";
import { useAdminMutation } from "./useAdminMutation";
import { useCreateBlankFloor } from "./useCreateBlankFloor";

export function FloorPlanStep({ eventId }: { eventId: number }) {
  const plans = useAdminFloorPlans(eventId);
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState("0");
  const [label, setLabel] = useState("");
  const [page, setPage] = useState("1");
  const tooLarge = file !== null && file.size > MAX_UPLOAD_MB * 1024 * 1024;

  const upload = useAdminMutation(
    eventId,
    (selected: File) => {
      const form = new FormData();
      form.set("file", selected);
      form.set("level", level);
      form.set("label", label);
      form.set("page", page);
      return adminRequest<UploadedFloorPlan>(`/events/${eventId}/floor-plans`, {
        method: "POST",
        form,
      });
    },
    (plan) => resetForm(plan.level),
  );
  const blank = useCreateBlankFloor(eventId, (plan) => resetForm(plan.level));
  /** Ready for the next floor up. */
  const resetForm = (addedLevel: number) => {
    setFile(null);
    if (fileInput.current) fileInput.current.value = "";
    setLevel(String(addedLevel + 1));
    setLabel("");
  };
  const remove = useAdminMutation(eventId, (id: number) =>
    adminRequest(`/floor-plans/${id}`, { method: "DELETE" }),
  );

  return (
    <div className="space-y-3">
      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">Floor plans (optional)</h2>
          <p className="text-sm text-muted">
            One plan per floor, as PDF, PNG or JPG. No plan? Start a blank floor and draw it
            yourself. Skip this to run the event as a room list.
          </p>
          <p className="text-sm text-muted">
            An upload is a private reference. Participants never see it: their map shows your
            floor drawing, which you make in the next step.
          </p>
        </div>

        <ErrorNote error={plans.error ?? remove.error} />
        <ul className="divide-y divide-line-soft">
          {plans.data?.map((plan) => (
            <li key={plan.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="flex-1 font-medium">
                Level {plan.level}
                {plan.label && ` – ${plan.label}`}
                <span className="ml-2 font-normal text-muted">
                  {plan.is_blank ? "Blank floor" : `${plan.image_w} × ${plan.image_h}px`}
                </span>
              </span>
              <Badge tone={plan.status === "ready" ? "green" : "slate"}>{plan.status}</Badge>
              <button
                className="btn-danger"
                disabled={plan.status === "building"}
                onClick={() => {
                  const message =
                    "Delete this floor plan and its room outlines? The rooms themselves are kept.";
                  if (window.confirm(message)) remove.mutate(plan.id);
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>

        <form
          className="grid items-end gap-2 sm:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (file) upload.mutate(file);
          }}
        >
          <Field label="Plan file" className="sm:col-span-4">
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="Level number">
            <input
              className="input"
              type="number"
              min={-20}
              max={200}
              required
              value={level}
              onChange={(e) => setLevel(e.target.value)}
            />
          </Field>
          <Field label="Floor label">
            <input
              className="input"
              maxLength={100}
              placeholder="Ground floor"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
          <Field label="PDF page">
            <input
              className="input"
              type="number"
              min={1}
              required
              value={page}
              onChange={(e) => setPage(e.target.value)}
            />
          </Field>
          <button className="btn-primary" disabled={!file || tooLarge || upload.isPending}>
            {upload.isPending ? "Rendering…" : "Upload plan"}
          </button>
          {/* Uses the level and label above; the file and page do not apply. */}
          <button
            type="button"
            className="btn-outline sm:col-span-4"
            disabled={level === "" || blank.isPending}
            onClick={() => blank.mutate({ level: Number(level), label })}
          >
            {blank.isPending ? "Adding…" : "Start blank floor (no upload)"}
          </button>
        </form>
        {tooLarge && <p className="text-sm text-red-700">The limit is {MAX_UPLOAD_MB} MB.</p>}
        <ErrorNote error={upload.error ?? blank.error} />
        {upload.data && upload.data.page_count > 1 && (
          <p className="text-sm text-amber-800">
            That PDF has {upload.data.page_count} pages. If the wrong one was rendered, delete the
            plan and upload again with another page number.
          </p>
        )}
      </section>

      <RoomsEditor eventId={eventId} />
    </div>
  );
}

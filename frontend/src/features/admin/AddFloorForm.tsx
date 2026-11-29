import { useRef, useState } from "react";
import { adminRequest, useAdminFloorPlans } from "../../api/admin";
import type { UploadedFloorPlan } from "../../api/types";
import { ErrorNote, Field } from "../../components/ui";
import { MAX_UPLOAD_MB } from "./PdfUpload";
import { useAdminMutation } from "./useAdminMutation";
import { useCreateBlankFloor } from "./useCreateBlankFloor";

/** The lowest level from the ground up that has no floor yet. */
function freeLevel(taken: number[]): number {
  let level = 0;
  while (taken.includes(level)) level += 1;
  return level;
}

/** Add a floor by uploading its plan or by starting with an empty canvas. */
export function AddFloorForm({ eventId }: { eventId: number }) {
  const plans = useAdminFloorPlans(eventId);
  const fileInput = useRef<HTMLInputElement>(null);
  const [typedLevel, setTypedLevel] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [page, setPage] = useState("1");
  const [tooLarge, setTooLarge] = useState(false);

  // Until the organiser types a number, offer one that is not taken.
  const suggested = freeLevel(plans.data?.map((p) => p.level) ?? []);
  const level = typedLevel ?? String(suggested);
  const chosenLevel = () => (level === "" ? suggested : Number(level));

  /** Ready for the next floor. */
  const resetForm = () => {
    setTypedLevel(null);
    setLabel("");
    setPage("1");
  };
  const upload = useAdminMutation(
    eventId,
    (file: File) => {
      const form = new FormData();
      form.set("file", file);
      form.set("level", String(chosenLevel()));
      form.set("label", label);
      form.set("page", page || "1");
      return adminRequest<UploadedFloorPlan>(`/events/${eventId}/floor-plans`, {
        method: "POST",
        form,
      });
    },
    resetForm,
  );
  const blank = useCreateBlankFloor(eventId, resetForm);
  const adding = upload.isPending || blank.isPending;

  /** Clear the messages left by the previous attempt. */
  const clearMessages = () => {
    upload.reset();
    blank.reset();
    setTooLarge(false);
  };
  /** Choosing a file uploads it straight away. */
  const chooseFile = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ""; // so the same file can be chosen again
    if (!file) return;
    clearMessages();
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) setTooLarge(true);
    else upload.mutate(file);
  };
  const startBlank = () => {
    clearMessages();
    blank.mutate({ level: chosenLevel(), label });
  };

  return (
    <>
      <h3 className="text-sm font-bold">Add a floor</h3>
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label="Level number">
          <input
            className="input"
            type="number"
            min={-20}
            max={200}
            value={level}
            onChange={(e) => setTypedLevel(e.target.value)}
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
        <Field label="PDF page (uploads only)">
          <input
            className="input"
            type="number"
            min={1}
            value={page}
            onChange={(e) => setPage(e.target.value)}
          />
        </Field>
      </div>

      {/* Two ways to add the floor. Each button does its job in one click. */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary"
          disabled={adding}
          onClick={() => fileInput.current?.click()}
        >
          {upload.isPending ? "Rendering…" : "Upload a plan"}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          className="hidden"
          onChange={(e) => chooseFile(e.target)}
        />
        <button type="button" className="btn-outline" disabled={adding} onClick={startBlank}>
          {blank.isPending ? "Adding…" : "Draw from blank"}
        </button>
      </div>

      {tooLarge && <p className="text-sm text-red-700">The limit is {MAX_UPLOAD_MB} MB.</p>}
      <ErrorNote error={upload.error ?? blank.error} />
      {upload.data && upload.data.page_count > 1 && (
        <p className="text-sm text-amber-800">
          That PDF has {upload.data.page_count} pages. If the wrong one was rendered, delete the plan
          and upload again with another page number.
        </p>
      )}
    </>
  );
}

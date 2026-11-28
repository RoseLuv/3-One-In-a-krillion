import { useState } from "react";
import { adminRequest, isActive, useExtractionJob } from "../../api/admin";
import type { AdminEvent, AIJob } from "../../api/types";
import { ErrorNote } from "../../components/ui";
import { ExtractionReview } from "./ExtractionReview";
import { JobStatusNote } from "./JobStatusNote";
import { useAdminMutation } from "./useAdminMutation";

export const MAX_UPLOAD_MB = 25;

export function PdfUpload({ event }: { event: AdminEvent }) {
  const job = useExtractionJob(event.id);
  const [file, setFile] = useState<File | null>(null);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const tooLarge = file !== null && file.size > MAX_UPLOAD_MB * 1024 * 1024;

  const upload = useAdminMutation(
    event.id,
    (selected: File) => {
      const form = new FormData();
      form.set("file", selected);
      return adminRequest<AIJob>(`/events/${event.id}/details-pdf`, { method: "POST", form });
    },
    () => setReviewing(null),
  );

  return (
    <div className="space-y-3">
      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">Event details PDF</h2>
          <p className="text-sm text-slate-500">
            The PDF is sent to AI, which drafts the details and schedule for you to check. You can
            also skip this and type everything below.
          </p>
        </div>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (file) upload.mutate(file);
          }}
        >
          <input
            type="file"
            aria-label="Event details PDF"
            accept="application/pdf,.pdf"
            className="text-sm"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button
            className="btn-primary"
            disabled={!file || tooLarge || upload.isPending || isActive(job.data)}
          >
            Upload and extract
          </button>
        </form>
        {tooLarge && <p className="text-sm text-red-700">The limit is {MAX_UPLOAD_MB} MB.</p>}
        <ErrorNote error={upload.error ?? job.error} />
        {job.data && <JobStatusNote job={job.data} running="Reading the PDF…" />}
        {job.data?.status === "succeeded" && reviewing !== job.data.id && (
          <button className="btn-secondary" onClick={() => setReviewing(job.data!.id)}>
            Review the extracted draft
          </button>
        )}
      </section>

      {job.data?.status === "succeeded" && reviewing === job.data.id && (
        <ExtractionReview
          key={job.data.id}
          event={event}
          job={job.data}
          onClose={() => setReviewing(null)}
        />
      )}
    </div>
  );
}

import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useAdminEvent } from "../../api/admin";
import { Badge, ErrorNote, Loading } from "../../components/ui";
import { BuildStep } from "./BuildStep";
import { EventForm, eventFields } from "./EventForm";
import { FloorPlanStep } from "./FloorPlanStep";
import { PdfUpload } from "./PdfUpload";
import { PublishStep } from "./PublishStep";
import { ReviewSchedule } from "./ReviewSchedule";
import { SessionsEditor } from "./SessionsEditor";
import { TagStep } from "./TagStep";

const STEPS = [
  ["details", "Details & schedule"],
  ["floor-plans", "Floor plans & rooms"],
  ["tag", "Tag rooms"],
  ["build", "Build model"],
  ["review", "Review links"],
  ["publish", "Publish"],
] as const;

type Step = (typeof STEPS)[number][0];

export function EventWizard() {
  const id = Number(useParams().id);
  const event = useAdminEvent(id);
  const [params, setParams] = useSearchParams();
  const [dirty, setDirty] = useState(false);
  const step: Step = STEPS.find(([key]) => key === params.get("step"))?.[0] ?? "details";

  if (!event.data) return event.error ? <ErrorNote error={event.error} /> : <Loading />;

  const goTo = (next: Step) => {
    if (next === step) return;
    if (dirty && !window.confirm("Discard unsaved room changes?")) return;
    setDirty(false);
    setParams({ step: next });
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">{event.data.name}</h1>
        <Badge tone={event.data.is_published ? "green" : "slate"}>
          {event.data.is_published ? "Published" : "Draft"}
        </Badge>
      </header>
      <nav aria-label="Setup steps">
        <ol className="flex flex-wrap gap-1">
          {STEPS.map(([key, label], index) => (
            <li key={key}>
              <button
                aria-current={key === step ? "step" : undefined}
                className={key === step ? "btn-primary" : "btn-secondary"}
                onClick={() => goTo(key)}
              >
                {index + 1}. {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {step === "details" && (
        <div className="space-y-3">
          <PdfUpload key={id} event={event.data} />
          {/* Remount when the saved values change, e.g. after applying a draft. */}
          <EventForm key={JSON.stringify(eventFields(event.data))} event={event.data} />
          <SessionsEditor eventId={id} />
        </div>
      )}
      {step === "floor-plans" && <FloorPlanStep eventId={id} />}
      {step === "tag" && <TagStep eventId={id} dirty={dirty} onDirtyChange={setDirty} />}
      {step === "build" && <BuildStep eventId={id} />}
      {step === "review" && <ReviewSchedule eventId={id} />}
      {step === "publish" && <PublishStep event={event.data} />}
    </div>
  );
}

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useAdminEvent } from "../../api/admin";
import { ErrorNote, Loading } from "../../components/ui";
import { BuildStep } from "./BuildStep";
import { EventForm, eventFields } from "./EventForm";
import { FloorPlanStep } from "./FloorPlanStep";
import { PdfUpload } from "./PdfUpload";
import { PublishStep } from "./PublishStep";
import { ReviewSchedule } from "./ReviewSchedule";
import { SessionsEditor } from "./SessionsEditor";
import { Stepper, STEPS, type Step } from "./Stepper";
import { TagStep } from "./TagStep";
import { mayDiscard, unsaved } from "./unsaved";

export function EventWizard() {
  const id = Number(useParams().id);
  const event = useAdminEvent(id);
  const [params, setParams] = useSearchParams();
  const [dirty, setDirty] = useState(false);
  const step: Step = STEPS.find(([key]) => key === params.get("step"))?.[0] ?? "details";

  useEffect(() => {
    unsaved.rooms = dirty;
    return () => {
      unsaved.rooms = false;
    };
  }, [dirty]);

  if (!event.data) {
    return (
      <main className="p-5">
        {event.error ? <ErrorNote error={event.error} /> : <Loading />}
      </main>
    );
  }

  const goTo = (next: Step) => {
    if (next === step || !mayDiscard()) return;
    setDirty(false);
    setParams({ step: next });
  };
  const title = STEPS.find(([key]) => key === step)![1];

  return (
    // The sidebar moves above the content on narrow screens.
    <div className="grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="border-b border-line bg-white p-3 lg:border-r lg:border-b-0">
        <Stepper event={event.data} step={step} onSelect={goTo} />
      </aside>
      <main className="w-full max-w-6xl space-y-4 px-8 py-7 max-sm:px-4">
        <header>
          <p className="eyebrow">{event.data.name}</p>
          <h1 className="screen-title">{title}</h1>
        </header>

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
      </main>
    </div>
  );
}

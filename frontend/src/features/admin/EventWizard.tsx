import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useAdminEvent } from "../../api/admin";
import { ErrorNote, Loading } from "../../components/ui";
import { BuildStep } from "./BuildStep";
import { DrawStep } from "./DrawStep";
import { EventForm, eventFields } from "./EventForm";
import { FloorPlanStep } from "./FloorPlanStep";
import { InteriorStep } from "./InteriorStep";
import { MaterialsStep } from "./MaterialsStep";
import { PdfUpload } from "./PdfUpload";
import { PublishStep } from "./PublishStep";
import { ReviewSchedule } from "./ReviewSchedule";
import { SessionsEditor } from "./SessionsEditor";
import { SpeakersEditor } from "./SpeakersEditor";
import { Stepper, STEPS, type Step } from "./Stepper";
import { stepText } from "./stepText";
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
  const stepNumber = STEPS.findIndex(([key]) => key === step) + 1;
  const { title, intro } = stepText(step, event.data.is_published);

  return (
    // The sidebar moves above the content on narrow screens.
    <div className="grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="border-b border-line bg-white p-3 lg:border-r lg:border-b-0">
        <Stepper event={event.data} step={step} onSelect={goTo} />
      </aside>
      <main key={step} className="w-full max-w-6xl animate-rise space-y-4 px-8 py-7 max-sm:px-4">
        <header className="max-w-2xl space-y-1">
          <p className="text-xs font-semibold text-magenta-700">
            Step {stepNumber} of {STEPS.length}
          </p>
          <h1 className="screen-title">{title}</h1>
          <p className="text-[13px] text-muted">{intro}</p>
        </header>

        {step === "details" && (
          <div className="space-y-3">
            <PdfUpload key={id} event={event.data} />
            {/* Remount when the saved values change, e.g. after applying a draft. */}
            <EventForm key={JSON.stringify(eventFields(event.data))} event={event.data} />
            <SessionsEditor eventId={id} />
            <SpeakersEditor eventId={id} />
          </div>
        )}
        {step === "floor-plans" && <FloorPlanStep eventId={id} />}
        {step === "draw" && (
          <DrawStep eventId={id} onDirtyChange={setDirty} onAddFloor={() => goTo("floor-plans")} />
        )}
        {step === "tag" && (
          <TagStep
            eventId={id}
            dirty={dirty}
            onDirtyChange={setDirty}
            onAddFloor={() => goTo("floor-plans")}
            onBuild={() => goTo("build")}
          />
        )}
        {step === "build" && <BuildStep eventId={id} />}
        {step === "interiors" && (
          <InteriorStep eventId={id} dirty={dirty} onDirtyChange={setDirty} />
        )}
        {step === "review" && (
          <ReviewSchedule
            event={event.data}
            onBackToTagging={() => goTo("tag")}
            onContinue={() => goTo("publish")}
          />
        )}
        {step === "materials" && <MaterialsStep eventId={id} />}
        {step === "publish" && <PublishStep event={event.data} />}
      </main>
    </div>
  );
}

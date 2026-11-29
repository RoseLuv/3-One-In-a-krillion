import type { Step } from "./Stepper";

/** Page title and introduction for each wizard step. */
export function stepText(step: Step, published: boolean): { title: string; intro: string } {
  // Once published, saved changes reach participants, so do not say otherwise.
  const draftNote = published ? "" : " Nothing reaches participants until you publish.";
  return {
    details: {
      title: "Event details and schedule",
      intro: "Add the event's details and sessions, from a PDF or by hand.",
    },
    "floor-plans": {
      title: "Floor plans and rooms",
      intro:
        "Upload a plan for each floor or start a blank one to draw. For no map, just list rooms by hand. Uploaded plans stay private to organisers.",
    },
    draw: {
      title: "Draw your floor",
      intro: `This drawing is the floor people see on maps. Draw it yourself, trace the uploaded plan, or import a drawing.${
        published ? " Saved changes reach participants right away." : ""
      }`,
    },
    tag: {
      title: "Tag rooms on the floor plan",
      intro:
        "Draw an outline around each room or stage and give it a code. Codes link the schedule to the map, so the AI can refine shapes but never adds, renames or removes rooms.",
    },
    build: {
      title: "Build the venue model",
      intro: "Turn your tagged outlines into the 2D and 3D map.",
    },
    interiors: {
      title: "Room interiors",
      intro:
        "Place the stage, seating and tables inside each room, by hand or from an AI draft. Participants see them in the 3D map.",
    },
    review: {
      title: "Review schedule links",
      intro: `Check each session's room, especially the ones marked unsure, then confirm.${draftNote}`,
    },
    materials: {
      title: "Presentations and photos",
      intro: `Share links to slides, photo albums and recordings. You can come back to add them during or after the event.${
        published ? " Saved links reach participants right away." : ""
      }`,
    },
    publish: { title: "Publish", intro: "Choose whether participants can see this event." },
  }[step];
}

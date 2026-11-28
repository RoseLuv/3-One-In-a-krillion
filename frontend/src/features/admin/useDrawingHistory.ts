import { useState } from "react";
import type { Drawing } from "../../api/types";

const LIMIT = 100;

interface History {
  past: Drawing[];
  present: Drawing;
  future: Drawing[];
}

/** The drawing being edited, with undo and redo. */
export function useDrawingHistory(initial: Drawing) {
  const [history, setHistory] = useState<History>({ past: [], present: initial, future: [] });

  return {
    drawing: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    /** One undoable change. */
    commit(next: Drawing) {
      setHistory((h) => ({
        past: [...h.past, h.present].slice(-LIMIT),
        present: next,
        future: [],
      }));
    },
    /** Show a change without recording it, for the frames of a drag. */
    preview(next: Drawing) {
      setHistory((h) => ({ ...h, present: next }));
    },
    /** Record a finished drag as one change, given the drawing from before it. */
    record(before: Drawing) {
      setHistory((h) => ({
        past: [...h.past, before].slice(-LIMIT),
        present: h.present,
        future: [],
      }));
    },
    undo() {
      setHistory((h) =>
        h.past.length === 0
          ? h
          : {
              past: h.past.slice(0, -1),
              present: h.past[h.past.length - 1],
              future: [h.present, ...h.future],
            },
      );
    },
    redo() {
      setHistory((h) =>
        h.future.length === 0
          ? h
          : {
              past: [...h.past, h.present],
              present: h.future[0],
              future: h.future.slice(1),
            },
      );
    },
  };
}

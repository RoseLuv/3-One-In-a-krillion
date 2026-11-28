export type MapMode = "2d" | "3d";

/** A segmented control for use on a plum background. */
export function MapToggle({ mode, onChange }: { mode: MapMode; onChange: (m: MapMode) => void }) {
  return (
    <div role="group" aria-label="Map view" className="flex gap-1 rounded-[14px] bg-plum-800 p-1">
      {(["2d", "3d"] as const).map((option) => (
        <button
          key={option}
          aria-pressed={mode === option}
          className={`min-h-11 min-w-14 rounded-[10px] text-sm font-bold ${
            mode === option ? "bg-white text-plum-900" : "text-white"
          }`}
          onClick={() => onChange(option)}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

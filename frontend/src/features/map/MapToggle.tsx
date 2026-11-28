export type MapMode = "2d" | "3d";

export function MapToggle({ mode, onChange }: { mode: MapMode; onChange: (m: MapMode) => void }) {
  return (
    <div role="group" aria-label="Map view" className="flex gap-1">
      {(["2d", "3d"] as const).map((option) => (
        <button
          key={option}
          aria-pressed={mode === option}
          className={mode === option ? "btn-primary" : "btn-secondary"}
          onClick={() => onChange(option)}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

// Room names over the 3D view: ordinary buttons beside the canvas, moved every frame
// to follow their rooms. drei's <Html> is not used here. It renders each label in a
// React root of its own, and labels could come up blank.
import { useFrame } from "@react-three/fiber";
import { useMemo, type RefObject } from "react";
import * as THREE from "three";
import { isRoomIcon, RoomIcon } from "../../components/roomIcons";

export interface RoomLabel {
  code: string;
  name: string;
  /** What the room is for (food, wc…), drawn before its name. */
  icon?: string;
  /** Where the label floats, in world units. */
  anchor: [number, number, number];
  selected: boolean;
  live: boolean;
}

/** Room code → its button, shared by the two components below. */
export type LabelElements = RefObject<Map<string, HTMLButtonElement>>;

/** Goes inside the canvas: puts each button where its room is on screen. */
export function LabelPlacer({
  labels,
  elements,
}: {
  labels: RoomLabel[];
  elements: LabelElements;
}) {
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    for (const { code, anchor } of labels) {
      const element = elements.current.get(code);
      if (!element) continue;
      point.set(...anchor).project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      // Past the far plane, which includes everything behind the camera.
      element.style.visibility = point.z < 1 ? "visible" : "hidden";
    }
  });
  return null;
}

/** Goes beside the canvas, in a positioned parent of the same size. */
export function RoomLabels({
  labels,
  elements,
  onSelect,
}: {
  labels: RoomLabel[];
  elements: LabelElements;
  onSelect: (code: string) => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {labels.map(({ code, name, icon, selected, live }) => (
        <button
          key={code}
          ref={(element) => {
            if (!element) return;
            elements.current.set(code, element);
            return () => {
              elements.current.delete(code);
            };
          }}
          onClick={() => onSelect(code)}
          // Hidden until the first frame has placed it.
          className={`pointer-events-auto invisible absolute top-0 left-0 inline-flex items-center gap-1 rounded-chip px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
            selected
              ? "z-10 bg-magenta text-white"
              : live
                ? "bg-pink-on-dark text-plum-900"
                : "border border-line bg-white text-ink"
          }`}
        >
          {/* Decorative: the name next to it says which room this is. */}
          {isRoomIcon(icon) && <RoomIcon icon={icon} className="size-3.5" />}
          {name}
        </button>
      ))}
    </div>
  );
}

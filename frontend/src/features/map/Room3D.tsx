import { Html, useCursor } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useState } from "react";
import * as THREE from "three";
import type { MapRoom, Point } from "../../api/types";
import { isRoomIcon, RoomIcon } from "../../components/roomIcons";
import { MAP_COLORS } from "./geometry";

const SLAB_HEIGHT = 0.08;
const WALL_THICKNESS = 0.05;

/** A vertical box along the segment a→b, in world units. */
export function WallSegment({
  a,
  b,
  base,
  height,
  thickness,
  color,
  opacity,
}: {
  a: Point;
  b: Point;
  base: number;
  height: number;
  thickness: number;
  color: string;
  opacity: number;
}) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  return (
    <mesh
      position={[(a[0] + b[0]) / 2, base + height / 2, (a[1] + b[1]) / 2]}
      rotation-y={-Math.atan2(dz, dx)}
    >
      <boxGeometry args={[Math.hypot(dx, dz), height, thickness]} />
      <meshStandardMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

interface Props {
  room: MapRoom;
  name: string;
  /** World size of the plan. */
  W: number;
  H: number;
  height: number;
  selected: boolean;
  live: boolean;
  /** The organiser's chosen colour; undefined keeps the default look. */
  color?: string;
  /** What the room is for (food, wc…), drawn before its name. */
  icon?: string;
  onSelect: (code: string) => void;
}

export function Room3D({ room, name, W, H, height, selected, live, color, icon, onSelect }: Props) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  // <Html> attaches to this element. If it mounts before the canvas has connected, it is
  // detached and re-created moments later, which can leave a label blank.
  const connected = useThree((state) => state.events.connected);

  // polygon normalized 0..1 → world units
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    room.polygon.forEach(([x, y], i) =>
      i ? s.lineTo(x * W, -y * H) : s.moveTo(x * W, -y * H),
    );
    s.closePath();
    return s;
  }, [room.polygon, W, H]);

  const corners: Point[] = room.polygon.map(([x, y]) => [x * W, y * H]);
  // Selected and live states win over the organiser's colour; it fills idle rooms.
  const slabColor = selected
    ? MAP_COLORS.selected
    : live
      ? MAP_COLORS.live
      : color ?? MAP_COLORS.idle3d;
  const [anchorX, anchorY] = room.label_anchor;

  return (
    <>
      <group
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (event.delta <= 5) onSelect(room.code); // ignore orbit drags
        }}
        onPointerOver={(event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <mesh rotation-x={-Math.PI / 2}>
          <extrudeGeometry args={[shape, { depth: SLAB_HEIGHT, bevelEnabled: false }]} />
          <meshStandardMaterial color={slabColor} transparent opacity={hovered ? 0.85 : 0.65} />
        </mesh>
        {corners.map((corner, i) => (
          <WallSegment
            key={i}
            a={corner}
            b={corners[(i + 1) % corners.length]}
            base={SLAB_HEIGHT}
            height={height}
            thickness={WALL_THICKNESS}
            color={slabColor}
            opacity={0.4}
          />
        ))}
      </group>
      {connected && (
        <Html
          position={[anchorX * W, SLAB_HEIGHT + height + 0.3, anchorY * H]}
          center
          zIndexRange={[10, 0]}
        >
          <button
            onClick={() => onSelect(room.code)}
            className={`inline-flex items-center gap-1 rounded-chip px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
              selected
                ? "bg-magenta text-white"
                : live
                  ? "bg-pink-on-dark text-plum-900"
                  : "border border-line bg-white text-ink"
            }`}
          >
            {/* Decorative: the name next to it says which room this is. */}
            {isRoomIcon(icon) && <RoomIcon icon={icon} className="size-3.5" />}
            {name}
          </button>
        </Html>
      )}
    </>
  );
}

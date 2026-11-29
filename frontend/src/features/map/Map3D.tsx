import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Drawing, MapRoom, RoomLayout, WallKind } from "../../api/types";
import { Interior3D, planPlacement } from "../interior/Interior3D";
import { roomFrame } from "../interior/layout";
import { COLUMN_SIZE, WALL_COLOR, WALL_WIDTH } from "./drawing";
import type { MapProps } from "./Map2D";
import { Room3D, SLAB_HEIGHT, WallSegment } from "./Room3D";
import { LabelPlacer, RoomLabels, type RoomLabel } from "./RoomLabels";

const WORLD_WIDTH = 20;
// Visual heights in world units. These are styling, not measurements.
const ROOM_WALL_HEIGHT = 0.5;
const BUILDING_WALL_HEIGHT = 0.9;
const DRAWN_HEIGHT: Record<WallKind, number> = {
  outer: BUILDING_WALL_HEIGHT,
  inner: 0.65,
  detail: 0.04, // stairs and railings stay flat
};

/** The organiser's drawing raised into walls and columns. */
function DrawnWalls({ drawing, W, H }: { drawing: Drawing; W: number; H: number }) {
  const column = COLUMN_SIZE * W;
  return (
    <>
      {drawing.walls.flatMap((wall, w) =>
        wall.points.slice(1).map((point, i) => (
          <WallSegment
            key={`${w}-${i}`}
            a={[wall.points[i][0] * W, wall.points[i][1] * H]}
            b={[point[0] * W, point[1] * H]}
            base={0}
            height={DRAWN_HEIGHT[wall.kind]}
            thickness={WALL_WIDTH[wall.kind] * W}
            color={WALL_COLOR[wall.kind]}
            opacity={wall.kind === "detail" ? 1 : 0.6}
          />
        )),
      )}
      {drawing.columns.map(([x, y], i) => (
        <mesh key={i} position={[x * W, BUILDING_WALL_HEIGHT / 2, y * H]}>
          <boxGeometry args={[column, BUILDING_WALL_HEIGHT, column]} />
          <meshStandardMaterial color={WALL_COLOR.outer} />
        </mesh>
      ))}
    </>
  );
}

/** Direction of the fly-in: a high three-quarter view into the room. */
const FLY_IN = new THREE.Vector3(0.3, 0.8, 0.7).normalize();

/** The slice of OrbitControls the rig needs; makeDefault puts it in state. */
type Controls = {
  target: THREE.Vector3;
  update: () => void;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
};

/** Each focus change flies the camera to the room, then back to the overview. */
function CameraRig({
  focus,
  home,
}: {
  focus: { center: [number, number, number]; distance: number } | null;
  home: { position: [number, number, number]; target: [number, number, number] };
}) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as Controls | null;
  // Once the flight lands the user owns the camera again, so orbiting around
  // the room is never fought by the rig.
  const animating = useRef(false);
  const lastFocus = useRef(focus);

  useEffect(() => {
    if (!controls) return;
    // Grabbing the scene mid-flight hands control straight to the user.
    const cancel = () => {
      animating.current = false;
    };
    controls.addEventListener("start", cancel);
    return () => controls.removeEventListener("start", cancel);
  }, [controls]);

  useFrame((_, rawDelta) => {
    if (focus !== lastFocus.current) {
      lastFocus.current = focus;
      animating.current = true;
    }
    if (!animating.current) return;
    const delta = Math.min(rawDelta, 0.05); // cap tab-switch jumps
    const target = focus
      ? new THREE.Vector3(...focus.center)
      : new THREE.Vector3(...home.target);
    const wanted = focus
      ? target.clone().add(FLY_IN.clone().multiplyScalar(focus.distance))
      : new THREE.Vector3(...home.position);
    const ease = 1 - Math.exp(-5 * delta);
    if (controls) {
      controls.target.lerp(target, ease);
      camera.position.lerp(wanted, ease);
      if (
        controls.target.distanceTo(target) < 0.02 &&
        camera.position.distanceTo(wanted) < 0.02
      ) {
        animating.current = false;
        controls.update();
      }
    } else {
      camera.position.lerp(wanted, ease);
      camera.lookAt(target);
      if (camera.position.distanceTo(wanted) < 0.02) animating.current = false;
    }
  });
  return null;
}

/**
 * A room's furniture, invisible until its room is clicked. It grows out of the
 * slab around the room's centre, so it rises in place rather than sliding in.
 */
function RoomInterior({
  room,
  layout,
  imageWidth,
  imageHeight,
  W,
  revealed,
  onExit,
}: {
  room: MapRoom;
  layout: RoomLayout;
  imageWidth: number;
  imageHeight: number;
  W: number;
  revealed: boolean;
  onExit: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  const frame = useMemo(
    () => roomFrame(room.polygon, imageWidth, imageHeight, layout.width_m),
    [room.polygon, imageWidth, imageHeight, layout.width_m],
  );
  const { origin, k } = planPlacement(frame, imageWidth, W);
  // World centre of the room's box; the pivot the reveal grows from.
  const centre: [number, number] = [
    origin[0] + (frame.width * k) / 2,
    origin[1] + (frame.depth * k) / 2,
  ];

  useFrame((_, rawDelta) => {
    const node = group.current;
    if (!node) return;
    const delta = Math.min(rawDelta, 0.05);
    // Hiding snaps shut faster than the reveal, so it never lingers half-shown.
    const next = THREE.MathUtils.damp(
      node.scale.x,
      revealed ? 1 : 0.0001,
      revealed ? 4.5 : 9,
      delta,
    );
    node.scale.setScalar(next);
    node.visible = next > 0.01;
  });

  return (
    <group ref={group} position={[centre[0], 0, centre[1]]} scale={0.0001} visible={false}>
      <group position={[-centre[0], 0, -centre[1]]}>
        <Interior3D layout={layout} frame={frame} origin={origin} k={k} base={0.08} />
      </group>
      {/* A silent plane over the furniture: tapping the room's interior leaves focus. */}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, 0.09, 0]}
        raycast={revealed ? THREE.Mesh.prototype.raycast : () => null}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (event.delta <= 5) onExit(); // ignore orbit drags
        }}
      >
        <planeGeometry args={[Math.max(frame.width * k, 0.2), Math.max(frame.depth * k, 0.2)]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

export default function Map3D({
  drawing,
  imageWidth,
  imageHeight,
  geometry,
  roomNames,
  roomColors,
  roomIcons,
  selected,
  liveCodes,
  onSelect,
  metersPerPx,
  layouts,
}: MapProps & { metersPerPx: number | null }) {
  const W = WORLD_WIDTH;
  const H = W * (imageHeight / imageWidth);
  const span = Math.max(W, H);
  const home = {
    position: [0, span * 0.8, span * 0.75] as [number, number, number],
    target: [0, 0, 0] as [number, number, number],
  };

  /** A real ceiling height is used only when both it and the plan's scale are known. */
  const roomHeight = (room: MapRoom) => {
    if (room.ceiling_height_m === null || !metersPerPx) return ROOM_WALL_HEIGHT;
    const metersPerUnit = (metersPerPx * imageWidth) / W;
    return Math.min(4, Math.max(0.1, room.ceiling_height_m / metersPerUnit));
  };

  /** Where the camera lands on focus: the room centre, sized to the room. */
  const focus = useMemo(() => {
    if (!selected) return null;
    const room = geometry.rooms.find((r) => r.code === selected);
    if (!room) return null;
    const xs = room.polygon.map(([x]) => x * W);
    const ys = room.polygon.map(([, y]) => y * H);
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const midZ = (Math.min(...ys) + Math.max(...ys)) / 2;
    const footprint = Math.max(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
      1.2,
    );
    return {
      center: [midX - W / 2, 0.4, midZ - H / 2] as [number, number, number],
      distance: Math.max(3.2, footprint * 1.8),
    };
  }, [selected, geometry, W, H]);

  const labelElements = useRef(new Map<string, HTMLButtonElement>());
  const labels: RoomLabel[] = geometry.rooms.map((room) => ({
    code: room.code,
    name: roomNames.get(room.code) ?? room.code,
    icon: roomIcons?.get(room.code),
    // Floating just above the room's walls; the plan is centred on the origin.
    anchor: [
      room.label_anchor[0] * W - W / 2,
      SLAB_HEIGHT + roomHeight(room) + 0.3,
      room.label_anchor[1] * H - H / 2,
    ],
    selected: room.code === selected,
    live: liveCodes.has(room.code),
  }));

  return (
    // isolate: the labels' stacking stays inside the map.
    <div className="relative isolate h-[65vh] overflow-hidden rounded-card border border-line">
      <Canvas
        camera={{ position: home.position, fov: 45 }}
        onPointerMissed={() => onSelect(null)}
      >
        <color attach="background" args={["#fbf7fa"]} />
        <ambientLight intensity={1.2} />
        <directionalLight position={[10, 20, 10]} intensity={1} />
        <group position={[-W / 2, 0, -H / 2]}>
          <mesh rotation-x={-Math.PI / 2} position={[W / 2, -0.03, H / 2]}>
            <planeGeometry args={[W, H]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          {geometry.rooms.map((room) => (
            <Room3D
              key={room.code}
              room={room}
              W={W}
              H={H}
              height={roomHeight(room)}
              selected={room.code === selected}
              live={liveCodes.has(room.code)}
              color={roomColors?.get(room.code)}
              onSelect={onSelect}
            />
          ))}
          {geometry.rooms.map((room) => {
            const layout = layouts?.get(room.code);
            if (!layout?.items.length) return null;
            // Furniture hides until its room is clicked, springs up in focus,
            // and shrinks away again when focus moves on.
            return (
              <RoomInterior
                key={`interior-${room.code}`}
                room={room}
                layout={layout}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                W={W}
                revealed={room.code === selected}
                onExit={() => onSelect(null)}
              />
            );
          })}
          {drawing ? (
            <DrawnWalls drawing={drawing} W={W} H={H} />
          ) : (
            // Without a drawing, fall back to any walls the model build produced.
            geometry.walls.flatMap((wall, w) =>
              wall.points.slice(1).map((point, i) => (
                <WallSegment
                  key={`${w}-${i}`}
                  a={[wall.points[i][0] * W, wall.points[i][1] * H]}
                  b={[point[0] * W, point[1] * H]}
                  base={0}
                  height={BUILDING_WALL_HEIGHT}
                  thickness={wall.thickness * W}
                  color="#5a2f63"
                  opacity={0.55}
                />
              )),
            )
          )}
          {geometry.doors.map((door, i) => (
            <mesh key={i} position={[door.position[0] * W, 0.12, door.position[1] * H]}>
              <cylinderGeometry args={[(door.width * W) / 2, (door.width * W) / 2, 0.04, 24]} />
              <meshStandardMaterial color="#6d28d9" />
            </mesh>
          ))}
        </group>
        {/* The polar limit stops the camera going under the floor. */}
        <OrbitControls
          makeDefault
          maxPolarAngle={Math.PI / 2 - 0.15}
          minDistance={3}
          maxDistance={span * 2.5}
        />
        <CameraRig focus={focus} home={home} />
        {/* After the camera's movers, so labels use this frame's view. */}
        <LabelPlacer labels={labels} elements={labelElements} />
      </Canvas>
      <RoomLabels labels={labels} elements={labelElements} onSelect={onSelect} />
    </div>
  );
}

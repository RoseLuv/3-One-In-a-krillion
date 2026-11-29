import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { Drawing, MapRoom, WallKind } from "../../api/types";
import { Interior3D, planPlacement } from "../interior/Interior3D";
import { roomFrame } from "../interior/layout";
import { COLUMN_SIZE, WALL_COLOR, WALL_WIDTH } from "./drawing";
import type { MapProps } from "./Map2D";
import { Room3D, WallSegment } from "./Room3D";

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

  /** A real ceiling height is used only when both it and the plan's scale are known. */
  const roomHeight = (room: MapRoom) => {
    if (room.ceiling_height_m === null || !metersPerPx) return ROOM_WALL_HEIGHT;
    const metersPerUnit = (metersPerPx * imageWidth) / W;
    return Math.min(4, Math.max(0.1, room.ceiling_height_m / metersPerUnit));
  };

  return (
    <div className="h-[65vh] overflow-hidden rounded-card border border-line">
      <Canvas camera={{ position: [0, span * 0.8, span * 0.75], fov: 45 }}>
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
              name={roomNames.get(room.code) ?? room.code}
              W={W}
              H={H}
              height={roomHeight(room)}
              selected={room.code === selected}
              live={liveCodes.has(room.code)}
              color={roomColors?.get(room.code)}
              icon={roomIcons?.get(room.code)}
              onSelect={onSelect}
            />
          ))}
          {geometry.rooms.map((room) => {
            const layout = layouts?.get(room.code);
            if (!layout?.items.length) return null;
            const frame = roomFrame(room.polygon, imageWidth, imageHeight, layout.width_m);
            const { origin, k } = planPlacement(frame, imageWidth, W);
            return (
              <Interior3D
                key={`interior-${room.code}`}
                layout={layout}
                frame={frame}
                origin={origin}
                k={k}
                base={0.08}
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
      </Canvas>
    </div>
  );
}

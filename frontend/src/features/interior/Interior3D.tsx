import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { LayoutItem, Point, RoomLayout } from "../../api/types";
import { blockTables, CATALOG, type Frame, seatPositions } from "./layout";

/**
 * A room's interior in 3D. Room metres map to world units as
 * world = origin + metres * k, with the plan's y axis becoming world z.
 */
interface Props {
  layout: RoomLayout;
  frame: Frame;
  origin: Point;
  k: number;
  /** World height of the room's floor. */
  base: number;
}

const SEAT = { w: 0.46, d: 0.46, seatH: 0.45, backH: 0.45, back: 0.07 };
const CHAIR_COLOR = "#c8137a";

/** Our rotation is clockwise seen from above; three.js turns counter-clockwise about +y. */
const yaw = (degrees: number) => (-degrees * Math.PI) / 180;

function Chairs({ seats, origin, k, base }: { seats: { x: number; y: number; rot: number }[]; origin: Point; k: number; base: number }) {
  const seatRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    const offset = new THREE.Vector3();
    seats.forEach((seat, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw(seat.rot));
      const centre = new THREE.Vector3(origin[0] + seat.x * k, 0, origin[1] + seat.y * k);
      m.compose(centre.clone().setY(base + SEAT.seatH * k), q, s);
      seatRef.current?.setMatrixAt(i, m);
      // The back is behind the sitter, who faces -y in the chair's own frame.
      offset.set(0, 0, ((SEAT.d - SEAT.back) / 2) * k).applyQuaternion(q);
      m.compose(centre.clone().add(offset).setY(base + (SEAT.seatH + SEAT.backH / 2) * k), q, s);
      backRef.current?.setMatrixAt(i, m);
    });
    for (const ref of [seatRef, backRef]) {
      if (!ref.current) continue;
      ref.current.count = seats.length;
      ref.current.instanceMatrix.needsUpdate = true;
    }
  }, [seats, origin, k, base]);

  if (!seats.length) return null;
  return (
    <>
      <instancedMesh key={`s${seats.length}`} ref={seatRef} args={[undefined, undefined, seats.length]}>
        <boxGeometry args={[SEAT.w * k, 0.06 * k, SEAT.d * k]} />
        <meshStandardMaterial color={CHAIR_COLOR} />
      </instancedMesh>
      <instancedMesh key={`b${seats.length}`} ref={backRef} args={[undefined, undefined, seats.length]}>
        <boxGeometry args={[SEAT.w * k, SEAT.backH * k, SEAT.back * k]} />
        <meshStandardMaterial color="#9e0c5f" />
      </instancedMesh>
    </>
  );
}

function Block({ item, origin, k, base }: { item: LayoutItem; origin: Point; k: number; base: number }) {
  const spec = CATALOG[item.kind];
  const x = origin[0] + item.x * k;
  const z = origin[1] + item.y * k;
  const rot = yaw(item.rot);

  switch (item.kind) {
    case "table_round":
    case "plant": {
      const round = item.kind === "table_round";
      return (
        <group position={[x, base, z]}>
          <mesh position={[0, (spec.h / 2) * k, 0]}>
            <cylinderGeometry args={[(item.w / 2) * k, (item.w / 2) * k * (round ? 1 : 0.6), spec.h * (round ? 0.08 : 0.4) * k, 24]} />
            <meshStandardMaterial color={round ? spec.color : "#7c5a3a"} />
          </mesh>
          {!round && (
            <mesh position={[0, spec.h * 0.75 * k, 0]}>
              <sphereGeometry args={[(item.w / 2) * k, 16, 12]} />
              <meshStandardMaterial color={spec.color} />
            </mesh>
          )}
        </group>
      );
    }
    case "screen":
      // A screen hangs on the wall: a thin, raised panel.
      return (
        <mesh position={[x, base + (1 + spec.h / 2) * k, z]} rotation-y={rot}>
          <boxGeometry args={[item.w * k, spec.h * k, Math.min(item.d, 0.12) * k]} />
          <meshStandardMaterial color={spec.color} emissive="#3b2a5e" emissiveIntensity={0.6} />
        </mesh>
      );
    case "booth":
      return (
        <group position={[x, base, z]} rotation-y={rot}>
          <mesh position={[0, 0.02 * k, 0]}>
            <boxGeometry args={[item.w * k, 0.04 * k, item.d * k]} />
            <meshStandardMaterial color="#fce4f1" />
          </mesh>
          <mesh position={[0, (spec.h / 2) * k, (-item.d / 2 + 0.05) * k]}>
            <boxGeometry args={[item.w * k, spec.h * k, 0.1 * k]} />
            <meshStandardMaterial color={spec.color} />
          </mesh>
        </group>
      );
    default:
      return (
        <mesh position={[x, base + (spec.h / 2) * k, z]} rotation-y={rot}>
          <boxGeometry args={[item.w * k, spec.h * k, item.d * k]} />
          <meshStandardMaterial color={spec.color} />
        </mesh>
      );
  }
}

export function Interior3D({ layout, frame, origin, k, base }: Props) {
  const { seats, tables } = useMemo(() => {
    const blocks = layout.items.filter((i) => i.kind === "seating");
    return {
      seats: blocks.flatMap((i) => seatPositions(i, frame)),
      tables: blocks.flatMap((i) => blockTables(i, frame)),
    };
  }, [layout, frame]);

  return (
    <group>
      <Chairs seats={seats} origin={origin} k={k} base={base} />
      {tables.map((t, i) =>
        t.round ? (
          <mesh key={i} position={[origin[0] + t.x * k, base + 0.72 * k, origin[1] + t.y * k]}>
            <cylinderGeometry args={[(t.w / 2) * k, (t.w / 2) * k, 0.06 * k, 24]} />
            <meshStandardMaterial color="#e7d7c1" />
          </mesh>
        ) : (
          <mesh
            key={i}
            position={[origin[0] + t.x * k, base + 0.72 * k, origin[1] + t.y * k]}
            rotation-y={yaw(t.rot)}
          >
            <boxGeometry args={[t.w * k, 0.06 * k, t.d * k]} />
            <meshStandardMaterial color="#e7d7c1" />
          </mesh>
        ),
      )}
      {layout.items
        .filter((i) => i.kind !== "seating")
        .map((item) => (
          <Block key={item.id} item={item} origin={origin} k={k} base={base} />
        ))}
    </group>
  );
}

/** World placement of a room's interior on a plan drawn W world units wide. */
export function planPlacement(frame: Frame, imageWidth: number, W: number): { origin: Point; k: number } {
  const worldPerPx = W / imageWidth;
  return {
    origin: [frame.originPx[0] * worldPerPx, frame.originPx[1] * worldPerPx],
    k: worldPerPx / frame.mPerPx,
  };
}

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import type { RoomLayout } from "../../api/types";
import { WallSegment } from "../map/Room3D";
import { Interior3D } from "./Interior3D";
import type { Frame } from "./layout";

/** A single room in 3D at real scale (1 world unit = 1 m), for the editor. */
export default function InteriorPreview3D({ layout, frame }: { layout: RoomLayout; frame: Frame }) {
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    frame.polygon.forEach(([x, y], i) => (i ? s.lineTo(x, -y) : s.moveTo(x, -y)));
    s.closePath();
    return s;
  }, [frame]);
  const span = Math.max(frame.width, frame.depth);
  const centre: [number, number, number] = [frame.width / 2, 0, frame.depth / 2];

  return (
    <div className="h-[62vh] overflow-hidden rounded-card border border-line">
      <Canvas camera={{ position: [frame.width / 2, span * 0.9, frame.depth + span * 0.6], fov: 45 }}>
        <color attach="background" args={["#fbf7fa"]} />
        <ambientLight intensity={1.1} />
        <directionalLight position={[10, 20, 10]} intensity={1.1} />
        <mesh rotation-x={-Math.PI / 2}>
          <shapeGeometry args={[shape]} />
          <meshStandardMaterial color="#f3e6f0" side={THREE.DoubleSide} />
        </mesh>
        {frame.polygon.map((p, i) => (
          <WallSegment
            key={i}
            a={p}
            b={frame.polygon[(i + 1) % frame.polygon.length]}
            base={0}
            height={3}
            thickness={0.15}
            color="#5a2f63"
            opacity={0.25}
          />
        ))}
        <Interior3D layout={layout} frame={frame} origin={[0, 0]} k={1} base={0} />
        <OrbitControls makeDefault target={centre} maxPolarAngle={Math.PI / 2 - 0.1} />
      </Canvas>
    </div>
  );
}

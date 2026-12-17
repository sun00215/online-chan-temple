// 地上的提示圈：走近可以交互的地方，脚下或物品旁出现一圈柔光，和动作栏上冒出的按钮对应
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { nearby } from './interact';

export function InteractMarker() {
  const g = useRef<THREE.Group>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const last = useRef(0);
  const target = useRef<{ x: number; y: number; z: number } | null>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t - last.current > 0.25) {
      last.current = t;
      const it = nearby().find((i) => Number.isFinite(i.x));
      target.current = it ? { x: it.x, y: it.y ?? 0.02, z: it.z } : null;
    }
    if (!g.current || !mat.current) return;
    const on = !!target.current;
    g.current.visible = on;
    if (on) {
      const p = target.current!;
      g.current.position.set(p.x, p.y + 0.03, p.z);
      const k = (t * 0.6) % 1;
      g.current.scale.setScalar(0.85 + k * 0.35);
      mat.current.opacity = 0.75 * (1 - k) + 0.15;
    }
  });
  return (
    <group ref={g} visible={false}>
      <mesh rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.42, 0.5, 40]} />
        <meshBasicMaterial ref={mat} color="#ffe6a8" transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

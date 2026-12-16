import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { others, useStore, now, type PlayerView, type Anim } from '../store';
import { Avatar } from './Avatar';
import { sessionPose, walkPhase } from './choreo';
import { floorY } from './plan';

export function Others() {
  useStore((s) => s.othersVersion);
  return <>{[...others.values()].map((p) => <Other key={p.id} p={p} />)}</>;
}

function Other({ p }: { p: PlayerView }) {
  const g = useRef<THREE.Group>(null);
  const walkPh = useRef(0);
  const [anim, setAnim] = useState<Anim>(p.anim);
  const [label, setLabel] = useState({ chat: '', quiet: false });
  const pos = useRef({ x: p.x, z: p.z, y: 0, ry: p.ry });

  useFrame((_, dt) => {
    const st = useStore.getState();
    const plan = st.groupPlan;
    const t = now();
    const pose = plan && p.seat >= 0 ? sessionPose(plan, p.seat, st.groupSeats, t) : null;
    let a: Anim = p.anim;
    const cur = pos.current;
    if (pose) {
      cur.x = pose.x; cur.z = pose.z; cur.ry = pose.ry; cur.y = pose.y; a = pose.anim;
      if (a === 'walk' && plan) walkPh.current = walkPhase(plan, t);
    } else {
      const k = Math.min(1, dt * 8);
      cur.x += (p.x - cur.x) * k; cur.z += (p.z - cur.z) * k;
      let d = p.ry - cur.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); cur.ry += d * k;
      cur.y += (floorY(cur.x, cur.z) - cur.y) * k;
      if (a === 'walk') walkPh.current += dt * 9;
    }
    g.current!.position.set(cur.x, cur.y, cur.z);
    g.current!.rotation.y = cur.ry;
    if (a !== anim) setAnim(a);
    const quiet = p.zone === 'chantang' || p.zone === 'hall';
    if (label.chat !== p.chat || label.quiet !== quiet) setLabel({ chat: p.chat, quiet });
  });

  return (
    <group ref={g}>
      <Avatar avatar={p.avatar} anim={anim} walkPhaseRef={walkPh} />
      {!label.quiet && (
        <Html position={[0, 2.05, 0]} center distanceFactor={10} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className="nametag">
            {label.chat && <div className="bubble">{label.chat}</div>}
            <div>{p.name}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

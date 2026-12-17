import { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { others, useStore, now, type PlayerView } from '../store';
import { Avatar, type Anim } from './Avatar';
import { sessionPose, walkPhase } from './choreo';
import { floorY } from './plan';
import { LIBAI_MS } from './Player';

export function Others() {
  useStore((s) => s.othersVersion);
  return <>{[...others.values()].map((p) => <Other key={p.id + JSON.stringify(p.avatar)} p={p} />)}</>;
}

function Other({ p }: { p: PlayerView }) {
  const g = useRef<THREE.Group>(null);
  const walkPh = useRef(0);
  const progress = useRef(0);
  const animSince = useRef({ anim: p.anim as Anim, t: performance.now() });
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
      const ox = cur.x, oz = cur.z;
      cur.x += (p.x - cur.x) * k; cur.z += (p.z - cur.z) * k;
      let d = p.ry - cur.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); cur.ry += d * k;
      const baseY = a === 'sit' || a === 'libai' ? floorY(cur.x, cur.z) + (a === 'sit' ? 0.16 : 0.15) : floorY(cur.x, cur.z);
      cur.y += (baseY - cur.y) * k;
      if (a === 'walk') walkPh.current += Math.hypot(cur.x - ox, cur.z - oz) * Math.PI * 1.15;
    }
    // 别人的跨门槛、礼佛动作，用本地计时推算进度
    if (animSince.current.anim !== a) animSince.current = { anim: a, t: performance.now() };
    const el = performance.now() - animSince.current.t;
    progress.current = a === 'step' ? Math.min(1, el / 1150) : a === 'libai' ? Math.min(0.999, el / LIBAI_MS) : 0;
    g.current!.position.set(cur.x, cur.y, cur.z);
    g.current!.rotation.y = cur.ry;
    if (a !== anim) setAnim(a);
    const quiet = p.zone === 'chantang' || p.zone === 'hall';
    if (label.chat !== p.chat || label.quiet !== quiet) setLabel({ chat: p.chat, quiet });
  });

  return (
    <group ref={g}>
      <Suspense fallback={null}><Avatar config={p.avatar} anim={anim} walkPhaseRef={walkPh} progressRef={progress} /></Suspense>
      {!label.quiet && (
        <Html position={[0, 1.95, 0]} center distanceFactor={10} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className="nametag">
            {label.chat && <div className="bubble">{label.chat}</div>}
            <div>{p.name}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

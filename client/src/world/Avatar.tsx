import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Anim, AvatarId } from '../store';

export const AVATARS: { id: AvatarId; label: string; robe: string; trim: string; hair: 'short' | 'bun' }[] = [
  { id: 'haiqing-black', label: '黑色海青', robe: '#26262a', trim: '#3a3a40', hair: 'short' },
  { id: 'haiqing-brown', label: '咖色海青', robe: '#5b4130', trim: '#6e5240', hair: 'bun' },
  { id: 'jushi-grey', label: '灰色居士服', robe: '#7c7d78', trim: '#5f605c', hair: 'short' },
  { id: 'jushi-white', label: '米色居士服', robe: '#d6cdb9', trim: '#b8ad95', hair: 'bun' },
];

const SKIN = new THREE.MeshStandardMaterial({ color: '#e0b896', roughness: 0.8 });
const HAIR = new THREE.MeshStandardMaterial({ color: '#1b1714', roughness: 0.9 });

const standGeo = new THREE.LatheGeometry([[0, 0], [0.36, 0], [0.33, 0.4], [0.27, 0.95], [0, 0.95]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
const torsoGeo = new THREE.LatheGeometry([[0, 0], [0.27, 0], [0.26, 0.3], [0.24, 0.5], [0.12, 0.58], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
const sitGeo = new THREE.LatheGeometry([[0, 0], [0.55, 0], [0.58, 0.1], [0.5, 0.22], [0.28, 0.3], [0, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
const sleeveGeo = new THREE.CylinderGeometry(0.075, 0.12, 0.52, 8);
sleeveGeo.translate(0, -0.26, 0);

/**
 * 人物：海青或居士服。动作只有站、走、合掌、问讯、坐，都是手写的程序动画，
 * 后续可以整体替换成美术做的 glTF 模型与动画。
 */
export function Avatar({ avatar, anim, walkPhaseRef }: { avatar: AvatarId; anim: Anim; walkPhaseRef?: { current: number } }) {
  const a = AVATARS.find((x) => x.id === avatar) ?? AVATARS[0];
  const robe = useMemo(() => new THREE.MeshStandardMaterial({ color: a.robe, roughness: 0.85 }), [a.robe]);
  const upper = useRef<THREE.Group>(null);
  const lArm = useRef<THREE.Group>(null);
  const rArm = useRef<THREE.Group>(null);
  const standing = useRef<THREE.Mesh>(null);
  const sitting = useRef<THREE.Mesh>(null);
  const t0 = useRef({ anim, since: 0 });

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t0.current.anim !== anim) t0.current = { anim, since: t };
    const since = t - t0.current.since;
    const up = upper.current!, la = lArm.current!, ra = rArm.current!;
    const sit = anim === 'sit';
    standing.current!.visible = !sit;
    sitting.current!.visible = sit;
    // 上半身的高度：站立时在腰部，坐下时贴近坐垫
    const baseY = sit ? 0.22 : 0.92;
    up.position.y = THREE.MathUtils.lerp(up.position.y, baseY, 0.2);
    let bow = 0, armX = 0, armZ = 0.12, bob = 0;
    if (anim === 'walk') {
      const ph = walkPhaseRef ? walkPhaseRef.current : t * 6;
      bob = Math.abs(Math.sin(ph)) * 0.03;
      armX = Math.sin(ph) * 0.25;
    } else if (anim === 'heshi' || anim === 'sit') {
      armX = -1.1; armZ = -0.45; // 合掌（坐时手放腹前）
      if (sit) { armX = -0.7; armZ = -0.35; }
    } else if (anim === 'wenxun') {
      // 问讯：合掌、弯腰、起身，约 2.4 秒
      armX = -1.1; armZ = -0.45;
      const k = Math.min(1, since / 2.4);
      bow = Math.sin(k * Math.PI) * 0.6;
    }
    up.position.y += bob;
    up.rotation.x = THREE.MathUtils.lerp(up.rotation.x, bow, 0.25);
    la.rotation.x = THREE.MathUtils.lerp(la.rotation.x, anim === 'walk' ? armX : armX, 0.2);
    ra.rotation.x = THREE.MathUtils.lerp(ra.rotation.x, anim === 'walk' ? -armX : armX, 0.2);
    la.rotation.z = THREE.MathUtils.lerp(la.rotation.z, armZ, 0.2);
    ra.rotation.z = THREE.MathUtils.lerp(ra.rotation.z, -armZ, 0.2);
  });

  return (
    <group>
      <mesh ref={standing} geometry={standGeo} material={robe} castShadow />
      <mesh ref={sitting} geometry={sitGeo} material={robe} castShadow visible={false} />
      <group ref={upper} position-y={0.92}>
        <mesh geometry={torsoGeo} material={robe} castShadow />
        <mesh position-y={0.74} material={SKIN} castShadow><sphereGeometry args={[0.15, 16, 12]} /></mesh>
        {a.hair === 'short'
          ? <mesh position={[0, 0.78, -0.01]} material={HAIR}><sphereGeometry args={[0.155, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.1]} /></mesh>
          : <group>
              <mesh position={[0, 0.78, -0.01]} material={HAIR}><sphereGeometry args={[0.158, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.1]} /></mesh>
              <mesh position={[0, 0.84, -0.14]} material={HAIR}><sphereGeometry args={[0.07, 10, 8]} /></mesh>
            </group>}
        {/* 双臂：宽大的袖子 */}
        <group ref={lArm} position={[0.25, 0.5, 0]}>
          <mesh geometry={sleeveGeo} material={robe} />
          <mesh position-y={-0.55} material={SKIN}><sphereGeometry args={[0.05, 8, 6]} /></mesh>
        </group>
        <group ref={rArm} position={[-0.25, 0.5, 0]}>
          <mesh geometry={sleeveGeo} material={robe} />
          <mesh position-y={-0.55} material={SKIN}><sphereGeometry args={[0.05, 8, 6]} /></mesh>
        </group>
      </group>
    </group>
  );
}

// 人物：卡通比例（头大身小），有骨骼层级（髋、大腿、小腿、脚、上臂、前臂、头），
// 所有动作都是程序动画：站、走、合掌、问讯、坐（跏趺）、跨门槛、礼佛（顶礼）。
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { toon } from './materials';

export type Anim = 'idle' | 'walk' | 'heshi' | 'wenxun' | 'sit' | 'step' | 'libai';
export type HairId = 'short' | 'crew' | 'bun' | 'ponytail' | 'long' | 'shaved';

export interface AvatarConfig {
  body: 'm' | 'f';
  skin: number;
  hair: HairId;
  hairColor: number;
  outfit: 'haiqing' | 'jushi' | 'kasaya';
  color: number;
  manyi: boolean;
  mala: 'none' | 'wrist' | 'neck';
  bag: boolean;
  glasses: boolean;
}

export const SKINS = ['#f6d6bd', '#eec29f', '#d9a57c', '#b57f58'];
export const HAIR_COLORS = ['#231c18', '#4a3326', '#8d8a86', '#d9d6d0'];
export const HAIRS: { id: HairId; label: string }[] = [
  { id: 'short', label: '短发' }, { id: 'crew', label: '平头' }, { id: 'bun', label: '盘发' },
  { id: 'ponytail', label: '马尾' }, { id: 'long', label: '长发' },
];
export const OUTFITS = {
  haiqing: { label: '海青', colors: [['黑', '#2c2b30'], ['咖', '#6b4a35'], ['褐', '#8a6240']] },
  jushi: { label: '居士服', colors: [['灰', '#8f918b'], ['米白', '#e4dccb'], ['浅褐', '#b69772'], ['藏青', '#3d4a63'], ['茶绿', '#7d8a64']] },
  kasaya: { label: '袈裟', colors: [['赭红', '#a0452e'], ['金黄', '#cf8f2e']] },
} as const;

export const DEFAULT_AVATAR: AvatarConfig = { body: 'm', skin: 1, hair: 'short', hairColor: 0, outfit: 'haiqing', color: 0, manyi: false, mala: 'wrist', bag: false, glasses: false };

export function parseAvatar(s: string | undefined | null): AvatarConfig {
  try {
    const v = JSON.parse(s ?? '');
    return { ...DEFAULT_AVATAR, ...v };
  } catch { return DEFAULT_AVATAR; }
}

function outfitColor(c: AvatarConfig) {
  const list = OUTFITS[c.outfit].colors;
  return list[Math.min(c.color, list.length - 1)][1];
}

const DARK = '#2a221d';

interface Rig {
  hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  thighL: THREE.Group; thighR: THREE.Group; shinL: THREE.Group; shinR: THREE.Group; footL: THREE.Group; footR: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; foreL: THREE.Group; foreR: THREE.Group;
  skirt: THREE.Group | null; eyesOpen: THREE.Group; eyesClosed: THREE.Group;
}

/** 目标姿态：每帧算出来，再平滑过渡过去 */
interface Pose {
  hipsY: number; hipsZ: number; bow: number; torsoX: number; headX: number;
  thighLX: number; thighRX: number; thighLZ: number; thighRZ: number; shinLX: number; shinRX: number; footLX: number; footRX: number;
  armLX: number; armRX: number; armLZ: number; armRZ: number; foreLX: number; foreRX: number; foreLY: number; foreRY: number;
  skirtX: number; closed: number;
}

const HIP = 0.62;

function basePose(): Pose {
  return { hipsY: HIP, hipsZ: 0, bow: 0, torsoX: 0, headX: 0, thighLX: 0, thighRX: 0, thighLZ: 0, thighRZ: 0, shinLX: 0, shinRX: 0, footLX: 0, footRX: 0,
    armLX: 0.05, armRX: 0.05, armLZ: 0.1, armRZ: -0.1, foreLX: -0.15, foreRX: -0.15, foreLY: 0, foreRY: 0, skirtX: 0, closed: 0 };
}

/** 合掌的双臂 */
function heshiArms(p: Pose) {
  p.armLX = -0.55; p.armRX = -0.55; p.armLZ = -0.32; p.armRZ = 0.32;
  p.foreLX = -1.55; p.foreRX = -1.55; p.foreLY = -0.55; p.foreRY = 0.55;
}

function sitPose(p: Pose) {
  p.hipsY = 0.16;
  p.thighLX = -1.45; p.thighRX = -1.45; p.thighLZ = 0.95; p.thighRZ = -0.95;
  p.shinLX = 2.5; p.shinRX = 2.5;
  // 定印：双手叠放腹前
  p.armLX = -0.25; p.armRX = -0.25; p.armLZ = -0.15; p.armRZ = 0.15;
  p.foreLX = -1.0; p.foreRX = -1.0; p.foreLY = -0.7; p.foreRY = 0.7;
  p.skirtX = 0; p.closed = 1;
}

export function computePose(anim: Anim, t: number, since: number, walkPhase: number, progress: number, outfit: AvatarConfig['outfit']): Pose {
  const p = basePose();
  const robe = outfit !== 'jushi';
  const amp = robe ? 0.42 : 0.55;
  switch (anim) {
    case 'idle': {
      const b = Math.sin(t * 1.6) * 0.012;
      p.hipsY += b; p.armLZ += b * 2; p.armRZ -= b * 2;
      break;
    }
    case 'walk': {
      const s = Math.sin(walkPhase), c = Math.cos(walkPhase);
      p.thighLX = s * amp; p.thighRX = -s * amp;
      p.shinLX = Math.max(0, -c) * 0.7 + 0.05; p.shinRX = Math.max(0, c) * 0.7 + 0.05;
      p.footLX = -p.thighLX * 0.3; p.footRX = -p.thighRX * 0.3;
      p.hipsY = HIP - 0.02 + Math.abs(c) * 0.025;
      p.hipsZ = s * 0.03;
      p.armLX = -s * 0.35; p.armRX = s * 0.35; p.foreLX = -0.25 - Math.max(0, -s) * 0.3; p.foreRX = -0.25 - Math.max(0, s) * 0.3;
      p.torsoX = 0.04; p.skirtX = -s * 0.08;
      break;
    }
    case 'heshi': heshiArms(p); p.closed = 0.5; break;
    case 'wenxun': {
      heshiArms(p);
      const k = Math.min(1, since / 2.4);
      p.bow = Math.sin(k * Math.PI) * 0.75;
      p.headX = p.bow * 0.3;
      break;
    }
    case 'sit': sitPose(p); break;
    case 'step': {
      // 跨门槛：先迈左脚，高抬腿跨过，再收右脚；身体随之一起一伏
      const k = THREE.MathUtils.clamp(progress, 0, 1);
      const l = Math.sin(Math.min(1, k / 0.55) * Math.PI);           // 左腿抬起
      const r = Math.sin(Math.max(0, Math.min(1, (k - 0.4) / 0.6)) * Math.PI); // 右腿抬起
      p.thighLX = -1.05 * l + 0.25 * r; p.shinLX = 1.25 * l;
      p.thighRX = -1.05 * r + 0.25 * l; p.shinRX = 1.25 * r;
      p.footLX = 0.4 * l; p.footRX = 0.4 * r;
      p.hipsY = HIP + 0.05 * Math.max(l, r);
      p.torsoX = 0.12 * Math.max(l, r);
      p.armLX = 0.35 * l - 0.3 * r; p.armRX = -0.35 * l + 0.3 * r;
      p.skirtX = -0.25 * l + 0.25 * r;
      break;
    }
    case 'libai': {
      // 顶礼三拜：合掌 → 跪 → 五体投地、双手翻掌 → 起身，三遍
      const k = (progress * 3) % 1;
      const kneel = THREE.MathUtils.smoothstep(k, 0.1, 0.3) * (1 - THREE.MathUtils.smoothstep(k, 0.75, 0.92));
      const down = THREE.MathUtils.smoothstep(k, 0.3, 0.45) * (1 - THREE.MathUtils.smoothstep(k, 0.6, 0.75));
      heshiArms(p);
      p.hipsY = HIP - 0.34 * kneel;
      p.thighLX = -0.15 * kneel + 0.0; p.thighRX = p.thighLX;
      p.shinLX = 1.6 * kneel; p.shinRX = 1.6 * kneel;
      p.bow = 0.25 * kneel + 1.0 * down;
      p.headX = 0.2 * down;
      p.armLX = THREE.MathUtils.lerp(p.armLX, -1.3, down); p.armRX = p.armLX;
      p.armLZ = THREE.MathUtils.lerp(p.armLZ, -0.05, down); p.armRZ = -p.armLZ;
      p.foreLX = THREE.MathUtils.lerp(p.foreLX, -0.2, down); p.foreRX = p.foreLX;
      p.foreLY *= 1 - down; p.foreRY *= 1 - down;
      p.closed = 1;
      break;
    }
  }
  return p;
}

const lerpPose = (rig: Rig, p: Pose, k: number) => {
  const L = THREE.MathUtils.lerp;
  rig.hips.position.y = L(rig.hips.position.y, p.hipsY, k);
  rig.hips.rotation.z = L(rig.hips.rotation.z, p.hipsZ, k);
  rig.torso.rotation.x = L(rig.torso.rotation.x, p.bow + p.torsoX, k);
  rig.head.rotation.x = L(rig.head.rotation.x, p.headX, k);
  rig.thighL.rotation.x = L(rig.thighL.rotation.x, p.thighLX, k); rig.thighR.rotation.x = L(rig.thighR.rotation.x, p.thighRX, k);
  rig.thighL.rotation.z = L(rig.thighL.rotation.z, p.thighLZ, k); rig.thighR.rotation.z = L(rig.thighR.rotation.z, p.thighRZ, k);
  rig.shinL.rotation.x = L(rig.shinL.rotation.x, p.shinLX, k); rig.shinR.rotation.x = L(rig.shinR.rotation.x, p.shinRX, k);
  rig.footL.rotation.x = L(rig.footL.rotation.x, p.footLX, k); rig.footR.rotation.x = L(rig.footR.rotation.x, p.footRX, k);
  rig.armL.rotation.x = L(rig.armL.rotation.x, p.armLX, k); rig.armR.rotation.x = L(rig.armR.rotation.x, p.armRX, k);
  rig.armL.rotation.z = L(rig.armL.rotation.z, p.armLZ, k); rig.armR.rotation.z = L(rig.armR.rotation.z, p.armRZ, k);
  rig.foreL.rotation.x = L(rig.foreL.rotation.x, p.foreLX, k); rig.foreR.rotation.x = L(rig.foreR.rotation.x, p.foreRX, k);
  rig.foreL.rotation.y = L(rig.foreL.rotation.y, p.foreLY, k); rig.foreR.rotation.y = L(rig.foreR.rotation.y, p.foreRY, k);
  if (rig.skirt) rig.skirt.rotation.x = L(rig.skirt.rotation.x, p.skirtX, k);
};

export function Avatar({ config, anim, walkPhaseRef, progressRef, frozen }: {
  config: AvatarConfig; anim: Anim; walkPhaseRef?: { current: number }; progressRef?: { current: number }; frozen?: boolean;
}) {
  const c = config;
  const robeColor = outfitColor(c);
  const mats = useMemo(() => ({
    skin: toon(SKINS[c.skin] ?? SKINS[1]),
    hair: toon(HAIR_COLORS[c.hairColor] ?? HAIR_COLORS[0]),
    robe: toon(robeColor),
    pants: toon(c.outfit === 'jushi' ? robeColor : robeColor),
    shoe: toon(c.outfit === 'kasaya' ? '#c9b48a' : '#2f2a26'),
    dark: toon(DARK),
    sock: toon('#efe9dc'),
    trim: toon(c.outfit === 'jushi' ? '#00000000' : '#00000000'),
    collar: toon(c.outfit === 'jushi' ? '#f1ebdd' : '#e9e2d2'),
    manyi: toon('#7a4b2a'),
    bead: toon('#6b3d22'),
    bag: toon('#c9b48a'),
    glass: toon('#3b3b3b'),
    kasaya: toon('#a0452e'),
    kasayaUnder: toon('#d7c39a'),
  }), [c.skin, c.hairColor, robeColor, c.outfit]);

  const f = c.body === 'f';
  const shoulder = f ? 0.17 : 0.2;
  const robe = c.outfit !== 'jushi';
  const refs = {
    hips: useRef<THREE.Group>(null!), torso: useRef<THREE.Group>(null!), head: useRef<THREE.Group>(null!),
    thighL: useRef<THREE.Group>(null!), thighR: useRef<THREE.Group>(null!), shinL: useRef<THREE.Group>(null!), shinR: useRef<THREE.Group>(null!),
    footL: useRef<THREE.Group>(null!), footR: useRef<THREE.Group>(null!), armL: useRef<THREE.Group>(null!), armR: useRef<THREE.Group>(null!),
    foreL: useRef<THREE.Group>(null!), foreR: useRef<THREE.Group>(null!), skirt: useRef<THREE.Group>(null), eyesOpen: useRef<THREE.Group>(null!), eyesClosed: useRef<THREE.Group>(null!),
  };
  const state = useRef({ anim, since: 0, first: true });

  const geos = useMemo(() => ({
    torso: new THREE.LatheGeometry([[0, 0], [f ? 0.16 : 0.17, 0], [f ? 0.15 : 0.17, 0.12], [f ? 0.17 : 0.19, 0.3], [shoulder, 0.38], [0.1, 0.44], [0, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 18),
    skirt: new THREE.LatheGeometry([[0.17, 0], [0.2, -0.2], [0.26, -0.45], [0.3, -0.56], [0, -0.56]].map(([x, y]) => new THREE.Vector2(x, y)), 18),
    jacket: new THREE.LatheGeometry([[0.2, 0.02], [0.215, -0.14], [0, -0.14]].map(([x, y]) => new THREE.Vector2(x, y)), 18),
    sleeve: (() => { const g = new THREE.CylinderGeometry(0.06, robe ? 0.105 : 0.07, 0.24, 10); g.translate(0, -0.12, 0); return g; })(),
    fore: (() => { const g = new THREE.CylinderGeometry(robe ? 0.1 : 0.065, robe ? 0.12 : 0.06, 0.2, 10); g.translate(0, -0.1, 0); return g; })(),
    thigh: (() => { const g = new THREE.CapsuleGeometry(robe ? 0.07 : 0.085, 0.2, 4, 10); g.translate(0, -0.14, 0); return g; })(),
    shin: (() => { const g = new THREE.CapsuleGeometry(robe ? 0.06 : 0.08, 0.18, 4, 10); g.translate(0, -0.13, 0); return g; })(),
    foot: (() => { const g = new THREE.CapsuleGeometry(0.05, 0.1, 4, 8); g.rotateX(Math.PI / 2); g.translate(0, -0.02, 0.04); return g; })(),
    beads: (() => { const g = new THREE.TorusGeometry(0.05, 0.014, 6, 16); return g; })(),
    neckBeads: (() => { const g = new THREE.TorusGeometry(0.16, 0.012, 6, 32); g.scale(1, 1.5, 1); return g; })(),
  }), [f, shoulder, robe]);

  useFrame(({ clock }, dt) => {
    if (frozen && !state.current.first) return;
    const t = clock.elapsedTime;
    if (state.current.anim !== anim) state.current = { anim, since: t, first: false };
    const rig: Rig = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.current])) as any;
    const p = computePose(anim, t, t - state.current.since, walkPhaseRef?.current ?? t * 7, progressRef?.current ?? 0, c.outfit);
    const k = state.current.first ? 1 : Math.min(1, dt * (anim === 'walk' || anim === 'step' ? 18 : 9));
    lerpPose(rig, p, k);
    rig.eyesOpen.visible = p.closed < 0.5;
    rig.eyesClosed.visible = p.closed >= 0.5;
    state.current.first = false;
  });

  const legMat = robe ? mats.robe : mats.pants;
  const hairStyle = c.outfit === 'kasaya' ? 'shaved' : c.hair;
  return (
    <group>
      <group ref={refs.hips} position-y={HIP}>
        {/* 腿：大腿 → 小腿 → 脚 */}
        {([['L', 0.085], ['R', -0.085]] as const).map(([s, x]) => (
          <group key={s} ref={s === 'L' ? refs.thighL : refs.thighR} position={[x, -0.02, 0]}>
            <mesh geometry={geos.thigh} material={legMat} castShadow />
            <group ref={s === 'L' ? refs.shinL : refs.shinR} position-y={-0.3}>
              <mesh geometry={geos.shin} material={legMat} castShadow />
              <mesh position-y={-0.26} material={mats.sock}><cylinderGeometry args={[0.045, 0.045, 0.05, 8]} /></mesh>
              <group ref={s === 'L' ? refs.footL : refs.footR} position-y={-0.28}>
                <mesh geometry={geos.foot} material={mats.shoe} castShadow />
              </group>
            </group>
          </group>
        ))}
        {/* 海青、袈裟的长下摆 */}
        {robe && (
          <group ref={refs.skirt}>
            <mesh geometry={geos.skirt} material={c.outfit === 'kasaya' ? mats.kasayaUnder : mats.robe} castShadow />
          </group>
        )}
        <group ref={refs.torso}>
          <mesh geometry={geos.torso} material={c.outfit === 'kasaya' ? mats.kasayaUnder : mats.robe} castShadow />
          {!robe && <mesh geometry={geos.jacket} material={mats.robe} position-y={0.02} />}
          {/* 交领 */}
          <mesh position={[0, 0.36, 0.09]} rotation={[0.5, 0, 0]} material={mats.collar}><boxGeometry args={[0.16, 0.035, 0.12]} /></mesh>
          {!robe && [0.05, 0.14, 0.23].map((y) => <mesh key={y} position={[0.03, y, 0.18]} material={mats.dark}><sphereGeometry args={[0.012, 6, 4]} /></mesh>)}
          {/* 袈裟：搭左肩、斜披 */}
          {c.outfit === 'kasaya' && <mesh position={[0, 0.2, 0]} rotation={[0, 0, 0.6]} scale={[1, 1, 0.85]} material={mats.kasaya}><torusGeometry args={[0.2, 0.08, 8, 24]} /></mesh>}
          {c.outfit === 'kasaya' && <mesh position={[0, -0.25, 0]} material={mats.kasaya}><cylinderGeometry args={[0.215, 0.27, 0.4, 18, 1, true]} /></mesh>}
          {/* 缦衣：受过五戒的居士搭在海青外，挂左肩 */}
          {c.manyi && c.outfit === 'haiqing' && (
            <group>
              <mesh position={[0, 0.12, 0]} rotation={[0, 0, 0.55]} scale={[1, 1, 0.9]} material={mats.manyi}><torusGeometry args={[0.2, 0.06, 6, 24]} /></mesh>
              <mesh position={[0.11, 0.32, 0.1]} material={mats.collar}><torusGeometry args={[0.025, 0.008, 6, 12]} /></mesh>
              <mesh position={[0, -0.2, 0.02]} scale={[1, 1, 0.85]} material={mats.manyi}><cylinderGeometry args={[0.2, 0.26, 0.3, 18, 1, true]} /></mesh>
            </group>
          )}
          {c.mala === 'neck' && <mesh geometry={geos.neckBeads} position={[0, 0.2, 0.1]} rotation-x={-0.35} material={mats.bead} />}
          {c.bag && (
            <group>
              <mesh position={[0, 0.2, 0]} rotation={[0, 0, -0.75]} scale={[1, 1, 0.95]} material={mats.bag}><torusGeometry args={[0.22, 0.012, 4, 24]} /></mesh>
              <mesh position={[-0.21, -0.08, 0.04]} rotation-y={0.3} material={mats.bag}><boxGeometry args={[0.06, 0.2, 0.18]} /></mesh>
            </group>
          )}

          {/* 双臂：上臂 → 前臂（宽袖）→ 手 */}
          {([['L', 1], ['R', -1]] as const).map(([s, sx]) => (
            <group key={s} ref={s === 'L' ? refs.armL : refs.armR} position={[sx * (shoulder + 0.02), 0.36, 0]}>
              <mesh geometry={geos.sleeve} material={c.outfit === 'kasaya' && s === 'R' ? mats.kasayaUnder : mats.robe} />
              <group ref={s === "L" ? refs.foreL : refs.foreR} position-y={-0.23} rotation-order="YXZ">
                <mesh geometry={geos.fore} material={c.outfit === 'kasaya' && s === 'R' ? mats.kasayaUnder : mats.robe} />
                <mesh position-y={-0.22} material={mats.skin}><sphereGeometry args={[0.048, 10, 8]} /></mesh>
                {c.mala === 'wrist' && s === 'L' && <mesh geometry={geos.beads} position-y={-0.17} rotation-x={Math.PI / 2} material={mats.bead} />}
              </group>
            </group>
          ))}

          {/* 头 */}
          <group ref={refs.head} position-y={0.45}>
            <mesh position-y={0.04} material={mats.skin}><cylinderGeometry args={[0.05, 0.06, 0.08, 10]} /></mesh>
            <mesh position-y={0.24} scale={[1, 1.02, 0.96]} material={mats.skin} castShadow><sphereGeometry args={[0.2, 24, 18]} /></mesh>
            {[-1, 1].map((s) => <mesh key={s} position={[s * 0.195, 0.22, 0]} scale={[0.5, 1, 0.8]} material={mats.skin}><sphereGeometry args={[0.04, 8, 6]} /></mesh>)}
            {/* 五官：眼、眉、口、腮红 */}
            <group ref={refs.eyesOpen}>
              {[-1, 1].map((s) => <mesh key={s} position={[s * 0.07, 0.24, 0.183]} scale={[1, 1.25, 0.5]} material={mats.dark}><sphereGeometry args={[0.022, 10, 8]} /></mesh>)}
            </group>
            <group ref={refs.eyesClosed} visible={false}>
              {[-1, 1].map((s) => <mesh key={s} position={[s * 0.07, 0.235, 0.186]} rotation-z={Math.PI} material={mats.dark}><torusGeometry args={[0.022, 0.006, 4, 10, Math.PI]} /></mesh>)}
            </group>
            {[-1, 1].map((s) => <mesh key={s} position={[s * 0.075, 0.295, 0.178]} rotation-z={s * -0.15} material={mats.hair}><boxGeometry args={[0.05, 0.01, 0.01]} /></mesh>)}
            <mesh position={[0, 0.17, 0.188]} rotation-z={Math.PI} material={mats.dark}><torusGeometry args={[0.018, 0.005, 4, 10, Math.PI]} /></mesh>
            {[-1, 1].map((s) => <mesh key={s} position={[s * 0.11, 0.19, 0.16]} material={toon('#eaa08f')}><sphereGeometry args={[0.022, 8, 6]} /></mesh>)}
            {c.glasses && (
              <group position={[0, 0.24, 0.19]}>
                {[-1, 1].map((s) => <mesh key={s} position={[s * 0.07, 0, 0]} material={mats.glass}><torusGeometry args={[0.038, 0.006, 4, 16]} /></mesh>)}
                <mesh material={mats.glass}><boxGeometry args={[0.06, 0.006, 0.006]} /></mesh>
              </group>
            )}
            <Hair style={hairStyle} mat={mats.hair} />
          </group>
        </group>
      </group>
    </group>
  );
}

function Hair({ style, mat }: { style: HairId; mat: THREE.Material }) {
  if (style === 'shaved') return null;
  const cap = (scale = 1.04, cut = 2.15) => (
    <mesh position={[0, 0.25, -0.01]} scale={[scale, scale, scale]} material={mat}><sphereGeometry args={[0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / cut]} /></mesh>
  );
  switch (style) {
    case 'crew': return cap(1.015, 2.4);
    case 'short': return (
      <group>{cap()}<mesh position={[0, 0.33, 0.11]} rotation-x={-0.5} scale={[1.2, 0.35, 0.6]} material={mat}><sphereGeometry args={[0.12, 12, 8]} /></mesh></group>
    );
    case 'bun': return (
      <group>{cap(1.05, 1.9)}<mesh position={[0, 0.36, -0.17]} material={mat}><sphereGeometry args={[0.085, 12, 10]} /></mesh></group>
    );
    case 'ponytail': return (
      <group>{cap(1.05, 1.9)}<mesh position={[0, 0.27, -0.2]} rotation-x={0.25} material={mat}><capsuleGeometry args={[0.045, 0.2, 4, 8]} /></mesh></group>
    );
    case 'long': return (
      <group>{cap(1.06, 1.8)}<mesh position={[0, 0.14, -0.1]} scale={[1, 1, 0.55]} material={mat}><capsuleGeometry args={[0.17, 0.22, 6, 12]} /></mesh></group>
    );
  }
  return null;
}

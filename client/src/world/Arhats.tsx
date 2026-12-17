// 大雄宝殿东西两壁的十八罗汉。
// 汉传寺院常见的十八罗汉各有标志：坐鹿、欢喜、举钵、托塔、静坐、过江、骑象、笑狮、开心、
// 探手、沉思、挖耳、布袋、芭蕉、长眉、看门、降龙、伏虎。这里按这些特征做成一尊尊不同的坐像：
// 坐在山石上，身披彩绘袈裟（内衣、外袈裟、金边），有老有少，有梵僧相（高鼻、浓眉、络腮胡）。
// 造型仍是卡通化的，细节需请法师审定；名称和次序在 ARHATS 表里，改这里即可。
import { useMemo } from 'react';
import * as THREE from 'three';
import { toon, PAL } from './materials';
import { Limb } from './Buddha';

type V3 = [number, number, number];
type Face = 'young' | 'old' | 'foreign' | 'laugh' | 'fierce' | 'calm';
type Legs = 'lotus' | 'knee' | 'pendant';
type Prop = 'deer' | 'bowlUp' | 'pagoda' | 'scroll' | 'elephant' | 'lion' | 'openChest' | 'reach' | 'chin' | 'ear' | 'sack' | 'fan' | 'brows' | 'staff' | 'dragon' | 'tiger' | 'joy' | 'dhyana';

export interface ArhatSpec { name: string; prop: Prop; face: Face; legs: Legs; skin: string; robe: string; inner: string }
/** 次序：西壁 9 尊、东壁 9 尊，各自从北往南 */
export const ARHATS: ArhatSpec[] = [
  { name: '坐鹿罗汉', prop: 'deer', face: 'calm', legs: 'pendant', skin: '#e9c49a', robe: '#a8452e', inner: '#e3b866' },
  { name: '欢喜罗汉', prop: 'joy', face: 'laugh', legs: 'knee', skin: '#efcfa6', robe: '#2f7d74', inner: '#e8d9b4' },
  { name: '举钵罗汉', prop: 'bowlUp', face: 'young', legs: 'lotus', skin: '#f0d2aa', robe: '#c7703a', inner: '#e8d9b4' },
  { name: '托塔罗汉', prop: 'pagoda', face: 'old', legs: 'pendant', skin: '#dcb38a', robe: '#3e6fa8', inner: '#e3b866' },
  { name: '静坐罗汉', prop: 'dhyana', face: 'calm', legs: 'lotus', skin: '#ecc8a0', robe: '#8e2a22', inner: '#d9a23e' },
  { name: '过江罗汉', prop: 'scroll', face: 'foreign', legs: 'knee', skin: '#c99a72', robe: '#6a7f3a', inner: '#e8d9b4' },
  { name: '骑象罗汉', prop: 'elephant', face: 'old', legs: 'pendant', skin: '#e2bd93', robe: '#b8432f', inner: '#2f7d74' },
  { name: '笑狮罗汉', prop: 'lion', face: 'laugh', legs: 'lotus', skin: '#efcfa6', robe: '#d9a23e', inner: '#8e2a22' },
  { name: '开心罗汉', prop: 'openChest', face: 'calm', legs: 'lotus', skin: '#e9c49a', robe: '#5a4a8a', inner: '#e3b866' },
  { name: '探手罗汉', prop: 'reach', face: 'laugh', legs: 'knee', skin: '#efcfa6', robe: '#c7703a', inner: '#e8d9b4' },
  { name: '沉思罗汉', prop: 'chin', face: 'old', legs: 'knee', skin: '#dcb38a', robe: '#2f6f69', inner: '#e3b866' },
  { name: '挖耳罗汉', prop: 'ear', face: 'young', legs: 'knee', skin: '#f0d2aa', robe: '#a8452e', inner: '#e8d9b4' },
  { name: '布袋罗汉', prop: 'sack', face: 'laugh', legs: 'pendant', skin: '#efcfa6', robe: '#d98a2b', inner: '#e8d9b4' },
  { name: '芭蕉罗汉', prop: 'fan', face: 'old', legs: 'lotus', skin: '#e2bd93', robe: '#3e6fa8', inner: '#e3b866' },
  { name: '长眉罗汉', prop: 'brows', face: 'old', legs: 'lotus', skin: '#e9c49a', robe: '#8e2a22', inner: '#d9a23e' },
  { name: '看门罗汉', prop: 'staff', face: 'fierce', legs: 'pendant', skin: '#c99a72', robe: '#4f5b66', inner: '#e3b866' },
  { name: '降龙罗汉', prop: 'dragon', face: 'fierce', legs: 'knee', skin: '#d6a77c', robe: '#b8432f', inner: '#e8d9b4' },
  { name: '伏虎罗汉', prop: 'tiger', face: 'foreign', legs: 'pendant', skin: '#c99a72', robe: '#6a7f3a', inner: '#e3b866' },
];

const INK = () => toon('#2a1c12');
const GOLD = () => toon(PAL.gold, { emissive: '#3a2400' });

function Tube({ pts, r, material }: { pts: V3[]; r: number; material: THREE.Material }) {
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pts.length * 8, r, 8, false), [pts, r]);
  return <mesh geometry={geo} material={material} castShadow />;
}

// 手的位置（人物自身的右手在 -x）：[右肘, 右手, 左肘, 左手]
const ARMS: Record<Prop, [V3, V3, V3, V3]> = {
  dhyana: [[-0.56, 0.72, 0.15], [-0.1, 0.56, 0.48], [0.56, 0.72, 0.15], [0.1, 0.56, 0.48]],
  joy: [[-0.7, 1.05, 0.25], [-0.62, 1.45, 0.5], [0.7, 1.05, 0.25], [0.62, 1.45, 0.5]],
  bowlUp: [[-0.6, 1.4, 0.15], [-0.3, 1.95, 0.3], [0.56, 0.72, 0.15], [0.1, 0.56, 0.48]],
  pagoda: [[-0.56, 0.78, 0.2], [-0.45, 0.6, 0.62], [0.62, 0.95, 0.2], [0.42, 1.05, 0.55]],
  scroll: [[-0.6, 0.85, 0.2], [-0.22, 0.85, 0.55], [0.6, 0.85, 0.2], [0.22, 0.85, 0.55]],
  elephant: [[-0.56, 0.78, 0.2], [-0.45, 0.6, 0.62], [0.56, 0.78, 0.2], [0.45, 0.6, 0.62]],
  lion: [[-0.56, 0.72, 0.2], [-0.2, 0.62, 0.55], [0.56, 0.72, 0.2], [0.2, 0.62, 0.55]],
  openChest: [[-0.62, 0.9, 0.2], [-0.24, 1.05, 0.42], [0.62, 0.9, 0.2], [0.24, 1.05, 0.42]],
  reach: [[-0.62, 1.55, 0.05], [-0.42, 2.05, 0.2], [0.62, 1.55, 0.05], [0.42, 2.05, 0.2]],
  chin: [[-0.5, 0.95, 0.5], [-0.08, 1.5, 0.3], [0.56, 0.78, 0.2], [0.45, 0.6, 0.62]],
  ear: [[-0.62, 1.4, 0.0], [-0.27, 1.62, 0.05], [0.56, 0.78, 0.2], [0.45, 0.6, 0.62]],
  sack: [[-0.56, 0.78, 0.2], [-0.45, 0.6, 0.62], [0.7, 0.85, 0.2], [0.85, 0.6, 0.45]],
  fan: [[-0.62, 0.9, 0.25], [-0.42, 1.15, 0.55], [0.56, 0.72, 0.15], [0.1, 0.56, 0.48]],
  brows: [[-0.56, 0.72, 0.15], [-0.1, 0.56, 0.48], [0.56, 0.72, 0.15], [0.1, 0.56, 0.48]],
  staff: [[-0.65, 0.95, 0.2], [-0.55, 1.15, 0.5], [0.56, 0.78, 0.2], [0.45, 0.6, 0.62]],
  dragon: [[-0.62, 1.45, 0.1], [-0.5, 1.9, 0.35], [0.56, 0.72, 0.2], [0.3, 0.7, 0.55]],
  tiger: [[-0.56, 0.78, 0.2], [-0.45, 0.6, 0.62], [0.7, 0.8, 0.2], [0.82, 0.45, 0.5]],
  deer: [[-0.56, 0.78, 0.2], [-0.45, 0.6, 0.62], [0.56, 0.72, 0.15], [0.1, 0.56, 0.48]],
};

function Head({ face, skin, brows }: { face: Face; skin: THREE.Material; brows: boolean }) {
  const ink = INK();
  const white = toon('#f2efe8');
  const hair = toon('#3a3a3a');
  const old = face === 'old' || brows;
  const r = 0.25;
  return (
    <group>
      <mesh scale={[0.95, 1.06, 0.98]} material={skin} castShadow><sphereGeometry args={[r, 28, 20]} /></mesh>
      {/* 剃发后的发青 */}
      <mesh position-y={0.03} scale={[0.97, 1.02, 0.99]} material={toon('#9aa0a0', { transparent: true, opacity: 0.25 })}><sphereGeometry args={[r, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          {/* 眼 */}
          {face === 'laugh' ? (
            <mesh position={[s * 0.085, 0.02, 0.23]} material={ink}><torusGeometry args={[0.035, 0.009, 4, 10, Math.PI]} /></mesh>
          ) : face === 'fierce' || face === 'foreign' ? (
            <>
              <mesh position={[s * 0.085, 0.02, 0.215]} material={white}><sphereGeometry args={[0.035, 10, 8]} /></mesh>
              <mesh position={[s * 0.085, 0.02, 0.246]} material={ink}><sphereGeometry args={[0.016, 8, 6]} /></mesh>
            </>
          ) : (
            <mesh position={[s * 0.085, 0.02, 0.232]} rotation-z={Math.PI} material={ink}><torusGeometry args={[0.032, 0.008, 4, 10, Math.PI]} /></mesh>
          )}
          {/* 眉：长眉罗汉的白眉垂到胸前 */}
          {brows ? (
            <Tube pts={[[s * 0.03, 0.08, 0.235], [s * 0.12, 0.095, 0.22], [s * 0.2, 0.04, 0.2], [s * 0.25, -0.15, 0.2], [s * 0.24, -0.38, 0.22], [s * 0.2, -0.55, 0.26]]} r={0.016} material={white} />
          ) : (
            <mesh position={[s * 0.09, face === 'fierce' ? 0.075 : 0.085, 0.228]} rotation-z={face === 'fierce' ? -s * 0.4 : face === 'laugh' ? s * 0.15 : -s * 0.1}
              material={old ? white : face === 'foreign' || face === 'fierce' ? hair : ink}>
              <boxGeometry args={[0.1, face === 'foreign' || face === 'fierce' ? 0.03 : 0.014, 0.02]} />
            </mesh>
          )}
          {/* 大耳 */}
          <mesh position={[s * 0.25, -0.04, 0]} scale={[0.34, 1, 0.55]} material={skin}><capsuleGeometry args={[0.06, face === 'foreign' ? 0.12 : 0.2, 6, 10]} /></mesh>
          {old && <mesh position={[s * 0.14, -0.08, 0.2]} rotation-z={s * 0.6} material={toon('#b08a62')}><boxGeometry args={[0.005, 0.07, 0.005]} /></mesh>}
          {face === 'foreign' && <mesh position={[s * 0.25, -0.12, 0.02]} material={GOLD()}><torusGeometry args={[0.03, 0.008, 4, 10]} /></mesh>}
        </group>
      ))}
      {/* 鼻：梵僧高鼻 */}
      <mesh position={[0, -0.03, 0.245]} scale={face === 'foreign' || face === 'fierce' ? [0.8, 1.5, 1.4] : [0.7, 1.1, 0.8]} material={skin}><sphereGeometry args={[0.035, 10, 8]} /></mesh>
      {/* 嘴 */}
      {face === 'laugh' ? (
        <mesh position={[0, -0.11, 0.222]}><circleGeometry args={[0.06, 16, Math.PI, Math.PI]} /><primitive object={toon('#8a2a1e')} attach="material" /></mesh>
      ) : face === 'fierce' ? (
        <mesh position={[0, -0.11, 0.22]} material={toon('#7a1e16')}><boxGeometry args={[0.08, 0.03, 0.02]} /></mesh>
      ) : (
        <mesh position={[0, -0.1, 0.226]} rotation-z={Math.PI} material={toon('#9a5a3a')}><torusGeometry args={[0.025, 0.007, 4, 10, Math.PI]} /></mesh>
      )}
      {old && [0, 1, 2].map((i) => <mesh key={i} position={[0, 0.13 + i * 0.03, 0.22 - i * 0.012]} material={toon('#b08a62')}><boxGeometry args={[0.11 - i * 0.02, 0.005, 0.005]} /></mesh>)}
      {/* 络腮胡（梵僧、怒相） */}
      {(face === 'foreign' || face === 'fierce') && (
        <>
          <mesh position={[0, -0.14, 0.14]} scale={[1.05, 0.75, 0.75]} material={hair}><sphereGeometry args={[0.19, 16, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.05, -0.075, 0.235]} rotation-z={s * 1.1} material={hair}><capsuleGeometry args={[0.012, 0.06, 4, 6]} /></mesh>)}
        </>
      )}
      {old && !brows && <mesh position={[0, -0.2, 0.17]} rotation-x={0.25} material={white}><coneGeometry args={[0.06, 0.16, 10]} /></mesh>}
    </group>
  );
}

function Lower({ legs, robe, inner, skin }: { legs: Legs; robe: THREE.Material; inner: THREE.Material; skin: THREE.Material }) {
  if (legs === 'lotus') return (
    <group>
      <mesh position={[0, 0.17, 0.15]} scale={[1.12, 0.32, 0.75]} material={robe} castShadow><sphereGeometry args={[0.72, 24, 12]} /></mesh>
      <Limb a={[-0.55, 0.25, 0.38]} b={[0.4, 0.29, 0.56]} r={0.13} material={inner} />
      <Limb a={[0.55, 0.29, 0.38]} b={[-0.38, 0.33, 0.6]} r={0.13} material={robe} />
      <mesh position={[0.38, 0.4, 0.58]} rotation={[0.3, -0.5, 0]} scale={[0.6, 0.25, 1]} material={skin}><sphereGeometry args={[0.12, 10, 8]} /></mesh>
    </group>
  );
  if (legs === 'knee') return (
    <group>
      <mesh position={[0, 0.16, 0.1]} scale={[1.1, 0.3, 0.7]} material={robe} castShadow><sphereGeometry args={[0.7, 24, 12]} /></mesh>
      <Limb a={[0.35, 0.22, 0.05]} b={[0.55, 0.22, 0.58]} r={0.15} material={inner} />
      <Limb a={[0.55, 0.22, 0.58]} b={[-0.1, 0.2, 0.68]} r={0.13} material={inner} />
      <Limb a={[-0.35, 0.28, 0.05]} b={[-0.48, 0.85, 0.5]} r={0.16} material={robe} />
      <Limb a={[-0.48, 0.85, 0.5]} b={[-0.45, 0.12, 0.7]} r={0.13} material={inner} />
      <mesh position={[-0.44, 0.06, 0.8]} scale={[0.7, 0.45, 1.2]} material={skin}><sphereGeometry args={[0.12, 10, 8]} /></mesh>
    </group>
  );
  // 垂足而坐：双腿垂下，脚踏山石前的小台
  return (
    <group>
      <mesh position={[0, 0.12, 0.05]} scale={[1.05, 0.25, 0.6]} material={robe}><sphereGeometry args={[0.68, 24, 12]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Limb a={[s * 0.24, 0.2, 0.0]} b={[s * 0.3, 0.2, 0.55]} r={0.15} material={robe} />
          <Limb a={[s * 0.3, 0.2, 0.55]} b={[s * 0.33, -0.48, 0.62]} r={0.12} material={inner} />
          <mesh position={[s * 0.33, -0.55, 0.72]} scale={[0.75, 0.45, 1.3]} material={toon('#3a2a20')}><sphereGeometry args={[0.11, 10, 8]} /></mesh>
        </group>
      ))}
      {/* 下裙垂到小腿 */}
      <mesh position={[0, -0.1, 0.58]} material={toon((robe as THREE.MeshToonMaterial).color.getStyle(), { side: THREE.DoubleSide })}><cylinderGeometry args={[0.42, 0.5, 0.55, 18, 1, true, -1.2, 2.4]} /></mesh>
    </group>
  );
}

function PropMesh({ prop, arms }: { prop: Prop; arms: [V3, V3, V3, V3] }) {
  const [, rh, , lh] = arms;
  const gold = GOLD();
  const wood = toon('#7a4a2a');
  switch (prop) {
    case 'bowlUp':
      return <mesh position={[rh[0], rh[1] + 0.1, rh[2]]} material={toon('#3a2f28')}><sphereGeometry args={[0.15, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /></mesh>;
    case 'pagoda':
      return (
        <group position={[lh[0], lh[1] + 0.06, lh[2]]}>
          {[0, 1, 2, 3].map((i) => (
            <group key={i} position-y={i * 0.13}>
              <mesh position-y={0.04} material={gold}><boxGeometry args={[0.18 - i * 0.03, 0.08, 0.18 - i * 0.03]} /></mesh>
              <mesh position-y={0.1} rotation-y={Math.PI / 4} material={toon('#8e2a22')}><coneGeometry args={[0.17 - i * 0.03, 0.05, 4]} /></mesh>
            </group>
          ))}
          <mesh position-y={0.62} material={gold}><coneGeometry args={[0.025, 0.14, 6]} /></mesh>
        </group>
      );
    case 'scroll':
      return (
        <group position={[0, 0.86, 0.6]} rotation-z={Math.PI / 2}>
          <mesh material={toon('#efe2c0')}><cylinderGeometry args={[0.05, 0.05, 0.5, 12]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position-y={s * 0.27} material={wood}><cylinderGeometry args={[0.03, 0.03, 0.06, 8]} /></mesh>)}
        </group>
      );
    case 'openChest':
      // 开心罗汉：拉开衣襟，胸中现佛面（以示“佛在心中”）
      return (
        <group position={[0, 1.0, 0.43]}>
          <mesh material={toon('#f0d2aa')}><circleGeometry args={[0.15, 20]} /></mesh>
          <mesh position-z={0.005} material={GOLD()}><circleGeometry args={[0.1, 20]} /></mesh>
          <mesh position={[0, 0.01, 0.01]} material={toon('#5a3a12')}><torusGeometry args={[0.03, 0.006, 4, 10, Math.PI]} /></mesh>
        </group>
      );
    case 'ear':
      return <mesh position={[rh[0] + 0.02, rh[1], rh[2]]} rotation-z={0.6} material={wood}><cylinderGeometry args={[0.008, 0.008, 0.14, 4]} /></mesh>;
    case 'sack':
      return <mesh position={[lh[0] + 0.15, lh[1] - 0.25, lh[2]]} material={toon('#eadcb8')} castShadow><sphereGeometry args={[0.3, 16, 12]} /></mesh>;
    case 'fan':
      return (
        <group position={rh} rotation={[0.2, 0, 0.5]}>
          <mesh position-y={-0.08} material={wood}><cylinderGeometry args={[0.015, 0.015, 0.2, 6]} /></mesh>
          <mesh position-y={0.2} scale={[0.6, 1, 0.08]} material={toon('#6aa057')}><sphereGeometry args={[0.24, 14, 10]} /></mesh>
          <mesh position-y={0.2} material={toon('#4f7a4f')}><boxGeometry args={[0.01, 0.46, 0.03]} /></mesh>
        </group>
      );
    case 'staff':
      return (
        <group position={[rh[0], 0, rh[2]]}>
          <mesh position-y={0.75} material={wood}><cylinderGeometry args={[0.022, 0.022, 2.1, 6]} /></mesh>
          {/* 锡杖头 */}
          <mesh position-y={1.85} material={gold}><torusGeometry args={[0.1, 0.012, 6, 16]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.1, 1.8, 0]} material={gold}><torusGeometry args={[0.03, 0.006, 4, 10]} /></mesh>)}
        </group>
      );
    case 'dragon': {
      const pts: V3[] = [];
      for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push([-0.75 + Math.sin(t * 7) * 0.18, 0.4 + t * 1.8, -0.3 + Math.cos(t * 7) * 0.2 + t * 0.4]); }
      const h = pts[pts.length - 1];
      const m = toon('#3f8f5e');
      return (
        <group>
          <Tube pts={pts} r={0.05} material={m} />
          <mesh position={[h[0], h[1] + 0.04, h[2] + 0.06]} scale={[0.9, 0.75, 1.5]} material={m}><sphereGeometry args={[0.09, 12, 8]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[h[0] + s * 0.05, h[1] + 0.14, h[2]]} rotation-x={-0.6} material={gold}><coneGeometry args={[0.015, 0.1, 4]} /></mesh>)}
          <mesh position={[rh[0] + 0.05, rh[1] + 0.12, rh[2]]}><sphereGeometry args={[0.07, 12, 10]} /><meshBasicMaterial color="#fff4cf" toneMapped={false} /></mesh>
        </group>
      );
    }
    case 'joy':
      return null;
    default:
      return null;
  }
}

/** 罗汉身旁的动物（放在山石前方） */
function Animal({ prop }: { prop: Prop }) {
  if (prop === 'deer') {
    const m = toon('#b97a45'), w = toon('#f2e6cf');
    return (
      <group position={[0.75, -0.68, 0.35]} rotation-y={-0.6} scale={0.85}>
        <mesh position-y={0.55} scale={[1, 0.7, 0.55]} material={m}><sphereGeometry args={[0.3, 14, 10]} /></mesh>
        {[[-0.15, -0.1], [0.15, -0.1], [-0.15, 0.1], [0.15, 0.1]].map(([x, z], i) => <mesh key={i} position={[x, 0.22, z]} material={m}><cylinderGeometry args={[0.03, 0.025, 0.45, 6]} /></mesh>)}
        <mesh position={[0.3, 0.85, 0]} material={m}><sphereGeometry args={[0.12, 12, 10]} /></mesh>
        <Limb a={[0.2, 0.62, 0]} b={[0.3, 0.82, 0]} r={0.07} material={m} />
        {[-1, 1].map((s) => <Limb key={s} a={[0.28, 0.95, s * 0.05]} b={[0.22, 1.15, s * 0.15]} r={0.015} material={toon('#6b4a35')} />)}
        {[0, 1, 2].map((i) => <mesh key={i} position={[-0.05 + i * 0.12, 0.66, 0.16]} material={w}><sphereGeometry args={[0.03, 6, 4]} /></mesh>)}
      </group>
    );
  }
  if (prop === 'elephant') {
    const m = toon('#e8e4dc');
    return (
      <group position={[0.7, -0.68, 0.4]} rotation-y={-0.5} scale={0.7}>
        <mesh position-y={0.55} scale={[1.2, 0.8, 0.8]} material={m}><sphereGeometry args={[0.36, 16, 12]} /></mesh>
        {[[-0.22, -0.15], [0.22, -0.15], [-0.22, 0.15], [0.22, 0.15]].map(([x, z], i) => <mesh key={i} position={[x, 0.18, z]} material={m}><cylinderGeometry args={[0.08, 0.09, 0.36, 8]} /></mesh>)}
        <mesh position={[0.45, 0.65, 0]} material={m}><sphereGeometry args={[0.2, 14, 10]} /></mesh>
        <Limb a={[0.6, 0.6, 0]} b={[0.68, 0.25, 0]} r={0.05} material={m} />
        {[-1, 1].map((s) => <mesh key={s} position={[0.42, 0.68, s * 0.2]} scale={[0.3, 1, 1]} material={m}><sphereGeometry args={[0.14, 10, 8]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={'t' + s} position={[0.6, 0.48, s * 0.07]} rotation-z={-1.2} material={toon('#fffaf0')}><coneGeometry args={[0.025, 0.16, 6]} /></mesh>)}
        <mesh position={[0, 0.82, 0]} material={toon('#b8432f')}><boxGeometry args={[0.4, 0.05, 0.6]} /></mesh>
      </group>
    );
  }
  if (prop === 'lion') {
    const m = toon('#e3a83c'), mane = toon('#c7703a');
    return (
      <group position={[0, 0.5, 0.55]} scale={0.55}>
        <mesh position-y={0.2} scale={[1, 0.8, 0.8]} material={m}><sphereGeometry args={[0.25, 14, 10]} /></mesh>
        <mesh position={[0, 0.45, 0.12]} material={mane}><sphereGeometry args={[0.2, 14, 10]} /></mesh>
        <mesh position={[0, 0.45, 0.25]} material={m}><sphereGeometry args={[0.12, 12, 10]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.05, 0.48, 0.36]} material={INK()}><sphereGeometry args={[0.018, 6, 4]} /></mesh>)}
      </group>
    );
  }
  if (prop === 'tiger') {
    const m = toon('#e08a3a'), st = toon('#2a1c12'), w = toon('#f6efe0');
    return (
      <group position={[0.85, -0.68, 0.45]} rotation-y={-0.9} scale={0.8}>
        <mesh position-y={0.3} scale={[1.5, 0.6, 0.65]} material={m}><sphereGeometry args={[0.3, 16, 10]} /></mesh>
        {[-0.25, -0.05, 0.15].map((x) => <mesh key={x} position={[x, 0.42, 0]} scale={[0.2, 1, 1.05]} material={st}><sphereGeometry args={[0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>)}
        <mesh position={[0.5, 0.4, 0]} material={m}><sphereGeometry args={[0.18, 14, 10]} /></mesh>
        <mesh position={[0.64, 0.36, 0]} scale={[0.7, 0.6, 0.9]} material={w}><sphereGeometry args={[0.1, 10, 8]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[0.48, 0.56, s * 0.1]} material={m}><sphereGeometry args={[0.05, 8, 6]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={'e' + s} position={[0.63, 0.45, s * 0.07]} material={toon('#e8d85a')}><sphereGeometry args={[0.022, 6, 4]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={'p' + s} position={[0.55, 0.06, s * 0.12]} scale={[1.4, 0.6, 1]} material={m}><sphereGeometry args={[0.08, 8, 6]} /></mesh>)}
        <Tube pts={[[-0.42, 0.3, 0], [-0.6, 0.15, 0.1], [-0.6, 0.05, 0.3], [-0.4, 0.04, 0.4]]} r={0.035} material={m} />
      </group>
    );
  }
  return null;
}

export function Arhat({ spec, position, rotationY = 0, scale = 1 }: { spec: ArhatSpec; position: V3; rotationY?: number; scale?: number }) {
  const skin = toon(spec.skin), robe = toon(spec.robe), inner = toon(spec.inner), edge = GOLD();
  const torso = useMemo(() => new THREE.LatheGeometry([[0, 0], [0.4, 0], [0.38, 0.2], [0.42, 0.5], [0.5, 0.76], [0.47, 0.9], [0.3, 0.98], [0.12, 1.02], [0, 1.03]].map(([x, y]) => new THREE.Vector2(x, y)), 26), []);
  const arms = ARMS[spec.prop];
  const [re, rh, le, lh] = arms;
  const sh = 1.3;
  const stout = spec.prop === 'sack' || spec.face === 'laugh';
  // 右臂多半袒露（偏袒右肩），左臂裹在袈裟里
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      <Lower legs={spec.legs} robe={robe} inner={inner} skin={skin} />
      <mesh geometry={torso} position-y={0.28} scale={stout ? [1.12, 0.96, 1.15] : [1, 1, 1]} material={inner} castShadow />
      {spec.prop === 'openChest' ? (
        // 衣襟拉开：只有两侧和背后有袈裟
        <mesh geometry={torso} position-y={0.28} scale={[1.05, 0.98, 1.05]} material={toon(spec.robe, { side: THREE.DoubleSide })}>
        </mesh>
      ) : (
        <mesh position={[0, 0.82, 0]} rotation={[0, 0, 0.5]} scale={stout ? [1.1, 1.1, 1.0] : [1, 1, 0.88]} material={robe}><torusGeometry args={[0.43, 0.2, 10, 28]} /></mesh>
      )}
      <mesh position={[0, 0.82, 0]} rotation={[0, 0, 0.5]} scale={stout ? [1.13, 1.13, 1.03] : [1.03, 1.03, 0.9]} material={edge}><torusGeometry args={[0.43, 0.045, 6, 28, Math.PI * 0.9]} /></mesh>
      <mesh position={[0.4, sh - 0.04, 0]} material={robe}><sphereGeometry args={[0.2, 14, 10]} /></mesh>
      <mesh position={[0.28, 1.1, 0.36]} material={edge}><torusGeometry args={[0.035, 0.01, 6, 10]} /></mesh>
      {/* 手臂 */}
      <Limb a={[-0.46, sh - 0.04, 0]} b={re} r={0.11} material={spec.prop === 'openChest' ? robe : skin} />
      <Limb a={re} b={rh} r={0.09} material={skin} />
      <mesh position={rh} material={skin}><sphereGeometry args={[0.085, 12, 10]} /></mesh>
      <Limb a={[0.46, sh - 0.04, 0]} b={le} r={0.13} material={robe} />
      <Limb a={le} b={lh} r={0.1} material={robe} />
      <mesh position={lh} material={skin}><sphereGeometry args={[0.08, 12, 10]} /></mesh>
      <PropMesh prop={spec.prop} arms={arms} />
      <Animal prop={spec.prop} />
      {/* 颈与头 */}
      <mesh position-y={sh + 0.02} material={skin}><cylinderGeometry args={[0.12, 0.14, 0.16, 14]} /></mesh>
      <group position={[0, sh + 0.32, spec.prop === 'chin' ? 0.08 : 0.02]} rotation={[spec.prop === 'reach' || spec.prop === 'dragon' ? -0.25 : spec.prop === 'chin' ? 0.15 : 0, spec.prop === 'ear' ? -0.25 : 0, spec.prop === 'ear' ? 0.2 : 0]}>
        <Head face={spec.face} skin={skin} brows={spec.prop === 'brows'} />
      </group>
    </group>
  );
}

/** 一壁九尊：通长的红色石台，每尊坐在山石上，前沿有金色题名牌 */
export function ArhatRow({ side, x, z0, z1, y, specs, lowDetail }: { side: -1 | 1; x: number; z0: number; z1: number; y: number; specs: ArhatSpec[]; lowDetail: boolean }) {
  const len = z1 - z0, n = specs.length;
  const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
  const rock = toon('#9c8f7a'), rock2 = toon('#b3a690');
  const platH = 0.95;
  return (
    <group>
      <mesh position={[x, y + platH / 2, (z0 + z1) / 2]} material={toon('#8e2a22')} castShadow receiveShadow><boxGeometry args={[1.9, platH, len + 0.6]} /></mesh>
      <mesh position={[x, y + platH + 0.03, (z0 + z1) / 2]} material={toon(PAL.gold, { emissive: '#3a2400' })}><boxGeometry args={[1.96, 0.06, len + 0.66]} /></mesh>
      <mesh position={[x - side * 0.952, y + platH * 0.55, (z0 + z1) / 2]} rotation-y={ry} material={toon(PAL.teal)}><planeGeometry args={[len + 0.3, platH * 0.45]} /></mesh>
      {specs.map((sp, i) => {
        const z = z0 + (i + 0.5) * (len / n);
        if (lowDetail) return <mesh key={i} position={[x, y + platH + 0.6, z]} material={toon(sp.robe)}><capsuleGeometry args={[0.22, 0.5, 4, 8]} /></mesh>;
        return (
          <group key={i}>
            <mesh position={[x + side * 0.15, y + platH + 0.2, z]} rotation-y={i} scale={[1.05, 0.5, 0.95]} material={i % 2 ? rock : rock2}><dodecahedronGeometry args={[0.55, 0]} /></mesh>
            <Arhat spec={sp} position={[x + side * 0.1, y + platH + 0.42, z]} rotationY={ry} scale={0.62} />
          </group>
        );
      })}
    </group>
  );
}

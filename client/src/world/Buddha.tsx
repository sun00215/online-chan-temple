// 大雄宝殿主尊：释迦牟尼佛成道相（卡通化，但保留汉传造像的主要特征）。
// 须弥座 → 覆莲、仰莲 → 悬裳 → 结跏趺坐、偏袒右肩、左手定印、右手触地印 →
// 青色螺发、肉髻与髻珠、白毫、垂肩长耳、颈有三道 → 头光与舟形火焰身光。
// 造像细节仍需法师审定；若寺院习惯说法印或三世佛，改这里即可。
import { useMemo } from 'react';
import * as THREE from 'three';
import { toon, PAL } from './materials';

const SKIN = () => toon(PAL.gold, { emissive: '#3a2400' });
// 彩绘袈裟：朱红袈裟、金边，内着青绿僧祇支（汉传金身佛像常见的设色）
const ROBE = () => toon('#b23c2c', { emissive: '#1a0400' });
const ROBE_EDGE = () => toon(PAL.gold, { emissive: '#3a2400' });
const INNER = () => toon('#2f7d74');
const HAIR = () => toon('#34508a');
const LINE = () => toon('#5a3a12');

/** 在两点之间放一根胶囊（手臂、腿用） */
export function Limb({ a, b, r, material }: { a: [number, number, number]; b: [number, number, number]; r: number; material: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { pos: va.clone().add(vb).multiplyScalar(0.5), quat, len };
  }, [a, b]);
  return <mesh position={pos} quaternion={quat} material={material} castShadow><capsuleGeometry args={[r, Math.max(0.01, len - r), 6, 12]} /></mesh>;
}

function Tube({ pts, r, material }: { pts: [number, number, number][]; r: number; material: THREE.Material }) {
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 32, r, 6, false), [pts, r]);
  return <mesh geometry={geo} material={material} />;
}

function fibonacciCap(n: number, maxPolar: number) {
  const pts: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * (1 - Math.cos(maxPolar));
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    pts.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
  }
  return pts;
}

function Curls({ radius, center, n, maxPolar, size, skipFace = true }: { radius: number; center: [number, number, number]; n: number; maxPolar: number; size: number; skipFace?: boolean }) {
  const mesh = useMemo(() => {
    const pts = fibonacciCap(n, maxPolar).filter((p) => !skipFace || !(p.z > 0.55 && p.y < 0.55));
    const geo = new THREE.SphereGeometry(size, 8, 6);
    const m = new THREE.InstancedMesh(geo, HAIR(), pts.length);
    const mat = new THREE.Matrix4();
    pts.forEach((p, i) => { mat.makeTranslation(center[0] + p.x * radius, center[1] + p.y * radius, center[2] + p.z * radius); m.setMatrixAt(i, mat); });
    m.instanceMatrix.needsUpdate = true;
    return m;
  }, [radius, center, n, maxPolar, size, skipFace]);
  return <primitive object={mesh} />;
}

function Petals({ count, radius, y, tilt, len, width, material, phase = 0 }: { count: number; radius: number; y: number; tilt: number; len: number; width: number; material: THREE.Material; phase?: number }) {
  const mesh = useMemo(() => {
    // 花瓣：压扁的半球，尖端朝外
    const geo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    geo.scale(width, len, 0.12);
    const m = new THREE.InstancedMesh(geo, material, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + phase;
      o.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius);
      o.rotation.set(0, 0, 0);
      o.rotateY(a);
      o.rotateX(tilt);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    return m;
  }, [count, radius, y, tilt, len, width, material, phase]);
  return <primitive object={mesh} />;
}

/** 舟形火焰背光的外形 */
function mandorlaShape(w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(w * 0.62, 0, w * 0.62, h * 0.55, w * 0.42, h * 0.75);
  s.bezierCurveTo(w * 0.25, h * 0.9, w * 0.08, h * 0.92, 0, h);
  s.bezierCurveTo(-w * 0.08, h * 0.92, -w * 0.25, h * 0.9, -w * 0.42, h * 0.75);
  s.bezierCurveTo(-w * 0.62, h * 0.55, -w * 0.62, 0, 0, 0);
  return s;
}

export function Buddha({ position = [0, 0, 0] as [number, number, number], scale = 1 }) {
  const skin = SKIN(), robe = ROBE(), edge = ROBE_EDGE(), line = LINE();
  const robeDS = useMemo(() => toon('#b23c2c', { emissive: '#1a0400', side: THREE.DoubleSide }), []);
  // 身躯轮廓用样条插值，避免一节一节的台阶感
  const prof = useMemo(() => new THREE.SplineCurve([[0, 0], [0.46, 0.01], [0.45, 0.22], [0.5, 0.5], [0.57, 0.76], [0.55, 0.9], [0.4, 0.99], [0.16, 1.04], [0, 1.05]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40), []);
  const torso = useMemo(() => new THREE.LatheGeometry(prof, 40), [prof]);
  const innerBand = useMemo(() => new THREE.LatheGeometry(prof.filter((p) => p.y < 0.66).map((p) => new THREE.Vector2(p.x * 1.025, p.y)), 40), [prof]);
  // 袈裟壳：盖住左侧与后背，只留右前方（右肩、右胸）
  const kasaya = useMemo(() => new THREE.LatheGeometry(prof.filter((p) => p.y > 0.02).map((p) => new THREE.Vector2(p.x * 1.05 + 0.005, p.y)), 40, 0.15, Math.PI * 1.5 - 0.35), [prof]);
  const mandorla = useMemo(() => new THREE.ExtrudeGeometry(mandorlaShape(3.2, 4.4), { depth: 0.06, bevelEnabled: false, curveSegments: 24 }), []);
  const mandorlaIn = useMemo(() => new THREE.ExtrudeGeometry(mandorlaShape(2.6, 3.7), { depth: 0.06, bevelEnabled: false, curveSegments: 24 }), []);
  const eyeArc = useMemo(() => new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI), []);
  const browArc = useMemo(() => new THREE.TorusGeometry(0.075, 0.01, 6, 14, Math.PI * 0.8), []);

  // 坐标约定：y=0 为莲台面，正面朝 +z
  const sh = 1.42; // 肩高
  return (
    <group position={position} scale={scale}>
      {/* 背光：身光（舟形，外圈火焰金、内圈朱红与青绿）+ 头光 */}
      <group position={[0, -0.2, -0.75]}>
        <mesh geometry={mandorla} material={toon(PAL.goldDeep, { emissive: '#2a1600', side: THREE.DoubleSide })} />
        <mesh geometry={mandorlaIn} position={[0, 0.25, 0.04]} material={toon('#b8432f', { side: THREE.DoubleSide })} />
        <mesh position={[0, 1.55, 0.09]}><circleGeometry args={[0.95, 40]} /><primitive object={toon(PAL.teal, { side: THREE.DoubleSide })} attach="material" /></mesh>
        <mesh position={[0, 2.35, 0.12]}><circleGeometry args={[0.72, 40]} /><primitive object={toon(PAL.gold, { emissive: '#3a2400', side: THREE.DoubleSide })} attach="material" /></mesh>
        <mesh position={[0, 2.35, 0.14]}><ringGeometry args={[0.5, 0.56, 40]} /><primitive object={toon('#b8432f', { side: THREE.DoubleSide })} attach="material" /></mesh>
        <mesh position={[0, 2.35, 0.15]}><circleGeometry args={[0.38, 32]} /><primitive object={toon(PAL.teal, { side: THREE.DoubleSide })} attach="material" /></mesh>
      </group>

      {/* 仰覆莲台 */}
      <mesh position-y={-0.55} material={toon(PAL.goldDeep, { emissive: '#2a1600' })}><cylinderGeometry args={[1.05, 1.25, 0.25, 32]} /></mesh>
      <Petals count={18} radius={1.18} y={-0.42} tilt={Math.PI - 0.5} len={0.32} width={0.26} material={toon(PAL.gold, { emissive: '#3a2400' })} />
      <mesh position-y={-0.3} material={toon('#b8432f')}><cylinderGeometry args={[0.8, 0.8, 0.2, 32]} /></mesh>
      <Petals count={16} radius={0.95} y={-0.2} tilt={0.55} len={0.42} width={0.28} material={toon(PAL.gold, { emissive: '#3a2400' })} />
      <Petals count={16} radius={0.78} y={-0.12} tilt={0.35} len={0.38} width={0.25} material={toon('#f1cc6a', { emissive: '#3a2400' })} phase={Math.PI / 16} />
      <mesh position-y={-0.08} material={toon(PAL.goldDeep, { emissive: '#2a1600' })}><cylinderGeometry args={[0.95, 0.9, 0.12, 32]} /></mesh>

      {/* 悬裳：袈裟下摆垂覆莲台前沿 */}
      <mesh position={[0, -0.15, 0.62]} rotation-x={0.25} scale={[1, 1, 0.35]} material={robe}><sphereGeometry args={[0.72, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /></mesh>

      {/* 结跏趺坐：双膝与交叠的小腿，被袈裟覆盖 */}
      <mesh position={[0, 0.2, 0.18]} scale={[1.18, 0.34, 0.78]} material={robe} castShadow><sphereGeometry args={[0.8, 32, 16]} /></mesh>
      <Limb a={[-0.62, 0.3, 0.42]} b={[0.42, 0.34, 0.62]} r={0.15} material={robe} />
      <Limb a={[0.62, 0.36, 0.42]} b={[-0.4, 0.4, 0.66]} r={0.15} material={robe} />
      {/* 右脚掌朝上，露于左膝上 */}
      <mesh position={[0.46, 0.46, 0.6]} rotation={[0.3, -0.5, 0]} scale={[0.6, 0.25, 1]} material={skin}><sphereGeometry args={[0.16, 12, 8]} /></mesh>

      {/* 身躯 + 袈裟（偏袒右肩：左肩与后背覆衣，右肩、右胸袒露，内着僧祇支） */}
      <mesh geometry={torso} position-y={0.3} material={skin} castShadow />
      <mesh geometry={innerBand} position-y={0.3} rotation-z={-0.12} material={INNER()} />
      <mesh position={[0.02, 0.92, 0.05]} rotation={[Math.PI / 2 - 0.05, 0.12, 0]} scale={[1, 0.85, 1]} material={edge}><torusGeometry args={[0.49, 0.025, 6, 32]} /></mesh>
      <mesh geometry={kasaya} position-y={0.3} material={robeDS} castShadow />
      <Tube pts={[[0.08, 1.42, 0.22], [0.1, 1.2, 0.5], [0.1, 0.95, 0.55], [0.06, 0.7, 0.5], [0.02, 0.5, 0.46]]} r={0.03} material={edge} />
      {/* 袈裟从左肩斜下，绕过右腋下 */}
      <mesh position={[0, 0.82, 0.02]} rotation={[0, 0, 0.55]} scale={[1, 1, 0.86]} material={robe}><torusGeometry args={[0.5, 0.15, 10, 32, Math.PI * 1.25]} /></mesh>
      <mesh position={[0, 0.82, 0.02]} rotation={[0, 0, 0.55]} scale={[1.03, 1.03, 0.89]} material={edge}><torusGeometry args={[0.5, 0.035, 6, 32, Math.PI * 1.25]} /></mesh>
      <mesh position={[0.42, sh - 0.02, 0]} material={robe}><sphereGeometry args={[0.21, 16, 12]} /></mesh>
      {/* 衣纹：胸前与膝上的 U 形褶 */}
      {[0.2, 0.32, 0.44].map((r, i) => (
        <mesh key={'lf' + i} position={[0.05, 0.44 - i * 0.02, 0.32]} rotation={[-Math.PI / 2 + 0.25, 0, 0]} material={toon('#7a2418')}><torusGeometry args={[r, 0.016, 4, 20, Math.PI]} /></mesh>
      ))}
      {[0.12, 0.2].map((r, i) => (
        <mesh key={'cf' + i} position={[0.3, 1.15 - i * 0.12, 0.38 - i * 0.03]} rotation={[0, 0.5, Math.PI + 0.3]} material={toon('#7a2418')}><torusGeometry args={[r, 0.013, 4, 16, Math.PI * 0.8]} /></mesh>
      ))}

      {/* 左手：定印，掌心向上平放腹前；左臂被袈裟覆盖 */}
      <Limb a={[0.5, sh - 0.05, 0]} b={[0.56, 0.82, 0.12]} r={0.14} material={robe} />
      <Limb a={[0.56, 0.82, 0.12]} b={[0.12, 0.6, 0.5]} r={0.12} material={robe} />
      <mesh position={[0.02, 0.58, 0.52]} rotation-x={-0.1} scale={[1.3, 0.35, 0.9]} material={skin}><sphereGeometry args={[0.13, 14, 10]} /></mesh>
      {/* 右手：触地印，覆于右膝，指尖垂向莲台 */}
      <Limb a={[-0.5, sh - 0.05, 0]} b={[-0.6, 0.82, 0.14]} r={0.12} material={skin} />
      <Limb a={[-0.6, 0.82, 0.14]} b={[-0.66, 0.42, 0.7]} r={0.1} material={skin} />
      <mesh position={[-0.68, 0.3, 0.8]} rotation-x={0.5} scale={[0.75, 1.1, 0.35]} material={skin}><sphereGeometry args={[0.12, 12, 10]} /></mesh>
      <mesh position={[-0.6, 0.82, 0.14]} material={edge}><torusGeometry args={[0.12, 0.02, 6, 16]} /></mesh>

      {/* 颈有三道 */}
      <mesh position-y={sh + 0.02} material={skin}><cylinderGeometry args={[0.15, 0.17, 0.2, 16]} /></mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position-y={sh - 0.04 + i * 0.05} rotation-x={Math.PI / 2} material={line}><torusGeometry args={[0.162, 0.006, 4, 24]} /></mesh>
      ))}

      {/* 头 */}
      <group position={[0, sh + 0.42, 0.02]}>
        <mesh scale={[1, 1.12, 1]} material={skin} castShadow><sphereGeometry args={[0.32, 32, 24]} /></mesh>
        {/* 螺发与肉髻 */}
        <Curls radius={0.33} center={[0, 0.02, -0.01]} n={150} maxPolar={1.25} size={0.042} />
        <mesh position={[0, 0.36, -0.02]} material={HAIR()}><sphereGeometry args={[0.17, 16, 12]} /></mesh>
        <Curls radius={0.175} center={[0, 0.36, -0.02]} n={40} maxPolar={1.6} size={0.03} skipFace={false} />
        <mesh position={[0, 0.3, 0.16]} material={toon('#d6402f', { emissive: '#3a0000' })}><sphereGeometry args={[0.045, 12, 8]} /></mesh>
        {/* 白毫 */}
        <mesh position={[0, 0.1, 0.315]} material={toon('#f4efe2')}><sphereGeometry args={[0.022, 10, 8]} /></mesh>
        {/* 眉与垂目（下视、半闭） */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh geometry={browArc} position={[s * 0.11, 0.11, 0.3]} rotation={[0, 0, Math.PI * 0.1]} material={line} />
            <mesh geometry={eyeArc} position={[s * 0.11, 0.02, 0.305]} rotation={[0, 0, Math.PI]} material={line} />
          </group>
        ))}
        <mesh position={[0, -0.04, 0.32]} scale={[0.6, 1.2, 0.8]} material={skin}><sphereGeometry args={[0.04, 10, 8]} /></mesh>
        <mesh position={[0, -0.14, 0.3]} rotation={[0, 0, Math.PI]} material={toon('#b9772a')}><torusGeometry args={[0.035, 0.009, 6, 12, Math.PI]} /></mesh>
        {/* 垂肩长耳 */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.31, -0.08, -0.02]} scale={[0.32, 1, 0.55]} material={skin}><capsuleGeometry args={[0.07, 0.3, 6, 10]} /></mesh>
        ))}
      </group>
    </group>
  );
}

/** 须弥座：上枋、束腰、下枋，束腰嵌青绿与朱红 */
export function SumeruPedestal({ position, w = 4.4, d = 3.4, h = 1.3 }: { position: [number, number, number]; w?: number; d?: number; h?: number }) {
  const t = h / 5;
  return (
    <group position={position}>
      <mesh position-y={t * 0.5} material={toon('#b8432f')} castShadow><boxGeometry args={[w, t, d]} /></mesh>
      <mesh position-y={t * 1.25} material={toon(PAL.gold, { emissive: '#3a2400' })}><boxGeometry args={[w - 0.2, t * 0.5, d - 0.2]} /></mesh>
      <mesh position-y={t * 2.3} material={toon(PAL.teal)}><boxGeometry args={[w - 0.6, t * 1.6, d - 0.6]} /></mesh>
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[i * (w - 0.6) / 3, t * 2.3, (d - 0.6) / 2 + 0.01]} material={toon('#b8432f')}><planeGeometry args={[(w - 0.6) / 3 - 0.25, t * 1.1]} /></mesh>
      ))}
      <mesh position-y={t * 3.4} material={toon(PAL.gold, { emissive: '#3a2400' })}><boxGeometry args={[w - 0.2, t * 0.5, d - 0.2]} /></mesh>
      <mesh position-y={t * 4.2} material={toon('#b8432f')} castShadow><boxGeometry args={[w, t * 1.1, d]} /></mesh>
    </group>
  );
}

/**
 * 侍立弟子像：迦叶（年长、苦行相，合十）与阿难（年少、清秀，拱手），成人比例。
 * 长及脚面的内衣 + 斜披左肩的田相袈裟（金边）+ 宽大垂袖，立于仰莲台上，身后头光。
 */
export function StandingMonk({ position, elder = false, rotationY = 0 }: { position: [number, number, number]; elder?: boolean; rotationY?: number }) {
  const skin = toon(elder ? '#e2b88a' : '#f1d2a8');
  const robe = toon(elder ? '#a8452e' : '#c8772e');
  const robeDS = toon(elder ? '#a8452e' : '#c8772e', { side: THREE.DoubleSide });
  const under = toon(elder ? '#e3b866' : '#e8d9b4');
  const edge = toon(PAL.gold, { emissive: '#3a2400' });
  const line = toon(elder ? '#6e2a1a' : '#8a4a1e');
  const ink = toon('#3a2618');
  const body = useMemo(() => new THREE.LatheGeometry([[0, 0.04], [0.37, 0.04], [0.35, 0.3], [0.29, 0.75], [0.26, 1.02], [0.3, 1.3], [0.33, 1.48], [0.3, 1.58], [0.16, 1.66], [0, 1.68]].map(([x, y]) => new THREE.Vector2(x, y)), 28), []);
  const kasaya = useMemo(() => new THREE.LatheGeometry([[0.32, 0.42], [0.3, 0.75], [0.28, 1.02], [0.32, 1.3], [0.35, 1.48], [0.3, 1.6]].map(([x, y]) => new THREE.Vector2(x * 1.07, y)), 28, -Math.PI / 2 + 0.45, Math.PI * 2 - 0.9), []);
  // 手位：迦叶合十于胸前，阿难拱手（两手相叠横于胸前）
  const hand: [number, number, number][] = elder ? [[-0.03, 1.32, 0.3], [0.03, 1.32, 0.3]] : [[-0.06, 1.16, 0.3], [0.06, 1.18, 0.3]];
  const elbow: [number, number, number][] = [[-0.3, 1.12, 0.1], [0.3, 1.12, 0.1]];
  return (
    <group position={position} rotation-y={rotationY}>
      {/* 莲台 */}
      <mesh position-y={0.04} material={edge}><cylinderGeometry args={[0.5, 0.56, 0.08, 24]} /></mesh>
      {Array.from({ length: 12 }).map((_, i) => { const a = (i / 12) * Math.PI * 2; return <mesh key={i} position={[Math.sin(a) * 0.5, 0.06, Math.cos(a) * 0.5]} rotation-y={a} material={edge}><sphereGeometry args={[0.1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>; })}
      {/* 鞋尖 */}
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.12, 0.12, 0.3]} scale={[0.8, 0.5, 1.3]} material={toon('#3a2a20')}><sphereGeometry args={[0.07, 10, 8]} /></mesh>)}
      <group position-y={0.08}>
        {/* 内衣：长及脚面，下摆外撇 */}
        <mesh geometry={body} material={under} castShadow />
        <mesh position-y={0.06} rotation-x={Math.PI / 2} material={edge}><torusGeometry args={[0.37, 0.018, 6, 28]} /></mesh>
        {/* 袈裟：裹住身体，前襟从左肩斜下，下摆到小腿 */}
        <mesh geometry={kasaya} material={robeDS} castShadow />
        <mesh position={[0, 0.42, 0]} rotation-x={Math.PI / 2} material={edge}><torusGeometry args={[0.345, 0.02, 6, 28]} /></mesh>
        <mesh position={[0, 1.18, 0.02]} rotation={[0, 0, 0.62]} scale={[1, 1, 0.82]} material={robe}><torusGeometry args={[0.3, 0.08, 8, 28, Math.PI * 1.15]} /></mesh>
        <mesh position={[0, 1.18, 0.02]} rotation={[0, 0, 0.62]} scale={[1.04, 1.04, 0.86]} material={edge}><torusGeometry args={[0.3, 0.02, 6, 28, Math.PI * 1.15]} /></mesh>
        {/* 田相：袈裟正面的条与格 */}
        {[-0.18, -0.06, 0.06, 0.18].map((x) => <mesh key={x} position={[x, 0.75, 0.31 - Math.abs(x) * 0.15]} material={line}><boxGeometry args={[0.012, 0.6, 0.008]} /></mesh>)}
        {[0.6, 0.9].map((y) => <mesh key={y} position={[0, y, 0.305]} material={line}><boxGeometry args={[0.44, 0.012, 0.008]} /></mesh>)}
        {/* 左肩覆衣，右肩露出内衣；钩环 */}
        <mesh position={[0.22, 1.5, 0]} scale={[1, 0.7, 1]} material={robe}><sphereGeometry args={[0.14, 14, 10]} /></mesh>
        <mesh position={[0.2, 1.36, 0.26]} material={edge}><torusGeometry args={[0.03, 0.009, 6, 10]} /></mesh>
        {/* 手臂与宽袖 */}
        {[-1, 1].map((s, i) => (
          <group key={s}>
            <Limb a={[s * 0.3, 1.5, 0]} b={elbow[i]} r={0.075} material={s > 0 ? robe : under} />
            <Limb a={elbow[i]} b={hand[i]} r={0.07} material={s > 0 ? robe : under} />
            {/* 垂袖：挂在小臂下 */}
            <mesh position={[(elbow[i][0] + hand[i][0]) / 2 + s * 0.04, (elbow[i][1] + hand[i][1]) / 2 - 0.2, 0.2]} rotation-z={s * 0.08} scale={[0.75, 1.6, 0.85]} material={s > 0 ? robe : under}>
              <sphereGeometry args={[0.13, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            </mesh>
          </group>
        ))}
        {elder ? (
          <mesh position={[0, 1.39, 0.31]} scale={[0.55, 1.35, 0.55]} material={skin}><sphereGeometry args={[0.065, 10, 8]} /></mesh>
        ) : (
          <mesh position={[0, 1.18, 0.33]} scale={[1.4, 0.65, 0.6]} material={skin}><sphereGeometry args={[0.07, 10, 8]} /></mesh>
        )}
        {/* 颈、头 */}
        <mesh position-y={1.72} material={skin}><cylinderGeometry args={[0.065, 0.075, 0.12, 12]} /></mesh>
        {elder && [-1, 1].map((s) => <mesh key={s} position={[s * 0.03, 1.72, 0.06]} material={toon('#c89a6a')}><boxGeometry args={[0.008, 0.1, 0.008]} /></mesh>)}
        <group position-y={1.9}>
          <mesh scale={elder ? [0.9, 1.12, 0.95] : [0.95, 1.05, 0.98]} material={skin} castShadow><sphereGeometry args={[0.15, 24, 18]} /></mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.055, 0.005, 0.138]} rotation-z={Math.PI} material={ink}><torusGeometry args={[0.022, 0.005, 4, 10, Math.PI]} /></mesh>
              <mesh position={[s * 0.058, 0.045, 0.134]} rotation-z={elder ? -s * 0.25 : -s * 0.08} material={ink}><boxGeometry args={[0.045, elder ? 0.01 : 0.006, 0.005]} /></mesh>
              <mesh position={[s * 0.15, -0.02, 0]} scale={[0.35, 1, 0.55]} material={skin}><capsuleGeometry args={[0.035, elder ? 0.12 : 0.1, 4, 8]} /></mesh>
              {elder && <mesh position={[s * 0.075, -0.05, 0.12]} rotation-z={s * 0.5} material={toon('#c89a6a')}><boxGeometry args={[0.004, 0.06, 0.004]} /></mesh>}
              {!elder && <mesh position={[s * 0.08, -0.04, 0.12]} material={toon('#f2b8a0')}><sphereGeometry args={[0.022, 8, 6]} /></mesh>}
            </group>
          ))}
          <mesh position={[0, -0.02, 0.148]} scale={[0.7, elder ? 1.4 : 1.1, 0.9]} material={skin}><sphereGeometry args={[0.02, 8, 6]} /></mesh>
          <mesh position={[0, -0.075, 0.138]} rotation-z={Math.PI} material={toon('#9a5a3a')}><torusGeometry args={[elder ? 0.02 : 0.018, 0.005, 4, 10, Math.PI]} /></mesh>
          {elder && [0, 1, 2].map((i) => <mesh key={i} position={[0, 0.075 + i * 0.022, 0.13 - i * 0.008]} material={toon('#c89a6a')}><boxGeometry args={[0.07 - i * 0.01, 0.004, 0.004]} /></mesh>)}
        </group>
        {/* 头光 */}
        <mesh position={[0, 1.9, -0.13]} material={toon(PAL.teal, { side: THREE.DoubleSide })}><circleGeometry args={[0.25, 32]} /></mesh>
        <mesh position={[0, 1.9, -0.12]} material={toon(PAL.gold, { emissive: '#3a2400', side: THREE.DoubleSide })}><ringGeometry args={[0.22, 0.27, 32]} /></mesh>
      </group>
    </group>
  );
}

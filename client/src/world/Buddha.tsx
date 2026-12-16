// 大雄宝殿主尊：释迦牟尼佛成道相（卡通化，但保留汉传造像的主要特征）。
// 须弥座 → 覆莲、仰莲 → 悬裳 → 结跏趺坐、偏袒右肩、左手定印、右手触地印 →
// 青色螺发、肉髻与髻珠、白毫、垂肩长耳、颈有三道 → 头光与舟形火焰身光。
// 造像细节仍需法师审定；若寺院习惯说法印或三世佛，改这里即可。
import { useMemo } from 'react';
import * as THREE from 'three';
import { toon, PAL } from './materials';

const SKIN = () => toon(PAL.gold, { emissive: '#3a2400' });
const ROBE = () => toon('#d98a2b', { emissive: '#2a1200' });
const ROBE_EDGE = () => toon('#b8432f');
const HAIR = () => toon('#34508a');
const LINE = () => toon('#5a3a12');

/** 在两点之间放一根胶囊（手臂、腿用） */
function Limb({ a, b, r, material }: { a: [number, number, number]; b: [number, number, number]; r: number; material: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { pos: va.clone().add(vb).multiplyScalar(0.5), quat, len };
  }, [a, b]);
  return <mesh position={pos} quaternion={quat} material={material} castShadow><capsuleGeometry args={[r, Math.max(0.01, len - r), 6, 12]} /></mesh>;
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
  const torso = useMemo(() => new THREE.LatheGeometry(
    [[0, 0], [0.46, 0], [0.44, 0.2], [0.5, 0.52], [0.58, 0.78], [0.55, 0.92], [0.36, 1.0], [0.14, 1.04], [0, 1.05]].map(([x, y]) => new THREE.Vector2(x, y)), 32), []);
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

      {/* 身躯 + 袈裟（偏袒右肩：左肩覆衣，右肩袒露） */}
      <mesh geometry={torso} position-y={0.3} material={skin} castShadow />
      <mesh position-y={0.3} scale={[1.04, 0.62, 1.04]} material={robe}><primitive object={torso} attach="geometry" /></mesh>
      <mesh position={[0, 0.95, 0]} rotation={[0, 0, 0.55]} scale={[1, 1, 0.82]} material={robe}><torusGeometry args={[0.5, 0.17, 10, 32]} /></mesh>
      <mesh position={[0, 0.95, 0]} rotation={[0, 0, 0.55]} scale={[1.02, 1.02, 0.84]} material={edge}><torusGeometry args={[0.5, 0.05, 6, 32, Math.PI * 0.9]} /></mesh>
      <mesh position={[0.42, sh - 0.02, 0]} material={robe}><sphereGeometry args={[0.2, 16, 12]} /></mesh>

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

/** 侍立弟子像：迦叶（年长）、阿难（年轻），合掌而立，比例按成人造像，不用卡通大头 */
export function StandingMonk({ position, elder = false, rotationY = 0 }: { position: [number, number, number]; elder?: boolean; rotationY?: number }) {
  const skin = toon(elder ? '#e7c08e' : '#f1d2a8');
  const robe = toon(elder ? '#a8452e' : '#c8772e');
  const under = toon('#e8d9b4');
  const edge = toon(PAL.gold, { emissive: '#3a2400' });
  const line = toon('#5a3a12');
  const body = useMemo(() => new THREE.LatheGeometry([[0, 0], [0.36, 0], [0.34, 0.5], [0.3, 1.0], [0.33, 1.35], [0.36, 1.55], [0.2, 1.68], [0, 1.7]].map(([x, y]) => new THREE.Vector2(x, y)), 24), []);
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh geometry={body} material={under} castShadow />
      {/* 袈裟：斜披左肩，下摆及膝 */}
      <mesh position-y={0.55} material={robe}><cylinderGeometry args={[0.33, 0.39, 0.75, 24, 1, true]} /></mesh>
      <mesh position-y={0.92} material={edge}><torusGeometry args={[0.33, 0.02, 6, 24]} /></mesh>
      <mesh position={[0, 1.35, 0]} rotation={[0, 0, 0.55]} scale={[1, 1, 0.85]} material={robe}><torusGeometry args={[0.3, 0.11, 8, 28]} /></mesh>
      <mesh position={[0.24, 1.55, 0]} material={robe}><sphereGeometry args={[0.12, 12, 10]} /></mesh>
      {/* 合掌于胸前 */}
      {[-1, 1].map((s) => (
        <Limb key={s} a={[s * 0.3, 1.55, 0]} b={[s * 0.24, 1.15, 0.12]} r={0.075} material={s > 0 ? robe : under} />
      ))}
      {[-1, 1].map((s) => (
        <Limb key={'f' + s} a={[s * 0.24, 1.15, 0.12]} b={[s * 0.03, 1.35, 0.3]} r={0.065} material={s > 0 ? robe : under} />
      ))}
      <mesh position={[0, 1.42, 0.31]} scale={[0.5, 1.2, 0.5]} material={skin}><sphereGeometry args={[0.07, 10, 8]} /></mesh>
      {/* 头：剃发，垂目 */}
      <mesh position-y={1.76} material={skin}><cylinderGeometry args={[0.07, 0.08, 0.12, 12]} /></mesh>
      <group position-y={1.95}>
        <mesh scale={[0.95, 1.1, 1]} material={skin} castShadow><sphereGeometry args={[0.16, 24, 18]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.06, 0.0, 0.15]} rotation-z={Math.PI} material={line}><torusGeometry args={[0.025, 0.006, 4, 10, Math.PI]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={'b' + s} position={[s * 0.06, 0.045, 0.148]} material={line}><boxGeometry args={[0.04, 0.007, 0.005]} /></mesh>)}
        <mesh position={[0, -0.07, 0.15]} rotation-z={Math.PI} material={line}><torusGeometry args={[0.018, 0.005, 4, 10, Math.PI]} /></mesh>
        {elder && [0, 1].map((i) => <mesh key={'w' + i} position={[0, 0.085 + i * 0.03, 0.135]} material={line}><boxGeometry args={[0.07, 0.004, 0.004]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={'e' + s} position={[s * 0.155, -0.01, 0]} scale={[0.4, 1, 0.6]} material={skin}><sphereGeometry args={[0.045, 8, 6]} /></mesh>)}
      </group>
      <mesh position={[0, 1.95, -0.08]} material={toon(PAL.gold, { emissive: '#3a2400', side: THREE.DoubleSide })}><ringGeometry args={[0.22, 0.27, 32]} /></mesh>
    </group>
  );
}

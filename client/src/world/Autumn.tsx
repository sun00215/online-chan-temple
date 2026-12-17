// 深秋银杏：只做一个季节，把它做满。
// 落叶、苔藓、石缝里的草、经幢、石凳、菊花、竹林、放生池石桥和锦鲤、飘落的银杏叶。
// 小物件都用 InstancedMesh，一类一次绘制；手机（lowDetail）数量减半、不放飘叶。
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS, COURTYARD, DECOR, BRIDGE_HALF } from './plan';
import { LAYOUT } from '../../../shared/layout';
import { toon, PAL, M } from './materials';

/** 可复现的随机数，保证每个人看到的落叶位置一样 */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const FOOT = BUILDINGS.map((b) => ({ x0: b.cx - b.w / 2 - 0.6, x1: b.cx + b.w / 2 + 0.6, z0: b.cz - b.d / 2 - 0.6, z1: b.cz + b.d / 2 + 0.6 }));
const TOWERS = [COURTYARD.bell, COURTYARD.drum].map((t) => ({ x0: t.x - 3.3, x1: t.x + 3.3, z0: t.z - 3.3, z1: t.z + 3.3 }));
function onGround(x: number, z: number) {
  const w = LAYOUT.wall;
  if (x < w.x0 + 0.5 || x > w.x1 - 0.5 || z < w.z0 + 0.5 || z > w.z1 - 0.5) return false;
  const p = COURTYARD.pond;
  if (x > p.x0 - 0.4 && x < p.x1 + 0.4 && z > p.z0 - 0.4 && z < p.z1 + 0.4) return false;
  for (const b of FOOT) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return false;
  for (const b of TOWERS) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return false;
  return true;
}

const LEAF_COLORS = ['#eab52f', '#f4cc4f', '#e09a2a', '#d9a23a', '#f0d46a'].map((c) => new THREE.Color(c));
const MAPLE_COLORS = ['#c8452e', '#e0713a', '#b3392a'].map((c) => new THREE.Color(c));

/** 只在挂载时填一次实例矩阵与颜色 */
function useInstances(count: number, fill: (m: THREE.InstancedMesh) => void, _deps: unknown[]) {
  const setRef = (m: THREE.InstancedMesh | null) => {
    if (!m || m.userData.filled) return;
    fill(m); m.userData.filled = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  };
  return { count, setRef };
}

export function Autumn({ lowDetail }: { lowDetail: boolean }) {
  return (
    <group>
      <FallenLeaves n={lowDetail ? 1400 : 3200} />
      <MossAndGrass lowDetail={lowDetail} />
      {DECOR.jingchuang.map(([x, z], i) => <Jingchuang key={i} x={x} z={z} />)}
      {DECOR.benches.map(([x, z, ry], i) => <Bench key={i} x={x} z={z} ry={ry} />)}
      <Mums />
      <Bamboo lowDetail={lowDetail} />
      <Bridge />
      <Koi />
      {!lowDetail && <FallingLeaves />}
    </group>
  );
}

/** 地上的落叶：银杏、枫树下密，庭院里稀疏，甬道上更少 */
function FallenLeaves({ n }: { n: number }) {
  const geo = useMemo(() => { const g = new THREE.CircleGeometry(0.11, 6, Math.PI * 0.05, Math.PI * 0.9); g.rotateX(-Math.PI / 2); return g; }, []);
  const mat = useMemo(() => toon('#ffffff', { side: THREE.DoubleSide, key: 'leaf-ground' }), []);
  const inst = useInstances(n, (m) => {
    const r = rng(7); const o = new THREE.Object3D(); let k = 0;
    const trees = COURTYARD.trees.filter((t) => t.kind !== 'bai');
    let guard = 0;
    while (k < n && guard++ < n * 8) {
      let x: number, z: number, maple = false;
      if (r() < 0.7) {
        const t = trees[Math.floor(r() * trees.length)];
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 4.2;
        x = t.x + Math.cos(a) * d; z = t.z + Math.sin(a) * d; maple = t.kind === 'feng';
      } else {
        const w = LAYOUT.wall; x = w.x0 + r() * (w.x1 - w.x0); z = w.z0 + r() * (w.z1 - w.z0);
      }
      if (!onGround(x, z)) continue;
      if (Math.abs(x) < 2.1 && r() < 0.7) continue; // 中轴甬道有人扫
      o.position.set(x, 0.02 + r() * 0.01, z);
      o.rotation.set((r() - 0.5) * 0.3, r() * Math.PI * 2, (r() - 0.5) * 0.3);
      o.scale.setScalar(0.7 + r() * 0.6);
      o.updateMatrix(); m.setMatrixAt(k, o.matrix);
      const pal = maple ? MAPLE_COLORS : LEAF_COLORS;
      m.setColorAt(k, pal[Math.floor(r() * pal.length)]);
      k++;
    }
    m.count = k;
  }, [n]);
  return <instancedMesh ref={inst.setRef} args={[geo, mat, n]} receiveShadow />;
}

/** 苔藓（墙根、石灯和树下）与石缝里的小草（甬道两边、台基脚下） */
function MossAndGrass({ lowDetail }: { lowDetail: boolean }) {
  const mossGeo = useMemo(() => { const g = new THREE.IcosahedronGeometry(1, 1); g.scale(1, 0.06, 1); return g; }, []);
  const tuftGeo = useMemo(() => {
    const parts = [0, 1, 2, 3].map((i) => { const c = new THREE.ConeGeometry(0.025, 0.22 + i * 0.03, 3); c.translate(0, 0.11, 0); c.rotateZ((i - 1.5) * 0.35); c.rotateY(i * 1.7); return c; });
    return mergeGeometries(parts)!;
  }, []);
  const nMoss = lowDetail ? 220 : 520, nTuft = lowDetail ? 500 : 1300;
  const moss = useInstances(nMoss, (m) => {
    const r = rng(11); const o = new THREE.Object3D(); let k = 0;
    const spots: [number, number, number][] = [];
    const w = LAYOUT.wall;
    for (let i = 0; i < 160; i++) { // 围墙根
      const side = i % 4; const t = r();
      const x = side < 2 ? w.x0 + t * (w.x1 - w.x0) : side === 2 ? w.x0 + 0.5 : w.x1 - 0.5;
      const z = side === 0 ? w.z0 + 0.5 : side === 1 ? w.z1 - 0.5 : w.z0 + t * (w.z1 - w.z0);
      spots.push([x, z, 0.6]);
    }
    for (const [x, z] of DECOR.lanterns) spots.push([x, z, 0.6], [x, z, 0.6]);
    for (const [x, z] of DECOR.jingchuang) spots.push([x, z, 1], [x, z, 1]);
    for (const t of COURTYARD.trees) spots.push([t.x, t.z, 1.4], [t.x, t.z, 1.4], [t.x, t.z, 1.4]);
    for (const b of BUILDINGS) { // 台基四角
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) spots.push([b.cx + sx * (b.w / 2 + 1.25), b.cz + sz * (b.d / 2 + 1.25), 0.4]);
    }
    while (k < nMoss) {
      const [sx, sz, rad] = spots[Math.floor(r() * spots.length)];
      const a = r() * Math.PI * 2, d = r() * rad;
      o.position.set(sx + Math.cos(a) * d, 0.015, sz + Math.sin(a) * d);
      o.rotation.set(0, r() * 6, 0); const s = 0.18 + r() * 0.35; o.scale.set(s * (1 + r()), 1, s);
      o.updateMatrix(); m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, new THREE.Color(PAL.moss).offsetHSL((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.08));
      k++;
    }
  }, [nMoss]);
  const tufts = useInstances(nTuft, (m) => {
    const r = rng(23); const o = new THREE.Object3D(); let k = 0, guard = 0;
    while (k < nTuft && guard++ < nTuft * 10) {
      let x: number, z: number;
      const pick = r();
      if (pick < 0.45) { x = (r() < 0.5 ? -1 : 1) * (2.1 + r() * 0.25); z = -10 + r() * 52; }        // 甬道边缘
      else if (pick < 0.6) { x = -9.5 + (r() - 0.5) * 17; z = -6 + (r() < 0.5 ? -1.35 : 1.35); }   // 去禅堂的小径
      else { const w = LAYOUT.wall; x = w.x0 + r() * (w.x1 - w.x0); z = w.z0 + r() * (w.z1 - w.z0); if (Math.abs(x) < 2.3) continue; } // 石缝
      if (!onGround(x, z)) continue;
      o.position.set(x, 0, z); o.rotation.set(0, r() * 6, 0); o.scale.setScalar(0.45 + r() * 0.55);
      o.updateMatrix(); m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, new THREE.Color(r() < 0.35 ? '#b8a85a' : '#7f9a4e').offsetHSL(0, 0, (r() - 0.5) * 0.1));
      k++;
    }
    m.count = k;
  }, [nTuft]);
  return (
    <group>
      <instancedMesh ref={moss.setRef} args={[mossGeo, toon('#ffffff', { key: 'moss' }), nMoss]} receiveShadow />
      <instancedMesh ref={tufts.setRef} args={[tuftGeo, toon('#ffffff', { key: 'tuft' }), nTuft]} />
    </group>
  );
}

/** 经幢：八角石柱，刻经；须弥座、宝盖、宝珠 */
function Jingchuang({ x, z }: { x: number; z: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d')!;
    g.fillStyle = '#cfc6b2'; g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#8f8673'; g.font = '22px serif';
    const txt = '佛顶尊胜陀罗尼经南无薄伽跋帝啼隶路迦钵啰底毗失瑟吒耶勃陀耶';
    for (let col = 0; col < 8; col++) for (let row = 0; row < 18; row++) g.fillText(txt[(col * 18 + row) % txt.length], 10 + col * 31, 30 + row * 27);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const shaft = useMemo(() => toon('#ffffff', { map: tex, key: 'jingchuang' }), [tex]);
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.2} material={M.stoneDark()} castShadow><boxGeometry args={[1.5, 0.4, 1.5]} /></mesh>
      <mesh position-y={0.55} material={M.stone()}><cylinderGeometry args={[0.6, 0.7, 0.3, 8]} /></mesh>
      <mesh position-y={0.8} material={M.stone()}><cylinderGeometry args={[0.5, 0.38, 0.22, 16]} /></mesh>
      <mesh position-y={2.0} material={shaft} castShadow><cylinderGeometry args={[0.28, 0.3, 2.2, 8]} /></mesh>
      <mesh position-y={3.2} material={M.stoneDark()}><cylinderGeometry args={[0.62, 0.42, 0.22, 8]} /></mesh>
      <mesh position-y={3.55} material={M.stone()}><cylinderGeometry args={[0.2, 0.22, 0.5, 8]} /></mesh>
      <mesh position-y={3.92} material={M.stoneDark()}><cylinderGeometry args={[0.02, 0.5, 0.3, 8]} /></mesh>
      <mesh position-y={4.15} material={M.stone()}><sphereGeometry args={[0.14, 10, 8]} /></mesh>
    </group>
  );
}

function Bench({ x, z, ry }: { x: number; z: number; ry: number }) {
  return (
    <group position={[x, 0, z]} rotation-y={ry}>
      <mesh position-y={0.42} material={M.stone()} castShadow receiveShadow><boxGeometry args={[1.7, 0.1, 0.45]} /></mesh>
      {[-0.6, 0.6].map((dx) => <mesh key={dx} position={[dx, 0.19, 0]} material={M.stoneDark()}><boxGeometry args={[0.22, 0.38, 0.38]} /></mesh>)}
    </group>
  );
}

/** 菊花盆：黄、白、紫三色 */
function Mums() {
  const cols = ['#f2c13a', '#f4efe2', '#b77ac0', '#e98a3a'];
  return (
    <group>
      {DECOR.mums.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position-y={0.18} material={toon('#a4573a')}><cylinderGeometry args={[0.26, 0.19, 0.36, 10]} /></mesh>
          <mesh position-y={0.46} scale={[1, 0.75, 1]} material={toon('#5f7f3e')}><icosahedronGeometry args={[0.3, 1]} /></mesh>
          {Array.from({ length: 7 }, (_, j) => {
            const a = j * 2.4 + i, d = j === 0 ? 0 : 0.17;
            return <mesh key={j} position={[Math.cos(a) * d, 0.62 - (j ? 0.03 : 0), Math.sin(a) * d]} material={toon(cols[(i + (j > 3 ? 1 : 0)) % cols.length])}><icosahedronGeometry args={[0.075, 0]} /></mesh>;
          })}
        </group>
      ))}
    </group>
  );
}

/** 竹林：每丛十几根，竿略斜，顶上几簇叶 */
function Bamboo({ lowDetail }: { lowDetail: boolean }) {
  const per = lowDetail ? 9 : 16;
  const n = DECOR.bamboo.length * per;
  const stalk = useMemo(() => { const g = new THREE.CylinderGeometry(0.045, 0.06, 1, 6); g.translate(0, 0.5, 0); return g; }, []);
  const leaf = useMemo(() => { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(0.9, 0.35, 0.5); return g; }, []);
  const stalks = useInstances(n, (m) => {
    const r = rng(31); const o = new THREE.Object3D(); let k = 0;
    for (const [cx, cz] of DECOR.bamboo) for (let i = 0; i < per; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 1.4;
      o.position.set(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d);
      o.rotation.set((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12); o.scale.set(1, 4.5 + r() * 2.5, 1);
      o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, new THREE.Color(r() < 0.3 ? '#a7a85a' : '#7fa35a')); k++;
    }
  }, [n]);
  const nl = n * 3;
  const leaves = useInstances(nl, (m) => {
    const r = rng(37); const o = new THREE.Object3D(); let k = 0;
    for (const [cx, cz] of DECOR.bamboo) for (let i = 0; i < per * 3; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 1.9;
      o.position.set(cx + Math.cos(a) * d, 3.4 + r() * 3.4, cz + Math.sin(a) * d);
      o.rotation.set((r() - 0.5) * 0.6, r() * 6.28, -0.3 - r() * 0.4); o.scale.setScalar(0.5 + r() * 0.5);
      o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, new THREE.Color(r() < 0.25 ? '#b5ae5a' : r() < 0.6 ? '#6f9a4a' : '#8cb565')); k++;
    }
  }, [nl]);
  return (
    <group>
      <instancedMesh ref={stalks.setRef} args={[stalk, toon('#ffffff', { key: 'bamboo' }), n]} castShadow />
      <instancedMesh ref={leaves.setRef} args={[leaf, toon('#ffffff', { key: 'bamboo-leaf' }), nl]} castShadow />
    </group>
  );
}

/** 放生池上的石平桥：可以走过去（见 plan.ts 的 PLATFORMS） */
function Bridge() {
  const p = COURTYARD.pond; const z0 = p.z0 - 0.8, z1 = p.z1 + 0.8; const len = z1 - z0, cz = (z0 + z1) / 2;
  const posts: number[] = []; for (let z = z0 + 0.3; z <= z1 - 0.3 + 1e-6; z += (len - 0.6) / 4) posts.push(z);
  return (
    <group>
      <mesh position={[0, 0.3, cz]} material={M.stone()} castShadow receiveShadow><boxGeometry args={[BRIDGE_HALF * 2, 0.2, len]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position-x={s * (BRIDGE_HALF - 0.08)}>
          {posts.map((z, i) => <mesh key={i} position={[0, 0.68, z]} material={M.stoneDark()}><boxGeometry args={[0.14, 0.56, 0.14]} /></mesh>)}
          <mesh position={[0, 0.84, cz]} material={M.stone()}><boxGeometry args={[0.1, 0.08, len - 0.6]} /></mesh>
          <mesh position={[0, 0.55, cz]} material={M.stone()}><boxGeometry args={[0.06, 0.24, len - 0.6]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** 池中锦鲤，慢慢绕游 */
function Koi() {
  const fish = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ side: i % 2 ? 1 : -1, r: 0.6 + (i % 3) * 0.35, sp: 0.18 + (i % 4) * 0.05, ph: i * 1.3, c: ['#e8682a', '#f4efe2', '#e8a02a', '#d9452a'][i % 4] })), []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const p = COURTYARD.pond; const cz = (p.z0 + p.z1) / 2;
  const cx = (s: number) => s * ((p.x1 - BRIDGE_HALF) / 2 + BRIDGE_HALF / 2 + 0.3);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    fish.forEach((f, i) => {
      const g = refs.current[i]; if (!g) return;
      const a = t * f.sp * f.side + f.ph;
      g.position.set(cx(f.side) + Math.cos(a) * f.r * 1.3, 0.25, cz + Math.sin(a) * f.r * 0.8);
      g.rotation.y = -a * f.side + (f.side > 0 ? Math.PI : 0);
    });
  });
  return (
    <group>
      {fish.map((f, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }}>
          <mesh scale={[0.06, 0.04, 0.16]} material={toon(f.c)}><sphereGeometry args={[1, 8, 6]} /></mesh>
          <mesh position-z={-0.17} rotation-x={Math.PI / 2} scale={[1, 1, 0.3]} material={toon(f.c)}><coneGeometry args={[0.05, 0.08, 4]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** 从银杏、枫树上缓缓飘落的叶子 */
function FallingLeaves() {
  const N = 70;
  const trees = useMemo(() => COURTYARD.trees.filter((t) => t.kind !== 'bai'), []);
  const geo = useMemo(() => { const g = new THREE.CircleGeometry(0.12, 6, Math.PI * 0.05, Math.PI * 0.9); g.rotateX(-Math.PI / 2); return g; }, []);
  const state = useMemo(() => {
    const r = rng(53);
    return Array.from({ length: N }, () => {
      const t = trees[Math.floor(r() * trees.length)];
      return { t, x: 0, y: -1, z: 0, ph: r() * 6, sp: 0.35 + r() * 0.3, delay: r() * 12, maple: t.kind === 'feng' };
    });
  }, [trees]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const colored = useRef(false);
  useFrame((_, dtRaw) => {
    const m = ref.current; if (!m) return;
    const dt = Math.min(dtRaw, 0.1);
    state.forEach((s, i) => {
      if (s.y < 0.03) {
        if ((s.delay -= dt) > 0) { o.position.set(0, -10, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); return; }
        const a = Math.random() * 6.28, d = Math.random() * 2;
        s.x = s.t.x + Math.cos(a) * d; s.z = s.t.z + Math.sin(a) * d; s.y = 3 + Math.random() * 3; s.delay = Math.random() * 6;
      }
      s.y -= s.sp * dt; s.ph += dt * 1.6;
      s.x += Math.sin(s.ph) * dt * 0.35 + dt * 0.12; s.z += Math.cos(s.ph * 0.7) * dt * 0.2;
      o.position.set(s.x, s.y, s.z); o.rotation.set(Math.sin(s.ph) * 0.9, s.ph * 0.5, Math.cos(s.ph) * 0.6); o.scale.setScalar(1);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    });
    if (!colored.current) {
      state.forEach((s, i) => m.setColorAt(i, (s.maple ? MAPLE_COLORS : LEAF_COLORS)[i % 3]));
      if (m.instanceColor) m.instanceColor.needsUpdate = true; colored.current = true;
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, toon('#ffffff', { side: THREE.DoubleSide, key: 'leaf-fall' }), N]} frustumCulled={false} />;
}

/**
 * 大殿佛像背后的整面壁画（背屏）：中央大身光（火焰纹），两侧千佛，下方祥云，上沿垂幔。
 * 程序绘制占位；以后可直接换成寺院授权的壁画照片（同尺寸贴图即可）。
 */
export function Mural({ x, y, z, w, h }: { x: number; y: number; z: number; w: number; h: number }) {
  const mat = useMemo(() => {
    const W = 2048, H = Math.round((2048 * h) / w);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#3e2a3a'); bg.addColorStop(0.55, '#6a2f25'); bg.addColorStop(1, '#4a2a20');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // 两侧千佛：每尊一圈头光、一圈身光、坐像剪影
    const robe = ['#8e3b2c', '#2f5f5a', '#a5782e', '#3c4f70'];
    const cell = 92, rows = Math.floor((H * 0.78) / cell);
    for (let side = 0; side < 2; side++) {
      for (let r = 0; r < rows; r++) for (let col = 0; col < 7; col++) {
        const cx = side === 0 ? 70 + col * cell : W - 70 - col * cell;
        const cy = 90 + r * cell;
        if (Math.hypot(cx - W / 2, cy - H * 0.52) < H * 0.5) continue;
        g.fillStyle = '#b98a3e'; g.beginPath(); g.ellipse(cx, cy + 6, 30, 38, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = robe[(r + col + side) % 4]; g.beginPath(); g.ellipse(cx, cy + 8, 24, 31, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#d6aa58'; g.beginPath(); g.arc(cx, cy - 18, 13, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#e8b65a'; g.beginPath(); g.arc(cx, cy - 18, 8, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.moveTo(cx - 20, cy + 26); g.quadraticCurveTo(cx, cy - 10, cx + 20, cy + 26); g.closePath(); g.fill();
        g.fillStyle = '#7a4a2a'; g.fillRect(cx - 24, cy + 28, 48, 6);
      }
    }
    // 中央身光：由外到内 火焰纹、宝相花环、青绿环、金环
    const cx = W / 2, cy = H * 0.52, R = H * 0.47;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#e2683a' : '#f0a63a';
      g.beginPath();
      g.moveTo(cx + Math.cos(a - 0.08) * R * 0.86, cy + Math.sin(a - 0.08) * R * 0.86);
      g.quadraticCurveTo(cx + Math.cos(a) * R * 1.02, cy + Math.sin(a) * R * 1.02, cx + Math.cos(a + 0.1) * R * 1.06, cy + Math.sin(a + 0.1) * R * 1.06);
      g.lineTo(cx + Math.cos(a + 0.08) * R * 0.86, cy + Math.sin(a + 0.08) * R * 0.86); g.closePath(); g.fill();
    }
    const ring = (rr: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill(); };
    ring(R * 0.86, '#c98f2a'); ring(R * 0.8, '#2f6f69'); ring(R * 0.74, '#d9a74a');
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.fillStyle = i % 2 ? '#b8432f' : '#f4efe2'; g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.77, cy + Math.sin(a) * R * 0.77, R * 0.03, 0, Math.PI * 2); g.fill(); }
    ring(R * 0.7, '#4e9c90'); ring(R * 0.62, '#e9c46a');
    // 头光
    const hy = cy - R * 0.38;
    g.fillStyle = '#c98f2a'; g.beginPath(); g.arc(cx, hy, R * 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2f6f69'; g.beginPath(); g.arc(cx, hy, R * 0.26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f0d28a'; g.beginPath(); g.arc(cx, hy, R * 0.22, 0, Math.PI * 2); g.fill();
    // 下方祥云
    g.strokeStyle = '#7fb3a8'; g.lineWidth = 10; g.fillStyle = '#3f7a72';
    for (let i = 0; i < 14; i++) {
      const bx = 60 + i * (W / 13.5), by = H - 70 + (i % 2) * 22;
      g.beginPath(); g.arc(bx, by, 42, Math.PI, 0); g.arc(bx + 62, by, 30, Math.PI, 0); g.fill(); g.stroke();
      g.beginPath(); g.arc(bx + 20, by - 4, 14, 0, Math.PI * 1.5); g.stroke();
    }
    // 上沿垂幔
    for (let i = 0; i < 26; i++) {
      const bx = (i / 26) * W; g.fillStyle = i % 2 ? '#b8432f' : '#c98f2a';
      g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx + W / 26, 0); g.quadraticCurveTo(bx + W / 52, 90, bx, 0); g.fill();
    }
    g.strokeStyle = '#e9b949'; g.lineWidth = 16; g.strokeRect(8, 8, W - 16, H - 16);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.MeshToonMaterial({ map: t, gradientMap: null, emissive: new THREE.Color('#ffffff'), emissiveMap: t, emissiveIntensity: 0.22 });
    return m;
  }, [w, h]);
  return <mesh position={[x, y + h / 2 + 0.2, z]} material={mat}><planeGeometry args={[w, h]} /></mesh>;
}

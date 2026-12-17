// 寺里的两只小猫：白猫“雪团”、黑白奶牛猫“墨点”。
// 它们按时间自己过日子：闲逛、在蒲团或石凳上睡觉、到斋堂后面的小碗吃饭喝水、坐着舔毛。
// 日程由“日期时间 + 猫的编号”算出来（每 50 秒一段），所以所有在线的人看到的猫在同一个地方做同一件事；
// 走路沿寺院的寻路网格走，不穿墙。碰见人时会停下来看你、走过来蹭蹭；可以“摸摸”它。
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { toon } from './materials';
import { findPath } from './nav';
import { HALL, DECOR, COURTYARD, floorY, MAIN_CUSHION } from './plan';
import { local, useStore } from '../store';
import { cushionOccupied, goTo, gesture, isPetting } from './Player';
import { play, unlockAudio } from '../audio';

const SLOT = 50_000;
const SPEED = 0.7;

export const CATS = [
  { id: 'xuetuan', name: '雪团', kind: 'white' as const, seed: 11 },
  { id: 'modian', name: '墨点', kind: 'tuxedo' as const, seed: 29 },
];

/** 斋堂东墙外的僻静角落：四个小碗，一水一粮各两份 */
export const BOWLS = { x: 37.7, z: -4, items: [{ dz: -1.05, food: false }, { dz: -0.4, food: true }, { dz: 0.4, food: false }, { dz: 1.05, food: true }] };

type Act = 'wander' | 'sleep' | 'eat' | 'drink' | 'groom';
interface Spot { x: number; z: number; perch?: { x: number; z: number; y: number; ry: number }; cushion?: number }

// 睡觉的地方：大殿后几排蒲团、庭院石凳、天王殿前台阶边、银杏树下
const SLEEP: Spot[] = [
  ...HALL.cushions.filter((_, i) => i >= 24 && i !== MAIN_CUSHION).map((c) => ({ x: c.x, z: c.z + 0.7, cushion: HALL.cushions.indexOf(c) })),
  ...DECOR.benches.map(([x, z, ry]) => ({ x: x + Math.sin(ry) * 0.9, z: z + Math.cos(ry) * 0.9, perch: { x, z, y: 0.47, ry } })),
  { x: 5.2, z: 17.2 }, { x: -5.2, z: 17.2 }, { x: -6.2, z: -5 }, { x: 8, z: -5.2 },
];
// 闲逛的地方
const WANDER: Spot[] = [
  { x: -6, z: 8 }, { x: 6, z: 6 }, { x: -3, z: 12 }, { x: 4, z: -2 }, { x: -9, z: 18 }, { x: 10, z: 20 },
  { x: -4, z: 30 }, { x: 6, z: 34.4 }, { x: 16, z: -8 }, { x: 22, z: 6 }, { x: 30, z: 8 }, { x: -12, z: -10 },
  { x: -14, z: 12 }, { x: 0, z: -12 }, { x: 14, z: 2 }, { x: 34, z: -14 }, { x: -2.5, z: 25 },
  { x: -6, z: -18 }, { x: 6, z: -24 },
];

function hash(a: number, b: number, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Plan { k: number; act: Act; to: Spot; from: Spot }
function planFor(seed: number, k: number): Plan {
  // 从 12 段之前往后推，前一段的终点就是这一段的起点
  let at: Spot = { x: BOWLS.x - 1.3, z: BOWLS.z };
  let prev: Act = 'groom';
  let plan: Plan = { k, act: 'groom', to: at, from: at };
  for (let j = k - 12; j <= k; j++) {
    const r = hash(seed, j), r2 = hash(seed, j, 7);
    let act: Act;
    if (prev === 'sleep' && r < 0.7) act = 'sleep';
    else if (r < 0.35) act = 'wander';
    else if (r < 0.58) act = 'sleep';
    else if (r < 0.72) act = 'eat';
    else if (r < 0.84) act = 'drink';
    else act = 'groom';
    let to: Spot;
    if (act === 'sleep') to = prev === 'sleep' ? at : SLEEP[Math.floor(r2 * SLEEP.length)];
    else if (act === 'eat' || act === 'drink') {
      const mine = (seed === CATS[0].seed ? 0 : 2) + (act === 'eat' ? 1 : 0);
      to = { x: BOWLS.x - 0.55, z: BOWLS.z + BOWLS.items[mine].dz };
    } else if (act === 'groom') to = at;
    else to = WANDER[Math.floor(r2 * WANDER.length)];
    plan = { k: j, act, to, from: at };
    at = to; prev = act;
  }
  return plan;
}

type Anim = 'walk' | 'sit' | 'sleep' | 'eat' | 'groom' | 'look' | 'lean' | 'belly';
interface CatState {
  plan: Plan | null; pts: { x: number; z: number }[]; lens: number[]; total: number;
  x: number; z: number; y: number; ry: number; anim: Anim;
  react: null | { mode: 'greet' | 'wait'; until: number };
  /** 正在被摸：t0 开始时刻，x/z 猫该待的位置，ry 朝向（面朝人），belly 这回会不会翻肚皮 */
  pet: null | { t0: number; x: number; z: number; ry: number; belly: boolean; asleep: boolean };
  lastGreet: number; meowAt: number; heartAt: number;
  /** 实测速度（米/秒），腿的摆动按它算，不会“腿不动身子在滑” */
  spd: number; ret: null | { pts: { x: number; z: number }[]; i: number }; retAt: number; roll: number;
}
export const catState: CatState[] = CATS.map(() => ({ plan: null, pts: [], lens: [], total: 0, x: 0, z: 0, y: 0, ry: 0, anim: 'sit', react: null, pet: null, lastGreet: 0, meowAt: 0, heartAt: 0, spd: 0, ret: null, retAt: 0, roll: 0 }));

function ensurePlan(i: number, k: number) {
  const s = catState[i];
  if (s.plan && s.plan.k === k) return;
  const p = planFor(CATS[i].seed, k);
  s.plan = p;
  const r = p.from.x === p.to.x && p.from.z === p.to.z ? null : findPath(p.from.x, p.from.z, p.to.x, p.to.z);
  s.pts = r ? [{ x: p.from.x, z: p.from.z }, ...r.points] : [{ x: p.to.x, z: p.to.z }];
  s.lens = [0]; s.total = 0;
  for (let j = 1; j < s.pts.length; j++) { s.total += Math.hypot(s.pts[j].x - s.pts[j - 1].x, s.pts[j].z - s.pts[j - 1].z); s.lens.push(s.total); }
  if (s.x === 0 && s.z === 0) { const q = s.pts[0]; s.x = q.x; s.z = q.z; }
}

/** 按日程，此刻这只猫“应该”在哪、在做什么 */
function scheduled(i: number, t: number) {
  const k = Math.floor(t / SLOT);
  ensurePlan(i, k);
  const s = catState[i], p = s.plan!;
  const el = (t - k * SLOT) / 1000;
  const walkT = Math.min(s.total / SPEED, SLOT / 1000 * 0.8);
  if (s.total > 0.05 && el < walkT) {
    const d = (el / walkT) * s.total;
    let j = 1; while (j < s.lens.length - 1 && s.lens[j] < d) j++;
    const a = s.pts[j - 1], b = s.pts[j], seg = s.lens[j] - s.lens[j - 1] || 1, u = (d - s.lens[j - 1]) / seg;
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: null as number | null, ry: Math.atan2(b.x - a.x, b.z - a.z), anim: 'walk' as Anim };
  }
  const to = p.to;
  if (p.act === 'sleep') {
    if (to.perch) return { x: to.perch.x, z: to.perch.z, y: to.perch.y, ry: to.perch.ry + Math.PI / 2, anim: 'sleep' as Anim };
    if (to.cushion !== undefined) {
      const c = HALL.cushions[to.cushion];
      if (!cushionOccupied(to.cushion)) return { x: c.x, z: c.z, y: 1.17, ry: 0.8, anim: 'sleep' as Anim };
    }
    return { x: to.x, z: to.z, y: null, ry: 1.2, anim: 'sleep' as Anim };
  }
  if (p.act === 'eat' || p.act === 'drink') return { x: to.x, z: to.z, y: null, ry: Math.PI / 2, anim: 'eat' as Anim };
  // 舔毛、闲逛到了地方就坐一会儿
  return { x: to.x, z: to.z, y: null, ry: hash(CATS[i].seed, p.k, 3) * Math.PI * 2, anim: (p.act === 'groom' || hash(CATS[i].seed, p.k, 5) < 0.4 ? 'groom' : 'sit') as Anim };
}

/** 调试：强制某只猫的姿态，例如 __dbg.cats.catDebug.force = { i: 0, anim: 'sleep', x: 0, z: 6, ry: 0 } */
export const catDebug = { force: null as null | { i: number; anim: Anim; x: number; z: number; ry: number } };

/** 人蹲下时右手落点：在人前方 HAND_FWD、偏右 HAND_SIDE（米），由 pet 动作量得 */
const HAND_FWD = 0.2, HAND_SIDE = 0.25;
const PET_MS = 11_000;

/** 摸摸小猫（交互按钮调用）：人走到猫跟前蹲下，右手顺毛；猫先拱手心，舒服了就躺下翻肚皮 */
export function petCat(i: number) {
  const s = catState[i], st = useStore.getState();
  unlockAudio();
  if (isPetting() || s.pet) return;
  const asleep = s.anim === 'sleep';
  if (asleep && s.y - floorY(s.x, s.z) > 0.25) {
    // 睡在石凳上，够不着就别吵它
    play('purr', 0, 'ambient'); s.heartAt = performance.now();
    st.say(`${CATS[i].name}在石凳上睡得正香，轻轻摸了摸，它打了个小呼噜`);
    return;
  }
  // 人站到猫的正前方，面朝猫；猫的身子顺着人的手，头朝人
  let a = Math.atan2(s.x - local.x, s.z - local.z);
  if (!Number.isFinite(a)) a = 0;
  const fx = Math.sin(a), fz = Math.cos(a), rx = -Math.cos(a), rz = Math.sin(a);
  const reach = HAND_FWD + 0.2; // 猫头朝人，头顶正好在手心下
  const px = s.x - fx * reach - rx * HAND_SIDE, pz = s.z - fz * reach - rz * HAND_SIDE;
  const begin = () => {
    local.ry = a;
    gesture('pet', PET_MS);
    const now = performance.now();
    const belly = !asleep; // 醒着的猫被顺毛两三下就舒服地翻过来
    s.pet = { t0: now, x: local.x + fx * reach + rx * HAND_SIDE, z: local.z + fz * reach + rz * HAND_SIDE, ry: a + Math.PI, belly, asleep };
    s.react = null;
    st.set({ petting: CATS[i].name });
    setTimeout(() => { if (s.pet) play('purr', 0, 'ambient'); }, 700);
    if (!asleep) { s.meowAt = now; play('meow', 0, 'ambient', CATS[i].kind === 'white' ? 1.1 : 0.95); }
    st.say(asleep ? `轻轻摸了摸${CATS[i].name}，它在梦里打起了小呼噜` : `${CATS[i].name}眯起眼睛，往你手心里拱`);
  };
  s.react = { mode: 'wait', until: performance.now() + 9000 };
  if (Math.hypot(px - local.x, pz - local.z) < 0.25) begin();
  else if (!goTo(px, pz, { label: CATS[i].name, ry: a, onArrive: begin })) s.react = null;
}

export function nearestCat(maxD = 2.2) {
  let best = -1, bd = maxD;
  catState.forEach((s, i) => { const d = Math.hypot(s.x - local.x, s.z - local.z); if (d < bd && Math.abs(s.y - local.y) < 1) { bd = d; best = i; } });
  return best;
}

export function Cats() {
  const scene = useThree((st) => st.scene);
  if (import.meta.env.DEV) { const d = (window as any).__dbg; if (d) d.scene = scene; }
  return <>{CATS.map((c, i) => <Cat key={c.id} i={i} kind={c.kind} />)}<Bowls /></>;
}

function Bowls() {
  const bowl = useMemo(() => new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.13, 0.03], [0.15, 0.075], [0.14, 0.08], [0.11, 0.035], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 20), []);
  const white = toon('#f4f1ea', { side: THREE.DoubleSide }), rim = toon('#3e6fa8');
  const sign = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 110; const x = c.getContext('2d')!;
    x.fillStyle = '#e8d9b4'; x.fillRect(0, 0, 256, 110);
    x.fillStyle = '#5a3a28'; x.font = 'bold 44px "Noto Serif SC", "Songti SC", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('小猫饭堂', 128, 58);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t });
  }, []);
  return (
    <group position={[BOWLS.x, 0, BOWLS.z]}>
      <mesh position-y={0.012} material={toon('#a8875c')}><boxGeometry args={[0.55, 0.024, 2.8]} /></mesh>
      {BOWLS.items.map((b, i) => (
        <group key={i} position={[0, 0.024, b.dz]}>
          <mesh geometry={bowl} material={white} castShadow />
          <mesh position-y={0.078} rotation-x={Math.PI / 2} material={rim}><torusGeometry args={[0.145, 0.006, 4, 20]} /></mesh>
          {b.food ? (
            Array.from({ length: 9 }).map((_, j) => <mesh key={j} position={[Math.cos(j * 2.3) * 0.06 * (j % 3) / 2, 0.055, Math.sin(j * 2.3) * 0.06 * (j % 3) / 2]} material={toon('#8a5a2a')}><sphereGeometry args={[0.022, 6, 4]} /></mesh>)
          ) : (
            <mesh position-y={0.06} rotation-x={-Math.PI / 2} material={toon('#8fc6d8', { transparent: true, opacity: 0.85 })}><circleGeometry args={[0.125, 20]} /></mesh>
          )}
        </group>
      ))}
      {/* 小木牌 */}
      <mesh position={[0.32, 0.25, -1.6]} material={toon('#7a5238')}><boxGeometry args={[0.04, 0.5, 0.04]} /></mesh>
      <mesh position={[0.3, 0.48, -1.6]} rotation-y={-Math.PI / 2} material={sign}><planeGeometry args={[0.42, 0.18]} /></mesh>
    </group>
  );
}

function heartTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = '#ff7a8a';
  x.beginPath(); x.moveTo(32, 54); x.bezierCurveTo(4, 34, 10, 8, 32, 22); x.bezierCurveTo(54, 8, 60, 34, 32, 54); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function Cat({ i, kind }: { i: number; kind: 'white' | 'tuxedo' }) {
  const root = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null);
  const legs = useRef<THREE.Group[]>([]), tail = useRef<THREE.Group[]>([]);
  const eyesOpen = useRef<THREE.Group>(null), eyesShut = useRef<THREE.Group>(null), heart = useRef<THREE.Sprite>(null);
  const white = toon('#f7f4ee'), black = toon('#2b2a2e'), pink = toon('#f2a7b5'), nose = toon('#e88a98');
  const main = kind === 'white' ? white : black;
  const eyeC = toon(kind === 'white' ? '#7ab8e8' : '#d9b03a');
  const heartMat = useMemo(() => new THREE.SpriteMaterial({ map: heartTexture(), transparent: true, depthWrite: false }), []);
  const ph = useRef(0);

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const s = catState[i];
    const nowP = performance.now();
    const sch = scheduled(i, Date.now() + useStore.getState().serverOffset);
    let want = { x: sch.x, z: sch.z, ry: sch.ry, anim: sch.anim, y: sch.y };
    const F = catDebug.force; if (F && F.i === i) want = { x: F.x, z: F.z, ry: F.ry, anim: F.anim, y: null };
    const dP = Math.hypot(local.x - s.x, local.z - s.z);
    const sameLevel = Math.abs(local.y - s.y) < 0.8;

    // 被摸：先拱手心，舒服了侧躺、再翻过来露肚皮；人一起身就爬起来
    if (s.pet && !isPetting()) { s.pet = null; s.react = { mode: 'greet', until: nowP + 2500 }; s.lastGreet = nowP; useStore.getState().set({ petting: null }); }
    if (s.pet) {
      const e = (nowP - s.pet.t0) / 1000;
      const lie = s.pet.belly && e > 2.6 && e < PET_MS / 1000 - 1.2;
      want = { x: s.pet.x, z: s.pet.z, ry: s.pet.ry, anim: s.pet.asleep ? 'sleep' : lie ? 'belly' : 'lean', y: s.pet.asleep ? want.y : null };
      if (s.pet.asleep) want.ry = s.ry;
      if (nowP - s.heartAt > (lie ? 1800 : 2600)) s.heartAt = nowP;
      if (!s.pet.asleep && lie && nowP - s.meowAt > 6000) { s.meowAt = nowP; play('purr', 0, 'ambient'); }
    }

    // 碰见人：醒着的猫会停下来看你，偶尔走过来蹭蹭
    if (!s.react && !s.pet && sch.anim !== 'sleep' && sameLevel && dP < 1.8 && nowP - s.lastGreet > 40_000) {
      s.react = { mode: 'greet', until: nowP + 5000 }; s.lastGreet = nowP;
      if (Math.random() < 0.6) { s.meowAt = nowP; play('meow', 0.3, 'ambient', kind === 'white' ? 1.1 : 0.95); }
    }
    if (s.react && nowP > s.react.until) s.react = null;
    if (s.react && !s.pet) {
      const toP = Math.atan2(local.x - s.x, local.z - s.z);
      if (s.react.mode === 'wait') want = { x: s.x, z: s.z, ry: toP, anim: sch.anim === 'sleep' ? 'sleep' : 'look', y: sch.anim === 'sleep' ? want.y : null };
      else if (dP > 0.9) want = { x: local.x - Math.sin(toP) * 0.8, z: local.z - Math.cos(toP) * 0.8, ry: toP, anim: 'walk', y: null };
      else want = { x: s.x, z: s.z, ry: toP, anim: 'look', y: null };
      if (s.react.mode === 'wait' && sch.anim === 'sleep') want.ry = s.ry;
    }

    // ---- 走位：按速度追上目标，腿按实际走过的距离迈步 ----
    const ox = s.x, oz = s.z;
    let dx = want.x - s.x, dz = want.z - s.z, dist = Math.hypot(dx, dz);
    if (s.ret) {
      // 离日程太远：沿寻路网格走回去（不穿墙），快一点
      const q = s.ret.pts[s.ret.i];
      if (!q || dist < 1.2) s.ret = null;
      else {
        const qx = q.x - s.x, qz = q.z - s.z, qd = Math.hypot(qx, qz);
        const v = 1.3 * dt;
        if (qd <= v) { s.x = q.x; s.z = q.z; s.ret.i++; } else { s.x += (qx / qd) * v; s.z += (qz / qd) * v; }
      }
    } else if (dist > 2.5 && !s.pet) {
      if (dP > 14 || dist > 40) { s.x = want.x; s.z = want.z; } // 没人看着，直接到位
      else if (nowP > s.retAt) {
        s.retAt = nowP + 1500;
        const r = findPath(s.x, s.z, want.x, want.z);
        if (r) s.ret = { pts: r.points, i: 0 }; else { s.x = want.x; s.z = want.z; }
      }
    } else if (dist > 0.015) {
      // 跟着日程走时速度贴着日程（0.7 米/秒），落后了稍快；停步前慢下来
      const vmax = want.anim === 'walk' ? Math.min(1.25, SPEED + dist * 1.2) : Math.min(0.85, 0.15 + dist * 2.2);
      const step = Math.min(dist, vmax * dt);
      s.x += (dx / dist) * step; s.z += (dz / dist) * step;
    }
    const mvx = s.x - ox, mvz = s.z - oz, moved = Math.hypot(mvx, mvz);
    const inst = dt > 0 ? moved / dt : 0;
    s.spd += (inst - s.spd) * Math.min(1, dt * 12);
    const moving = s.spd > 0.07 && moved > 0.0005;
    if (moving) want.ry = Math.atan2(mvx, mvz);
    dx = want.x - s.x; dz = want.z - s.z; dist = Math.hypot(dx, dz);
    const anim: Anim = moving ? 'walk' : want.anim === 'walk' ? 'sit' : want.anim;
    const gy = want.y !== null && !moving && dist < 0.1 ? want.y : floorY(s.x, s.z);
    s.y += (gy - s.y) * Math.min(1, dt * 8);
    let dr = want.ry - s.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); s.ry += dr * Math.min(1, dt * (moving ? 7 : 4));
    s.anim = anim;
    s.roll += ((anim === 'belly' ? 1 : 0) - s.roll) * Math.min(1, dt * 2.2);

    // ---- 姿态 ----
    const g = root.current; if (!g) return;
    g.position.set(s.x, s.y, s.z); g.rotation.y = s.ry;
    const walk = anim === 'walk';
    // 步幅约 0.3 米：走得快腿就摆得快，停下来腿就停
    if (walk) ph.current += dt * s.spd * (Math.PI * 2 / 0.3);
    const p = ph.current, t = nowP / 1000;
    const amp = walk ? Math.min(1, s.spd / 0.45) : 0;
    const trot = s.spd > 1.0;
    const B = body.current!, H = head.current!;
    const R = s.roll, belly = R > 0.02;
    const sleep = anim === 'sleep', lean = anim === 'lean';
    const sit = anim === 'sit' || anim === 'groom' || anim === 'look', eat = anim === 'eat';
    const breathe = 1 + Math.sin(t * (sleep || belly ? 1.6 : 2.4)) * 0.025;
    if (belly) {
      // 侧躺 → 翻成仰面：身子绕前后轴转过去，四爪朝天，肚皮对着人
      const rz = R * 2.55 + Math.sin(t * 1.3) * 0.12 * R;
      // 翻身时顺势往人手边挪一点，让肚皮正好在手下
      B.position.set(0, 0.1 + (1 - R) * 0.04, 0.12 * R);
      B.rotation.set(0, 0, rz);
      B.scale.set(1, breathe, 1);
      H.position.set(0.04 * R, 0.09, 0.22 + 0.12 * R);
      H.rotation.set(-0.35 * R, 0.35 * R, R * 1.25 + Math.sin(t * 1.1) * 0.1);
    } else {
      const bob = walk ? Math.abs(Math.sin(p * 2)) * 0.012 * amp : 0;
      B.position.set(0, sleep ? 0.085 : sit ? 0.15 : 0.17 + bob, sit ? -0.04 : 0);
      B.rotation.set(sit ? -0.55 : 0, walk ? Math.sin(p) * 0.04 * amp : 0, walk ? Math.sin(p) * 0.03 * amp : 0);
      B.scale.set(sleep ? 1.15 : 1, (sleep ? 0.72 : 1) * breathe, sleep ? 0.82 : 1);
      if (sleep) H.position.set(0.1, 0.1, 0.15);
      else if (lean) H.position.set(0, 0.24 + Math.sin(t * 2.2) * 0.012, 0.21);
      else if (sit) H.position.set(0, 0.34, 0.1);
      else if (eat) H.position.set(0, 0.13, 0.27);
      else H.position.set(0, 0.27 + bob * 0.5, 0.22);
      const look = anim === 'look' ? 0.3 : 0;
      // 拱手心：仰头、歪头，左右蹭
      if (lean) H.rotation.set(-0.5 + Math.sin(t * 2.2) * 0.08, Math.sin(t * 1.6) * 0.25, 0.25 + Math.sin(t * 1.6) * 0.15);
      else H.rotation.set(sleep ? 0.3 : eat ? 0.7 + Math.sin(t * 6) * 0.08 : anim === 'groom' ? 0.25 + Math.sin(t * 4) * 0.15 : walk ? Math.sin(p * 2) * 0.04 * amp - look : -look, sleep ? 0.9 : anim === 'groom' ? Math.sin(t * 2) * 0.4 : 0, anim === 'groom' ? 0.3 : 0);
    }
    // 腿顺序：0 左前、1 右前、2 左后、3 右后。慢走是“左后→左前→右后→右前”的四拍，快了换成对角小跑
    const OFF = trot ? [0, 0.5, 0.5, 0] : [0.25, 0.75, 0, 0.5];
    legs.current.forEach((L, j) => {
      if (!L) return;
      const front = j < 2, side = j % 2 ? -1 : 1;
      L.visible = !sleep || belly;
      L.position.y = 0; L.rotation.set(0, 0, 0);
      if (belly) {
        // 前爪蜷在胸前，后腿松松地蹬两下
        if (front) L.rotation.set(-1.3 * R + Math.sin(t * 2 + j) * 0.12, 0, side * 0.25 * R);
        else L.rotation.set(0.5 * R + Math.sin(t * 1.4 + j * 1.3) * 0.3 * R, 0, side * 0.45 * R);
      } else if (walk) {
        const ang = p + OFF[j] * Math.PI * 2;
        L.rotation.x = Math.sin(ang) * 0.55 * amp;
        // 往前摆的那半拍把爪子抬起来
        L.position.y = Math.max(0, -Math.cos(ang)) * 0.028 * amp;
      } else if (lean) {
        // 站着往手心里拱：前爪轮流踩两下
        if (front) { const k = Math.max(0, Math.sin(t * 3 + j * Math.PI)); L.rotation.x = -k * 0.3; L.position.y = k * 0.02; }
      } else if (sit) {
        L.rotation.x = front ? 0.55 : -1.25;
        if (anim === 'groom' && j === 0) L.rotation.x = -1.2 + Math.sin(t * 4) * 0.2;
        L.position.y = !front ? -0.04 : 0;
      }
    });
    tail.current.forEach((T, j) => {
      if (!T) return;
      if (belly) T.rotation.set(0.1, 0.4 + Math.sin(t * 2.4 + j) * 0.25, 0);
      else if (sleep) T.rotation.set(0.2, 0.75, 0);
      else if (lean) T.rotation.set(j === 0 ? -1.3 : 0.25 + Math.sin(t * 2 + j) * 0.1, Math.sin(t * 1.2 + j * 0.5) * 0.12, 0); // 尾巴竖起来
      else if (sit) T.rotation.set(j === 0 ? 1.1 : 0.1, 0.55 + Math.sin(t * 1.5 + j) * 0.1, 0);
      else T.rotation.set(j === 0 ? -0.9 : 0.35 + Math.sin(t * 3 + j) * 0.12, Math.sin(walk ? p + j * 0.7 : t * 2 + j * 0.6) * (walk ? 0.25 : 0.2), 0);
    });
    if (eyesOpen.current && eyesShut.current) {
      const blink = (t + i * 1.7) % 4 < 0.12;
      const shut = sleep || blink || !!s.pet;
      eyesOpen.current.visible = !shut; eyesShut.current.visible = shut;
    }
    if (heart.current) {
      const e = (nowP - s.heartAt) / 1000;
      heart.current.visible = e < 2.2;
      if (heart.current.visible) { heart.current.position.set(0, 0.5 + e * 0.25, 0.1); heartMat.opacity = 1 - e / 2.2; }
    }
  });

  const tailSeg = (j: number): JSX.Element => (
    <group ref={(el) => { if (el) tail.current[j] = el; }} position={j === 0 ? [0, 0.04, -0.2] : [0, 0, -0.09]}>
      <mesh position-z={-0.045} rotation-x={Math.PI / 2} material={kind === 'tuxedo' && j === 3 ? white : main}><capsuleGeometry args={[0.022, 0.07, 4, 8]} /></mesh>
      {j < 3 && tailSeg(j + 1)}
    </group>
  );

  return (
    <group ref={root}>
      <group ref={body}>
        <mesh scale={[0.85, 0.82, 1.6]} material={main} castShadow><sphereGeometry args={[0.13, 18, 12]} /></mesh>
        {/* 肚皮：翻过来时看得见的一片浅粉白软毛 */}
        {kind === 'white' && <mesh position={[0, -0.06, 0.03]} scale={[0.62, 0.45, 1.15]} material={toon('#fbe6e2')}><sphereGeometry args={[0.12, 14, 10]} /></mesh>}
        {kind === 'tuxedo' && <mesh position={[0, -0.04, 0.08]} scale={[0.72, 0.65, 1.1]} material={white}><sphereGeometry args={[0.12, 14, 10]} /></mesh>}
        {kind === 'tuxedo' && <mesh position={[0.06, 0.07, -0.1]} scale={[0.5, 0.3, 0.6]} material={white}><sphereGeometry args={[0.1, 10, 8]} /></mesh>}
        {tailSeg(0)}
        {[[0.06, 0.13], [-0.06, 0.13], [0.06, -0.13], [-0.06, -0.13]].map(([x, z], j) => (
          <group key={j} ref={(el) => { if (el) legs.current[j] = el; }} position={[x, 0, z]}>
            <mesh position-y={-0.085} material={main}><cylinderGeometry args={[0.028, 0.024, 0.17, 8]} /></mesh>
            <mesh position={[0, -0.165, 0.01]} scale={[1, 0.6, 1.3]} material={kind === 'tuxedo' ? white : main}><sphereGeometry args={[0.03, 8, 6]} /></mesh>
          </group>
        ))}
      </group>
      <group ref={head}>
        <mesh scale={[1.08, 0.95, 1]} material={main} castShadow><sphereGeometry args={[0.095, 18, 14]} /></mesh>
        {kind === 'tuxedo' && <mesh position={[0, -0.03, 0.045]} scale={[0.85, 0.6, 0.7]} material={white}><sphereGeometry args={[0.08, 12, 10]} /></mesh>}
        <mesh position={[0, -0.025, 0.08]} scale={[1.1, 0.7, 0.7]} material={kind === 'tuxedo' ? white : white}><sphereGeometry args={[0.035, 10, 8]} /></mesh>
        <mesh position={[0, -0.005, 0.098]} material={nose}><sphereGeometry args={[0.011, 6, 4]} /></mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.055, 0.075, -0.005]} rotation={[0, 0, -s * 0.25]}>
            <mesh material={main}><coneGeometry args={[0.038, 0.075, 4]} /></mesh>
            <mesh position={[0, -0.006, 0.012]} scale={[0.6, 0.75, 0.3]} material={pink}><coneGeometry args={[0.038, 0.075, 4]} /></mesh>
          </group>
        ))}
        <group ref={eyesOpen}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.04, 0.018, 0.083]}>
              <mesh scale={[1, 1.15, 0.6]} material={eyeC}><sphereGeometry args={[0.017, 10, 8]} /></mesh>
              <mesh position-z={0.008} scale={[0.4, 1.1, 0.5]} material={black}><sphereGeometry args={[0.012, 8, 6]} /></mesh>
            </group>
          ))}
        </group>
        <group ref={eyesShut} visible={false}>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.04, 0.015, 0.088]} rotation-z={Math.PI} material={kind === 'white' ? toon('#6a5a5a') : white}><torusGeometry args={[0.014, 0.003, 4, 8, Math.PI]} /></mesh>)}
        </group>
        {/* 胡须 */}
        {[-1, 1].map((s) => [0, 1].map((k) => (
          <mesh key={s + '' + k} position={[s * 0.06, -0.02 - k * 0.012, 0.075]} rotation={[0, s * 0.3, s * (0.12 - k * 0.24)]} material={kind === 'white' ? toon('#c9c3b8') : white}>
            <boxGeometry args={[0.07, 0.002, 0.002]} />
          </mesh>
        )))}
      </group>
      <sprite ref={heart} material={heartMat} scale={[0.14, 0.14, 1]} visible={false} />
    </group>
  );
}

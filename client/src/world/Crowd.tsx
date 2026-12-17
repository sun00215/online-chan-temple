// 常驻同修：大殿、禅堂里总有人在。用轻量人物模型（crowd.glb），不显示名字。
// 谁坐在哪个蒲团、做什么，都由“日期 + 时辰”算出来，所有人看到的一样；在线真人越多，常驻的越少。
import { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { others, local, useStore, now, mySession, isPhone } from '../store';
import { Avatar, type Anim, type AvatarConfig } from './Avatar';
import { HALL, CHANTANG, MAIN_CUSHION } from './plan';
import { sessionPose, walkPhase } from './choreo';
import { LIBAI_MS } from './Player';
import { dayLight } from './Scene';

const HALL_FLOOR = 1.0;
const CUSHION_TOP = HALL_FLOOR + 0.16;
const CHANTANG_SEAT_Y = 0.5 + 0.45 + 0.16;

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** 时辰：早课、上午、午后、晚课、夜里，人数和在做的事都不一样 */
export function crowdSlot(t = now()) {
  const d = new Date(t);
  const h = dayLight(d).h; // 与天色同一个时辰（网址 ?hour= 也能指定）
  const slot = h >= 4.5 && h < 7 ? 'zaoke' : h >= 7 && h < 11.5 ? 'morning' : h >= 11.5 && h < 17.5 ? 'afternoon' : h >= 17.5 && h < 20 ? 'wanke' : 'night';
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() + Math.floor(h) * 1e8;
  return { slot, key } as const;
}
type Slot = ReturnType<typeof crowdSlot>['slot'];
const HALL_COUNT: Record<Slot, number> = { zaoke: 16, morning: 9, afternoon: 7, wanke: 14, night: 3 };
const CHANTANG_COUNT: Record<Slot, number> = { zaoke: 4, morning: 6, afternoon: 7, wanke: 4, night: 3 };

function npcAvatar(r: () => number, monkShare: number): AvatarConfig {
  const monk = r() < monkShare;
  return {
    kind: monk ? 'monk' : 'lay',
    body: r() < 0.5 ? 'm' : 'f',
    skin: Math.floor(r() * 4),
    hair: monk ? 'short' : (['short', 'bun', 'pony'] as const)[Math.floor(r() * 3)],
    hairColor: r() < 0.75 ? 0 : r() < 0.6 ? 1 : 2,
    color: Math.floor(r() * 3),
    kasaya: monk && r() < 0.5,
    manyi: !monk && r() < 0.25,
    mala: r() < 0.5 ? 'wrist' : r() < 0.5 ? 'neck' : 'none',
  } as AvatarConfig;
}

function shuffle<T>(a: T[], r: () => number) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

interface Npc { id: string; cushion: number; seat: number; config: AvatarConfig; phase: number }

let cache: { k: string; hall: Npc[]; chantang: Npc[]; slot: Slot } | null = null;
/** 当前时辰的常驻同修名单（同一时辰内不变） */
export function crowdRoster() {
  const { slot, key } = crowdSlot();
  const real = others.size;
  const scale = isPhone ? 0.6 : 1;
  const nh = Math.max(2, Math.round(HALL_COUNT[slot] * scale) - real);
  const nc = Math.max(1, Math.round(CHANTANG_COUNT[slot] * scale) - Math.floor(real / 2));
  const k = `${key}|${nh}|${nc}`;
  if (cache?.k === k) return cache;
  const r = rng(key);
  // 前排、靠中间的蒲团先坐满，看起来更自然
  const order = HALL.cushions.map((c, i) => ({ i, w: i === MAIN_CUSHION ? 1e9 : Math.abs(c.x) * 0.25 + (c.z - HALL.cushions[0].z) * 0.5 + r() * 2.2 })).sort((a, b) => a.w - b.w).map((o) => o.i);
  const hall = order.slice(0, Math.min(nh, order.length - 4)).map((cushion, n) => ({ id: 'h' + n, cushion, seat: -1, config: npcAvatar(r, 0.15), phase: r() }));
  // 禅堂：座位 0 留给自己独修，其余随机
  const seats = shuffle(CHANTANG.seats.map((_, i) => i).slice(1), r);
  const chantang = seats.slice(0, nc).map((seat, n) => ({ id: 'c' + n, cushion: -1, seat, config: npcAvatar(r, 0.4), phase: r() }));
  cache = { k, hall, chantang, slot };
  return cache;
}

/** 某个蒲团上是否坐着常驻同修 */
export function npcOnCushion(i: number) {
  return crowdRoster().hall.some((n) => n.cushion === i);
}

/** 独修一支香时，常驻同修一起行香：返回包括他们在内的座位表 */
export function soloSeatsWithCrowd() {
  return [0, ...crowdRoster().chantang.map((n) => n.seat)].sort((a, b) => a - b);
}

export function Crowd() {
  const [, setVer] = useState(0);
  const key = useRef(crowdRoster().k);
  // 每 20 秒看一下时辰或在线人数是否变了
  const last = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 20) return;
    last.current = clock.elapsedTime;
    const k = crowdRoster().k;
    if (k !== key.current) { key.current = k; setVer((x) => x + 1); }
  });
  const roster = crowdRoster();
  return (
    <group>
      {roster.hall.map((n) => <HallNpc key={roster.k + n.id} n={n} slot={roster.slot} />)}
      {roster.chantang.map((n) => <ChantangNpc key={roster.k + n.id} n={n} />)}
    </group>
  );
}

/** 动作变了才重渲染（动作本身由 Avatar 的混合器播放） */
function useAnimState(initial: Anim) {
  const [anim, setAnim] = useState<Anim>(initial);
  const ref = useRef(initial);
  return { anim, set: (a: Anim) => { if (a !== ref.current) { ref.current = a; setAnim(a); } } };
}

/** 大殿：早晚课合掌随众诵经；平日多是静坐，隔一阵礼佛三拜（每人错开，不连着拜） */
function HallNpc({ n, slot }: { n: Npc; slot: Slot }) {
  const g = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const anim = useAnimState('sit');
  const y = useRef(CUSHION_TOP);
  const c = HALL.cushions[n.cushion];
  const cycle = slot === 'zaoke' || slot === 'wanke' ? 150 : slot === 'night' ? 900 : 300; // 秒
  useFrame((_, dt) => {
    if (!g.current) return;
    // 真人坐到这个蒲团上了（比如时辰刚换），常驻同修就让开
    const taken = local.cushion === n.cushion || [...others.values()].some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.45);
    g.current.visible = !taken;
    const sec = now() / 1000 + n.phase * cycle;
    const inCycle = sec % cycle;
    let a: Anim;
    if (inCycle < LIBAI_MS / 1000) { a = 'libai'; progress.current = Math.min(0.999, inCycle / (LIBAI_MS / 1000)); }
    else if (slot === 'zaoke' || slot === 'wanke') a = inCycle < cycle * 0.6 ? 'heshi' : 'sit';
    else a = 'sit';
    // 合掌是站姿动作；坐着诵经时用坐姿（跏趺坐），只在早晚课站班时合掌
    const targetY = a === 'libai' ? HALL_FLOOR + 0.15 : a === 'heshi' ? CUSHION_TOP : CUSHION_TOP;
    y.current += (targetY - y.current) * Math.min(1, dt * 6);
    g.current.position.set(c.x, y.current, c.z);
    anim.set(a);
  });
  return (
    <group ref={g} rotation-y={Math.PI} position={[c.x, CUSHION_TOP, c.z]}>
      <Suspense fallback={null}><Avatar config={n.config} anim={anim.anim} progressRef={progress} crowd /></Suspense>
    </group>
  );
}

/** 禅堂：平时在单上静坐；自己独修一支香时，常驻同修随众行香、坐香 */
function ChantangNpc({ n }: { n: Npc }) {
  const g = useRef<THREE.Group>(null);
  const walkPh = useRef(0);
  const anim = useAnimState('sit');
  const [sx, sz, sry] = CHANTANG.seats[n.seat];
  const cur = useRef({ x: sx, z: sz, y: CHANTANG_SEAT_Y, ry: sry });
  useFrame((_, dt) => {
    if (!g.current) return;
    const st = useStore.getState();
    const t = now();
    const mine = mySession();
    let a: Anim = 'sit';
    let target = { x: sx, z: sz, y: CHANTANG_SEAT_Y, ry: sry };
    if (mine && mine.plan.mode === 'solo') {
      const pose = sessionPose(mine.plan, n.seat, soloSeatsWithCrowd(), t);
      if (pose) { target = pose; a = pose.anim; if (a === 'walk') walkPh.current = walkPhase(mine.plan, t) + n.phase * 3; }
    }
    // 群体共修里真人用了这个座位，就让开
    g.current.visible = !(st.groupPlan && st.groupSeats.includes(n.seat));
    const k = a === 'walk' ? 1 : Math.min(1, dt * 5);
    const p = cur.current;
    p.x += (target.x - p.x) * k; p.z += (target.z - p.z) * k; p.y += (target.y - p.y) * k;
    let d = target.ry - p.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); p.ry += d * k;
    g.current.position.set(p.x, p.y, p.z); g.current.rotation.y = p.ry;
    anim.set(a);
  });
  return (
    <group ref={g} position={[sx, CHANTANG_SEAT_Y, sz]} rotation-y={sry}>
      <Suspense fallback={null}><Avatar config={n.config} anim={anim.anim} walkPhaseRef={walkPh} crowd /></Suspense>
    </group>
  );
}


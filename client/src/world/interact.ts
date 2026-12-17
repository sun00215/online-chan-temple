// 靠近交互：走到某个地方或物品旁边，动作栏上方就冒出对应的按钮（参考 Sansa）。
// 例如走近禅堂坐单出现“坐下”，走近石凳出现“坐下歇息”，走近钟楼出现“撞钟”，走近经幢出现“绕幢三匝”。
// 点按钮后自己走到位再做，途中可停止。按钮和地上的提示圈都由这里的列表决定。
import { local, useStore, others, mySession, now } from '../store';
import { zoneAt, LAYOUT } from '../../../shared/layout';
import { phaseAt } from '../../../shared/session';
import { CHANTANG, COURTYARD, DECOR, HALL, TOWERS, TOWER_H, MAIN_CUSHION } from './plan';
import { goToInstrument } from './towers';
import { CATS, catState, nearestCat, petCat } from './Cats';
import { goTo, followPoints, sitPerch, isSeated, gesture, requestCushion, nearestFreeCushion, cushionOccupied, isPetting } from './Player';
import { crowdRoster } from './Crowd';
import { intentIncense, intentChant, intentSit } from './intents';
import { play } from '../audio';

export interface Interactable {
  id: string;
  label: string;
  /** 提示圈画在哪里 */
  x: number; z: number; y?: number;
  /** 多近才出现 */
  r: number;
  run: () => void;
}

const CHANTANG_SEAT_Y = 0.5 + 0.45 + 0.16;
const BENCH_Y = 0.49;

function busy() {
  const st = useStore.getState();
  return !!mySession() || st.chanting || !!st.selfSit || local.locked || !!local.step;
}

function seatTaken(i: number) {
  if (i === 0) return false; // 0 号留给自己独修
  if (crowdRoster().chantang.some((n) => n.seat === i)) return true;
  const [x, z] = CHANTANG.seats[i];
  return [...others.values()].some((o) => Math.hypot(o.x - x, o.z - z) < 0.5);
}

function chantangClosed() {
  const g = useStore.getState().groupPlan;
  const p = g ? phaseAt(g, now()) : null;
  return !!p && (p.phase === 'zhijing' || p.phase === 'zuoxiang' || p.phase === 'xingxiang');
}

/** 禅堂坐单：走到座前，坐上去 */
function sitChantang(i: number) {
  const [sx, sz, sry] = CHANTANG.seats[i];
  const ex = sx + Math.sin(sry) * 1.5, ez = sz + Math.cos(sry) * 1.5;
  goTo(ex, ez, {
    label: '坐单', ry: sry + Math.PI,
    onArrive: () => {
      sitPerch({ kind: 'chantang', idx: i, x: sx, z: sz, y: CHANTANG_SEAT_Y, ry: sry, exit: { x: ex, z: ez } });
      useStore.getState().say('在禅堂坐单上坐下。可点“静坐”开始计时，动一下即起身');
    },
  });
}

function sitBench(i: number) {
  const [bx, bz, bry] = DECOR.benches[i];
  const ex = bx + Math.sin(bry) * 0.95, ez = bz + Math.cos(bry) * 0.95;
  goTo(ex, ez, {
    label: '石凳', ry: bry + Math.PI,
    onArrive: () => sitPerch({ kind: 'bench', idx: i, x: bx, z: bz, y: BENCH_Y, ry: bry, exit: { x: ex, z: ez } }),
  });
}

/** 右绕三匝：顺时针（俯视），佛塔、经幢在自己右手边 */
function circle(cx: number, cz: number, r: number, label: string, laps = 3) {
  const pts: { x: number; z: number }[] = [];
  const n = 16;
  for (let k = 0; k <= n * laps; k++) {
    const a = Math.PI + (k / n) * Math.PI * 2; // 从南面开始
    pts.push({ x: cx + r * Math.sin(a), z: cz - r * Math.cos(a) });
  }
  goTo(pts[0].x, pts[0].z, {
    label,
    onArrive: () => {
      followPoints(pts, { label: `${label} · 右绕三匝`, onArrive: () => { gesture('heshi'); useStore.getState().say('右绕三匝圆满'); } });
    },
  });
}

/** 当前位置附近可以做的事，按远近排序 */
export function nearby(): Interactable[] {
  const out: (Interactable & { d: number })[] = [];
  if (busy()) return [];
  const seated = isSeated();
  const zone = zoneAt(local.x, local.z);
  const push = (it: Interactable) => { const d = Math.hypot(local.x - it.x, local.z - it.z); if (d < it.r) out.push({ ...it, d }); };

  if (!seated) {
    // 禅堂坐单
    if (zone === 'chantang' && !chantangClosed()) {
      CHANTANG.seats.forEach(([x, z], i) => {
        if (!seatTaken(i)) push({ id: 'seat' + i, label: '坐下', x, z, y: CHANTANG_SEAT_Y - 0.15, r: 2.8, run: () => sitChantang(i) });
      });
      const S = CHANTANG.shrine;
      push({ id: 'shengseng', label: '问讯圣僧', x: S.x + 1.3, z: S.z, y: 0.5, r: 2.6, run: () => goTo(S.x + 2.1, S.z, { label: '圣僧龛', ry: -Math.PI / 2, onArrive: () => gesture('wenxun') }) });
    }
    // 大殿蒲团
    if (zone === 'hall') {
      HALL.cushions.forEach((c, i) => {
        if (!cushionOccupied(i)) push({ id: 'cushion' + i, label: i === MAIN_CUSHION ? '到正中拜垫' : '坐上蒲团', x: c.x, z: c.z - 0.3, y: 1.17, r: 1.3, run: () => requestCushion(i) });
      });
    }
    // 石凳
    DECOR.benches.forEach(([x, z], i) => push({ id: 'bench' + i, label: '坐下歇息', x, z, y: 0.02, r: 2.4, run: () => sitBench(i) }));
    // 香炉、钟楼、经幢、放生池、天王殿弥勒
    const B = COURTYARD.burner;
    push({ id: 'burner', label: '上香', x: B.x, z: B.z, y: 0.02, r: 4.2, run: intentIncense });
    // 小猫
    const ci = nearestCat(2.4);
    if (ci >= 0 && !isPetting()) { const c = catState[ci]; push({ id: 'cat' + ci, label: '摸摸' + CATS[ci].name, x: c.x, z: c.z, y: c.y + 0.02, r: 2.4, run: () => petCat(ci) }); }
    // 钟楼、鼓楼：地上靠近石阶可以登楼；楼上走近大钟、大鼓可以敲
    for (const t of TOWERS) {
      const name = t.kind === 'bell' ? '钟' : '鼓';
      if (local.y > TOWER_H - 0.4) {
        push({ id: 'tw-' + t.kind, label: t.kind === 'bell' ? '撞钟' : '击鼓', x: t.stand.x, z: t.stand.z, y: TOWER_H + 0.02, r: 3.2, run: () => goToInstrument(t.kind) });
      } else {
        const bx = (t.stairX0 + t.stairX1) / 2, bz = t.steps[t.steps.length - 1].z1 + 0.6;
        push({ id: 'up-' + t.kind, label: '登' + name + '楼', x: bx, z: bz, y: 0.02, r: 3.4, run: () => goToInstrument(t.kind) });
      }
    }
    DECOR.jingchuang.forEach(([x, z], i) => push({ id: 'jc' + i, label: '绕幢三匝', x, z, y: 0.02, r: 3.2, run: () => circle(x, z, 1.7, '经幢') }));
    const P = COURTYARD.pond;
    for (const side of [-1, 1]) {
      const x = side * 3, z = P.z1 + 0.9;
      push({ id: 'pond' + side, label: '池边静观', x, z, y: 0.02, r: 2.6, run: () => goTo(x, z, { label: '放生池', ry: Math.PI, onArrive: () => useStore.getState().say('池水清浅，锦鲤自在') }) });
    }
    const T = LAYOUT.tianwang;
    if (zone === 'tianwang') {
      push({ id: 'mile', label: '问讯', x: T.cx, z: T.cz + 3.0, y: 0.62, r: 3.2, run: () => goTo(T.cx, T.cz + 3.1, { label: '弥勒菩萨', ry: Math.PI, onArrive: () => gesture('wenxun') }) });
      push({ id: 'weituo', label: '问讯', x: T.cx, z: T.cz - 2.2, y: 0.62, r: 3.0, run: () => goTo(T.cx, T.cz - 2.4, { label: '韦驮菩萨', ry: 0, onArrive: () => gesture('wenxun') }) });
    }
  }
  out.sort((a, b) => a.d - b.d);
  // 同类只留最近一个（例如几排蒲团只显示一个“坐上蒲团”）
  const seen = new Set<string>();
  const res: Interactable[] = out.filter((it) => (seen.has(it.label) ? false : (seen.add(it.label), true)));

  // 在大殿里站着：不必找蒲团，直接点诵经、静坐（自动走到空蒲团）
  if (!seated && zone === 'hall') {
    if (nearestFreeCushion(999) >= 0) {
      res.push({ id: 'h-chant', label: '诵经', x: NaN, z: NaN, r: 0, run: intentChant });
      res.push({ id: 'h-sit', label: '静坐', x: NaN, z: NaN, r: 0, run: intentSit });
    }
  }
  return res;
}

/** 当前最靠前的那个，用来在地上画提示圈 */
export const highlight = { item: null as Interactable | null };

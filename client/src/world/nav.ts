// 寻路：用和碰撞同一份数据（plan.ts 的 COLLIDERS / THRESHOLDS）建一张 0.5 米的网格，A* 找路，
// 再拉直成几段折线。过门时一定正对门槛走，这样会触发跨门槛动作，不会斜着穿过去。
import { COLLIDERS, THRESHOLDS, OUTER, type Threshold } from './plan';
import { LAYOUT } from '../../../shared/layout';

const CELL = 0.5;
const R = 0.32 + 0.12; // 人物半径 + 余量
const X0 = Math.min(LAYOUT.wall.x0, OUTER.x0) - 1, X1 = Math.max(LAYOUT.wall.x1, OUTER.x1) + 1;
const Z0 = Math.min(LAYOUT.wall.z0, OUTER.z0) - 1, Z1 = Math.max(LAYOUT.wall.z1, OUTER.z1) + 1;
const NX = Math.ceil((X1 - X0) / CELL), NZ = Math.ceil((Z1 - Z0) / CELL);

/** 0 可走，1 不可走，2 门槛（可走，但拉直路线时当作障碍） */
let grid: Uint8Array | null = null;
const doorOf = new Map<number, Threshold>();

function cx(i: number) { return X0 + (i + 0.5) * CELL; }
function cz(j: number) { return Z0 + (j + 0.5) * CELL; }
function ci(x: number) { return Math.floor((x - X0) / CELL); }
function cj(z: number) { return Math.floor((z - Z0) / CELL); }

function walkableArea(x: number, z: number) {
  const w = LAYOUT.wall;
  const inside = x > w.x0 + 0.3 && x < w.x1 - 0.3 && z > w.z0 + 0.3 && z < w.z1 - 0.3;
  const outer = x > OUTER.x0 + 0.3 && x < OUTER.x1 - 0.3 && z > OUTER.z0 - 2 && z < OUTER.z1 - 0.3;
  return inside || outer;
}

function build() {
  grid = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = cx(i), z = cz(j);
    let v = walkableArea(x, z) ? 0 : 1;
    if (!v) for (const c of COLLIDERS) if (x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R) { v = 1; break; }
    grid[j * NX + i] = v;
  }
  // 门槛格：沿门的法线方向打通一条通道，左右两边留墙
  for (const th of THRESHOLDS) {
    const mx = (th.x0 + th.x1) / 2, mz = (th.z0 + th.z1) / 2;
    const half = (th.nx !== 0 ? th.z1 - th.z0 : th.x1 - th.x0) / 2 - 0.25;
    for (let d = -1.0; d <= 1.0; d += CELL / 2) for (let l = -half; l <= half; l += CELL / 2) {
      const x = mx + th.nx * d + (th.nx === 0 ? l : 0), z = mz + th.nz * d + (th.nz === 0 ? l : 0);
      const i = ci(x), j = cj(z);
      if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
      const k = j * NX + i;
      if (Math.abs(d) < 0.45) { grid[k] = 2; doorOf.set(k, th); }
      else if (grid[k] === 1 && Math.abs(d) <= 0.75) grid[k] = 0;
    }
  }
}

function g() { if (!grid) build(); return grid!; }

export function isFree(x: number, z: number) {
  const i = ci(x), j = cj(z);
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return false;
  return g()[j * NX + i] === 0;
}

/** 最近的可走格（目标点落在障碍里时用） */
function nearestFree(x: number, z: number, maxR = 4) {
  if (isFree(x, z)) return { x, z };
  for (let r = CELL; r <= maxR; r += CELL) {
    for (let a = 0; a < 16; a++) {
      const px = x + Math.cos((a / 16) * Math.PI * 2) * r, pz = z + Math.sin((a / 16) * Math.PI * 2) * r;
      if (isFree(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

/** 两点之间直线是否全程可走（不穿门槛） */
function los(ax: number, az: number, bx: number, bz: number) {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(d / 0.2);
  for (let k = 1; k < n; k++) {
    const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
    if (!isFree(x, z)) return false;
  }
  return true;
}

function smooth(pts: { x: number; z: number }[]) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !los(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

export interface Route { points: { x: number; z: number }[] }

/** 找一条从 (ax,az) 到 (bx,bz) 的路。找不到返回 null。 */
export function findPath(ax: number, az: number, bx: number, bz: number): Route | null {
  const G = g();
  const s = nearestFree(ax, az, 1.5) ?? { x: ax, z: az };
  const t = nearestFree(bx, bz);
  if (!t) return null;
  const si = ci(s.x), sj = cj(s.z), ti = ci(t.x), tj = cj(t.z);
  if (si < 0 || sj < 0 || si >= NX || sj >= NZ) return null;
  const N = NX * NZ;
  const gs = new Float32Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const start = sj * NX + si, goal = tj * NX + ti;
  // 二叉堆
  const heap: number[] = [], hf: number[] = [];
  const push = (k: number, f: number) => {
    heap.push(k); hf.push(f);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (hf[p] <= hf[c]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; [hf[p], hf[c]] = [hf[c], hf[p]]; c = p; }
  };
  const pop = () => {
    const top = heap[0]; const lk = heap.pop()!, lf = hf.pop()!;
    if (heap.length) {
      heap[0] = lk; hf[0] = lf;
      let c = 0;
      for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && hf[l] < hf[m]) m = l; if (r < heap.length && hf[r] < hf[m]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; [hf[m], hf[c]] = [hf[c], hf[m]]; c = m; }
    }
    return top;
  };
  const h = (k: number) => { const i = k % NX, j = (k / NX) | 0; const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  gs[start] = 0; push(start, h(start));
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let found = false, iter = 0;
  while (heap.length && iter++ < 60000) {
    const k = pop();
    if (k === goal) { found = true; break; }
    if (closed[k]) continue;
    closed[k] = 1;
    const i = k % NX, j = (k / NX) | 0;
    const inDoor = G[k] === 2;
    for (const [di, dj, c] of DIRS) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
      const nk = nj * NX + ni;
      if (G[nk] === 1 || closed[nk]) continue;
      // 门槛里只能沿门的法线方向走；斜走不切墙角
      if (di && dj && (G[j * NX + ni] === 1 || G[nj * NX + i] === 1 || G[nk] === 2 || inDoor)) continue;
      if (G[nk] === 2 || inDoor) {
        const th = doorOf.get(G[nk] === 2 ? nk : k)!;
        if ((th.nx !== 0 && dj !== 0) || (th.nz !== 0 && di !== 0)) continue;
      }
      const ng = gs[k] + c;
      if (ng < gs[nk]) { gs[nk] = ng; from[nk] = k; push(nk, ng + h(nk)); }
    }
  }
  if (!found) return null;
  const cells: number[] = [];
  for (let k = goal; k !== -1; k = from[k]) cells.push(k);
  cells.reverse();

  // 按门槛切段：每段各自拉直，过门处插入门前、门后两个点
  const out: { x: number; z: number }[] = [];
  let seg: { x: number; z: number }[] = [{ x: s.x, z: s.z }];
  for (let n = 0; n < cells.length; n++) {
    const k = cells[n];
    if (G[k] === 2) {
      const th = doorOf.get(k)!;
      const prev = cells[Math.max(0, n - 1)];
      const px = cx(prev % NX), pz = cz((prev / NX) | 0);
      const mx = (th.x0 + th.x1) / 2, mz = (th.z0 + th.z1) / 2;
      const sgn = Math.sign((px - mx) * th.nx + (pz - mz) * th.nz) || 1;
      // 横向对准门洞中线（略偏向原来的位置，但不贴门框）
      const latHalf = (th.nx !== 0 ? th.z1 - th.z0 : th.x1 - th.x0) / 2 - 0.45;
      const lat = th.nx !== 0 ? Math.max(-latHalf, Math.min(latHalf, pz - mz)) : Math.max(-latHalf, Math.min(latHalf, px - mx));
      const ox = th.nx === 0 ? lat : 0, oz = th.nz === 0 ? lat : 0;
      const pre = { x: mx + ox + th.nx * sgn * 0.95, z: mz + oz + th.nz * sgn * 0.95 };
      const post = { x: mx + ox - th.nx * sgn * 0.95, z: mz + oz - th.nz * sgn * 0.95 };
      seg.push(pre);
      out.push(...smooth(seg));
      seg = [post];
      while (n + 1 < cells.length && G[cells[n + 1]] === 2) n++;
      continue;
    }
    seg.push({ x: cx(k % NX), z: cz((k / NX) | 0) });
  }
  seg.push({ x: t.x, z: t.z });
  out.push(...smooth(seg));
  // 去掉起点和离得太近的点
  const pts = out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z) > 0.05);
  pts.shift();
  return { points: pts };
}

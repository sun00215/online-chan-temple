// 寺院的建筑清单、碰撞体、门槛和地面高度，全部由这里的数据生成。
// 改布局只改这里，场景和碰撞会一起变。
import { LAYOUT, CHANTANG_SEATS, type Box, rectBox } from '../../../shared/layout';

export type Side = 'n' | 's' | 'e' | 'w';
export interface Door { side: Side; offset: number; width: number; closed?: boolean; reserved?: string }
export interface BuildingSpec {
  id: string; name: string;
  cx: number; cz: number; w: number; d: number;
  wallH: number; platformH: number;
  roof: 'hip' | 'double';
  roofColor: string; wallColor: string;
  doors: Door[];
  interior: boolean;      // 是否可以进入
  painted?: boolean;      // 檐下彩绘梁枋（大殿等）
}

const WALL_T = 0.4;

export const BUILDINGS: BuildingSpec[] = [
  { id: 'shanmen', name: '山门', ...at(LAYOUT.shanmen), wallH: 5, platformH: 0.5, roof: 'hip', roofColor: '#5f6d7a', wallColor: '#c7503f',
    doors: [{ side: 's', offset: 0, width: 2.6 }, { side: 's', offset: -4.2, width: 2 }, { side: 's', offset: 4.2, width: 2 },
            { side: 'n', offset: 0, width: 2.6 }, { side: 'n', offset: -4.2, width: 2 }, { side: 'n', offset: 4.2, width: 2 }], interior: true },
  { id: 'tianwang', name: '天王殿', ...at(LAYOUT.tianwang), wallH: 5.5, platformH: 0.6, roof: 'hip', roofColor: '#5f6d7a', wallColor: '#c7503f',
    doors: [{ side: 's', offset: -4, width: 2.2 }, { side: 's', offset: 4, width: 2.2 }, { side: 's', offset: 0, width: 2.6, closed: true, reserved: '中门平日不开，请走两侧门' },
            { side: 'n', offset: -4, width: 2.2 }, { side: 'n', offset: 4, width: 2.2 }], interior: true, painted: true },
  { id: 'hall', name: '大雄宝殿', ...at(LAYOUT.hall), wallH: 7.5, platformH: 1.0, roof: 'double', roofColor: '#e3a83c', wallColor: '#b8433a',
    doors: [{ side: 's', offset: 0, width: 3.2, closed: true, reserved: '中门留给住持，请从两侧门进殿' },
            { side: 's', offset: -6.5, width: 2.4 }, { side: 's', offset: 6.5, width: 2.4 }], interior: true, painted: true },
  { id: 'chantang', name: '禅堂', ...at(LAYOUT.chantang), wallH: 5.5, platformH: 0.5, roof: 'hip', roofColor: '#4f5b66', wallColor: '#b98a5e',
    doors: [{ side: 'e', offset: -2, width: 2.2 }, { side: 'e', offset: 5.6, width: 1.2 }], interior: true },
  // 以下首版只做外观
  { id: 'fatang', name: '法堂', cx: 0, cz: -38, w: 20, d: 8, wallH: 6, platformH: 0.8, roof: 'hip', roofColor: '#5f6d7a', wallColor: '#c7503f',
    doors: [{ side: 's', offset: 0, width: 3, closed: true }, { side: 's', offset: -5, width: 2.2, closed: true }, { side: 's', offset: 5, width: 2.2, closed: true }], interior: false, painted: true },
  { id: 'zhaitang', name: '斋堂', ...at(LAYOUT.zhaitang), wallH: 5, platformH: 0.5, roof: 'hip', roofColor: '#5f6d7a', wallColor: '#c7503f',
    doors: [{ side: 'w', offset: -2, width: 2.4, closed: true }, { side: 'w', offset: 3, width: 1.6, closed: true }], interior: false },
  { id: 'zushi', name: '祖师殿', cx: -24, cz: -28, w: 10, d: 12, wallH: 5, platformH: 0.5, roof: 'hip', roofColor: '#5f6d7a', wallColor: '#c7503f',
    doors: [{ side: 'e', offset: 0, width: 2.4, closed: true }], interior: false },
  { id: 'qielan', name: '伽蓝殿', cx: 24, cz: 14, w: 9, d: 7, wallH: 4.5, platformH: 0.4, roof: 'hip', roofColor: '#5f6d7a', wallColor: '#c7503f',
    doors: [{ side: 'w', offset: 0, width: 2.2, closed: true }], interior: false },
];

function at(b: { cx: number; cz: number; w: number; d: number }) { return { cx: b.cx, cz: b.cz, w: b.w, d: b.d }; }

export interface Collider extends Box { msg?: string; id?: string }
export interface Threshold extends Box { nx: number; nz: number }

export const COLLIDERS: Collider[] = [];
export const THRESHOLDS: Threshold[] = [];
/** 台基范围与高度，用来抬高人物 */
export const PLATFORMS: (Box & { h: number })[] = [];

function wallSegments(b: BuildingSpec, side: Side): { a: number; b: number }[] {
  // 沿这面墙的长度方向，去掉开着的门洞
  const len = side === 'n' || side === 's' ? b.w : b.d;
  const gaps = b.doors.filter((d) => d.side === side && !d.closed).map((d) => [d.offset - d.width / 2, d.offset + d.width / 2]).sort((p, q) => p[0] - q[0]);
  const segs: { a: number; b: number }[] = [];
  let cur = -len / 2;
  for (const [g0, g1] of gaps) { if (g0 > cur) segs.push({ a: cur, b: g0 }); cur = g1; }
  if (cur < len / 2) segs.push({ a: cur, b: len / 2 });
  return segs;
}

export function wallPieces(b: BuildingSpec) {
  const out: { side: Side; box: Box }[] = [];
  for (const side of ['n', 's', 'e', 'w'] as Side[]) {
    for (const s of wallSegments(b, side)) {
      let box: Box;
      if (side === 'n' || side === 's') {
        const z = b.cz + (side === 's' ? b.d / 2 : -b.d / 2);
        box = { x0: b.cx + s.a, x1: b.cx + s.b, z0: z - WALL_T / 2, z1: z + WALL_T / 2 };
      } else {
        const x = b.cx + (side === 'e' ? b.w / 2 : -b.w / 2);
        box = { x0: x - WALL_T / 2, x1: x + WALL_T / 2, z0: b.cz + s.a, z1: b.cz + s.b };
      }
      out.push({ side, box });
    }
  }
  return out;
}

export function doorBox(b: BuildingSpec, d: Door): Box & { nx: number; nz: number } {
  if (d.side === 'n' || d.side === 's') {
    const z = b.cz + (d.side === 's' ? b.d / 2 : -b.d / 2);
    return { x0: b.cx + d.offset - d.width / 2, x1: b.cx + d.offset + d.width / 2, z0: z - WALL_T / 2 - 0.15, z1: z + WALL_T / 2 + 0.15, nx: 0, nz: d.side === 's' ? 1 : -1 };
  }
  const x = b.cx + (d.side === 'e' ? b.w / 2 : -b.w / 2);
  return { x0: x - WALL_T / 2 - 0.15, x1: x + WALL_T / 2 + 0.15, z0: b.cz + d.offset - d.width / 2, z1: b.cz + d.offset + d.width / 2, nx: d.side === 'e' ? 1 : -1, nz: 0 };
}

/** 门前台阶的每一级：渲染（Temple.tsx）和地面高度（floorY）共用，人物上下台阶不再穿进石阶 */
export function stepBoxes(b: BuildingSpec, d: Door) {
  const n = Math.max(2, Math.round(b.platformH / 0.2));
  const h = b.platformH / n;
  const out: { x: number; z: number; w: number; d: number; h: number; box: Box }[] = [];
  for (let i = 0; i < n; i++) {
    const height = h * (n - i);
    const o = 1.2 + i * 0.36 + 0.18;
    let x = b.cx, z = b.cz, w = d.width + 0.8, dd = 0.36;
    if (d.side === 's') { x += d.offset; z += b.d / 2 + o; }
    else if (d.side === 'n') { x += d.offset; z -= b.d / 2 + o; }
    else if (d.side === 'e') { z += d.offset; x += b.w / 2 + o; [w, dd] = [dd, w]; }
    else { z += d.offset; x -= b.w / 2 + o; [w, dd] = [dd, w]; }
    out.push({ x, z, w, d: dd, h: height, box: rectBox(x, z, w, dd) });
  }
  return out;
}

for (const b of BUILDINGS) {
  PLATFORMS.push({ ...rectBox(b.cx, b.cz, b.w + 2.4, b.d + 2.4), h: b.platformH });
  for (const d of b.doors) for (const st of stepBoxes(b, d)) PLATFORMS.push({ ...st.box, h: st.h });
  if (!b.interior) { COLLIDERS.push({ ...rectBox(b.cx, b.cz, b.w, b.d), id: b.id }); continue; }
  for (const p of wallPieces(b)) COLLIDERS.push({ ...p.box, id: b.id });
  for (const d of b.doors) {
    const db = doorBox(b, d);
    if (d.closed) { if (d.reserved) COLLIDERS.push({ ...db, msg: d.reserved }); }
    else THRESHOLDS.push(db);
  }
}

// 围墙：山门处留缺口（由山门建筑本身封住两侧）
{
  const w = LAYOUT.wall, t = 0.6, sm = LAYOUT.shanmen;
  COLLIDERS.push({ x0: w.x0, x1: sm.cx - sm.w / 2, z0: w.z1 - t / 2, z1: w.z1 + t / 2 });
  COLLIDERS.push({ x0: sm.cx + sm.w / 2, x1: w.x1, z0: w.z1 - t / 2, z1: w.z1 + t / 2 });
  COLLIDERS.push({ x0: w.x0, x1: w.x1, z0: w.z0 - t / 2, z1: w.z0 + t / 2 });
  COLLIDERS.push({ x0: w.x0 - t / 2, x1: w.x0 + t / 2, z0: w.z0, z1: w.z1 });
  COLLIDERS.push({ x0: w.x1 - t / 2, x1: w.x1 + t / 2, z0: w.z0, z1: w.z1 });
}

// 寺外的边界（不让人走远）
export const OUTER: Box = { x0: -20, x1: 20, z0: LAYOUT.wall.z1, z1: 62 };

// ---- 大殿内部 ----
const H = LAYOUT.hall;
export const HALL = {
  buddha: { x: H.cx, z: H.cz - H.d / 2 + 3.2 },
  altar: { x: H.cx, z: H.cz - H.d / 2 + 6 },
  mainCushion: { x: H.cx, z: H.cz - H.d / 2 + 8.2 },
  /** 信众拜垫：东西两序，统一面向佛像（朝北） */
  cushions: [] as { x: number; z: number }[],
  arhats: [] as { x: number; z: number; ry: number }[],
};
// 东西两序各 4 排 × 4 列，常驻的同修（Crowd.tsx）也坐在这些蒲团上
for (let row = 0; row < 4; row++) {
  for (let col = 0; col < 4; col++) {
    const z = H.cz - H.d / 2 + 10 + row * 1.7;
    HALL.cushions.push({ x: H.cx - 3.2 - col * 1.6, z }); // 西序
    HALL.cushions.push({ x: H.cx + 3.2 + col * 1.6, z }); // 东序
  }
}
for (let i = 0; i < 9; i++) {
  const z = H.cz - H.d / 2 + 2 + i * 1.45;
  HALL.arhats.push({ x: H.cx - H.w / 2 + 1, z, ry: Math.PI / 2 });
  HALL.arhats.push({ x: H.cx + H.w / 2 - 1, z, ry: -Math.PI / 2 });
}
COLLIDERS.push({ ...rectBox(HALL.buddha.x, HALL.buddha.z, 5, 4), msg: '佛像庄严，请在拜垫处礼拜' });
COLLIDERS.push({ ...rectBox(HALL.altar.x, HALL.altar.z, 5, 1.2) });
// 正中主拜垫：所有信众都可以来跪拜，排在蒲团表最后一个
HALL.cushions.push({ ...HALL.mainCushion });
export const MAIN_CUSHION = HALL.cushions.length - 1;
COLLIDERS.push({ x0: H.cx - H.w / 2, x1: H.cx - H.w / 2 + 2, z0: H.cz - H.d / 2, z1: H.cz + H.d / 2 - 3 });
COLLIDERS.push({ x0: H.cx + H.w / 2 - 2, x1: H.cx + H.w / 2, z0: H.cz - H.d / 2, z1: H.cz + H.d / 2 - 3 });

// ---- 禅堂内部 ----
const C = LAYOUT.chantang;
export const CHANTANG = {
  shrine: { x: C.cx - C.w / 2 + 0.9, z: C.cz },
  center: { x: C.cx + 0.6, z: C.cz },
  /** 行香路线：椭圆，顺时针 */
  loop: { rx: 3.2, rz: 4.6 },
  seats: CHANTANG_SEATS,
  /** 长单（广单）：沿墙的坐床 */
  benches: [
    { ...rectBox(C.cx, C.cz - C.d / 2 + 1.4, C.w - 1.2, 2.4), h: 0.45 },
    { ...rectBox(C.cx, C.cz + C.d / 2 - 1.4, C.w - 1.2, 2.4), h: 0.45 },
    { x0: C.cx - C.w / 2 + 0.2, x1: C.cx - C.w / 2 + 2.6, z0: C.cz - 6.6, z1: C.cz - 2.4, h: 0.45 },
    { x0: C.cx - C.w / 2 + 0.2, x1: C.cx - C.w / 2 + 2.6, z0: C.cz + 2.4, z1: C.cz + 6.6, h: 0.45 },
  ],
  door: rectBox(C.cx + C.w / 2, C.cz - 2, 1.4, 2.4),
  outside: { x: C.cx + C.w / 2 + 3, z: C.cz - 2 },
  sideOutside: { x: C.cx + C.w / 2 + 2.5, z: C.cz + 5.6 },
};
for (const b of CHANTANG.benches) COLLIDERS.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 });
COLLIDERS.push({ ...rectBox(CHANTANG.shrine.x + 0.5, CHANTANG.shrine.z, 2.6, 2.6), msg: '圣僧像前请问讯' });

// ---- 天王殿内部 ----
// 中央：弥勒（朝南）与韦驮（朝北）背靠背；东西两侧四大天王，留出 x=±4 两条通道
const T = LAYOUT.tianwang;
export const TIANWANG_KINGS = [
  { kind: 'chiguo' as const, x: T.cx + 6.6, z: T.cz + 2 },   // 东方持国
  { kind: 'zengzhang' as const, x: T.cx + 6.6, z: T.cz - 2 }, // 南方增长
  { kind: 'guangmu' as const, x: T.cx - 6.6, z: T.cz + 2 },  // 西方广目
  { kind: 'duowen' as const, x: T.cx - 6.6, z: T.cz - 2 },   // 北方多闻
];
COLLIDERS.push({ x0: T.cx - 1.9, x1: T.cx + 1.9, z0: T.cz - 1.6, z1: T.cz + 2.65, msg: '弥勒菩萨与韦驮菩萨' });
for (const k of TIANWANG_KINGS) COLLIDERS.push({ ...rectBox(k.x + Math.sign(k.x) * 0.2, k.z, 2.4, 2.0), msg: '四大天王' });

// ---- 庭院 ----
export type TreeKind = 'bai' | 'yinxing' | 'feng';
export const BRIDGE_HALF = 1.2;
export const COURTYARD = {
  burner: { x: LAYOUT.burner.cx, z: LAYOUT.burner.cz },
  trees: [
    { x: -7, z: 10, kind: 'bai' }, { x: 7, z: 10, kind: 'bai' }, { x: -7, z: -6, kind: 'yinxing' }, { x: 7, z: -6, kind: 'yinxing' },
    { x: -9, z: 30, kind: 'bai' }, { x: 9, z: 30, kind: 'bai' }, { x: -20, z: 26, kind: 'yinxing' }, { x: 20, z: 34, kind: 'bai' },
    { x: -18, z: 8, kind: 'bai' }, { x: 16, z: -16, kind: 'bai' }, { x: -16, z: -18, kind: 'bai' }, { x: -24, z: 38, kind: 'bai' },
    { x: 30, z: 36, kind: 'yinxing' }, { x: -31, z: -40, kind: 'bai' }, { x: 30, z: -30, kind: 'bai' },
    // 深秋：几棵红枫点缀
    { x: -24, z: -18, kind: 'feng' }, { x: 18, z: -28, kind: 'feng' }, { x: -20, z: 41, kind: 'feng' }, { x: 13, z: 41, kind: 'feng' },
    { x: -13, z: 11, kind: 'feng' },
  ] as { x: number; z: number; kind: TreeKind }[],
  pond: rectBox(0, 38, 8, 3.2),
  bell: { x: LAYOUT.bell.cx, z: LAYOUT.bell.cz },
  drum: { x: LAYOUT.drum.cx, z: LAYOUT.drum.cz },
};
COLLIDERS.push({ ...rectBox(COURTYARD.burner.x, COURTYARD.burner.z, 2.6, 2.6), msg: '香炉' });
// 斋堂东墙外：小猫的四个碗（Cats.tsx 的 BOWLS）
COLLIDERS.push({ x0: 37.6, x1: 38.0, z0: -5.4, z1: -2.6, msg: '小猫的碗，别踢翻了' });
COLLIDERS.push({ ...rectBox(COURTYARD.burner.x + 2.4, COURTYARD.burner.z, 1.0, 0.7), msg: '烛台' });
for (const t of COURTYARD.trees) COLLIDERS.push(rectBox(t.x, t.z, 1, 1));
// 放生池中间架一座石平桥，两边是水
COLLIDERS.push({ ...COURTYARD.pond, x1: -BRIDGE_HALF }, { ...COURTYARD.pond, x0: BRIDGE_HALF });
PLATFORMS.push({ x0: -BRIDGE_HALF, x1: BRIDGE_HALF, z0: COURTYARD.pond.z0 - 0.8, z1: COURTYARD.pond.z1 + 0.8, h: 0.4 });

// ---- 钟楼、鼓楼：砖台上建楼阁，靠中轴一侧有一道石阶登楼 ----
// 台高 TOWER_H；石阶从南往北升，到顶是一段平台，从平台进楼。台面四周有栏杆（碰撞体同时挡住地面上的人）。
export const TOWER_H = 3.4;
const STEP_N = 17, STEP_D = 0.34, STAIR_W = 2.0, LANDING = 2.0, EDGE = 0.2;
export interface Tower {
  kind: 'bell' | 'drum'; x: number; z: number; side: -1 | 1;
  stairX0: number; stairX1: number; landingZ0: number; landingZ1: number;
  steps: { z0: number; z1: number; h: number }[];
  /** 敲钟 / 击鼓时人站的位置 */
  stand: { x: number; z: number; ry: number };
}
export const TOWERS: Tower[] = (['bell', 'drum'] as const).map((kind) => {
  const c = kind === 'bell' ? COURTYARD.bell : COURTYARD.drum;
  const side = (c.x > 0 ? -1 : 1) as -1 | 1; // 石阶在朝中轴的一侧
  const inner = c.x + side * 3;
  const stairX0 = Math.min(inner, inner + side * STAIR_W), stairX1 = Math.max(inner, inner + side * STAIR_W);
  const landingZ0 = c.z - 3, landingZ1 = c.z - 3 + LANDING;
  const steps = Array.from({ length: STEP_N - 1 }, (_, i) => ({ z0: landingZ1 + i * STEP_D, z1: landingZ1 + (i + 1) * STEP_D, h: TOWER_H - (i + 1) * (TOWER_H / STEP_N) }));
  const stand = kind === 'bell' ? { x: c.x, z: c.z + 2.3, ry: Math.PI } : { x: c.x, z: c.z + 1.55, ry: Math.PI };
  return { kind, x: c.x, z: c.z, side, stairX0, stairX1, landingZ0, landingZ1, steps, stand };
});
for (const t of TOWERS) {
  const name = t.kind === 'bell' ? '钟楼' : '鼓楼';
  const x0 = t.x - 3, x1 = t.x + 3, z0 = t.z - 3, z1 = t.z + 3;
  PLATFORMS.push({ x0, x1, z0, z1, h: TOWER_H });
  PLATFORMS.push({ x0: t.stairX0, x1: t.stairX1, z0: t.landingZ0, z1: t.landingZ1, h: TOWER_H });
  for (const st of t.steps) PLATFORMS.push({ x0: t.stairX0, x1: t.stairX1, z0: st.z0, z1: st.z1, h: st.h });
  const sideX = t.side < 0 ? x0 : x1, farX = t.side < 0 ? x1 : x0, outX = t.side < 0 ? t.stairX0 : t.stairX1;
  const msg = name + '：从侧面的石阶登楼';
  // 台面四周栏杆（靠石阶一侧在平台处留口）
  COLLIDERS.push({ x0: farX - EDGE / 2, x1: farX + EDGE / 2, z0, z1, msg });
  COLLIDERS.push({ x0: sideX - EDGE / 2, x1: sideX + EDGE / 2, z0: t.landingZ1, z1, msg });
  COLLIDERS.push({ x0: Math.min(x0, outX), x1: Math.max(x1, outX), z0: z0 - EDGE / 2, z1: z0 + EDGE / 2, msg });
  COLLIDERS.push({ x0, x1, z0: z1 - EDGE / 2, z1: z1 + EDGE / 2, msg });
  // 石阶外侧的护墙
  COLLIDERS.push({ x0: outX - EDGE / 2, x1: outX + EDGE / 2, z0, z1: t.steps[t.steps.length - 1].z1 });
  // 楼上的柱子和法器
  for (const [dx, dz] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) COLLIDERS.push(rectBox(t.x + dx, t.z + dz, 0.4, 0.4));
  if (t.kind === 'bell') {
    COLLIDERS.push({ ...rectBox(t.x, t.z, 1.6, 1.6), msg: '大钟' });
    COLLIDERS.push({ x0: t.x - 0.2, x1: t.x + 0.2, z0: t.z + 0.8, z1: t.z + 1.8, msg: '撞木' });
  } else {
    COLLIDERS.push({ ...rectBox(t.x, t.z, 2.0, 1.2), msg: '大鼓' });
  }
}

/** 深秋陈设：石灯、经幢、石凳、菊花盆（都有碰撞） */
export const DECOR = {
  lanterns: [[-2.8, 14], [2.8, 14], [-2.8, -4], [2.8, -4], [-2.8, 32], [2.8, 32], [-5.6, 37], [5.6, 37], [-2.8, -9.5], [2.8, -9.5], [21, -11.5], [21, 3.5], [-16, -14.5], [-16, 6.5]] as [number, number][],
  /** 经幢：大殿前东西各一 */
  jingchuang: [[-5, -8], [5, -8]] as [number, number][],
  /** 石凳：x, z, 朝向 */
  benches: [[-9.6, -6, Math.PI / 2], [9.6, -6, -Math.PI / 2], [-9.6, 10, Math.PI / 2], [9.6, 10, -Math.PI / 2], [-26, 18, 0], [-7.6, 41.6, Math.PI / 2]] as [number, number, number][],
  /** 菊花盆 */
  mums: [[-3.4, -10.6], [3.4, -10.6], [-4.3, -10.6], [4.3, -10.6], [-1.8, 0.2], [1.8, 0.2], [-1.8, 3.8], [1.8, 3.8], [-5.2, 26.6], [5.2, 26.6]] as [number, number][],
  bamboo: [[-31, 30], [37, 25], [-31, -20], [-30, 14], [37, -30]] as [number, number][],
};
for (const [x, z] of DECOR.lanterns) COLLIDERS.push(rectBox(x, z, 0.8, 0.8));
for (const [x, z] of DECOR.jingchuang) COLLIDERS.push({ ...rectBox(x, z, 1.6, 1.6), msg: '经幢：刻《佛顶尊胜陀罗尼经》' });
for (const [x, z, ry] of DECOR.benches) COLLIDERS.push(Math.abs(Math.sin(ry)) > 0.5 ? rectBox(x, z, 0.6, 1.8) : rectBox(x, z, 1.8, 0.6));
for (const [x, z] of DECOR.mums) COLLIDERS.push(rectBox(x, z, 0.6, 0.6));
for (const [x, z] of DECOR.bamboo) COLLIDERS.push(rectBox(x, z, 3, 3));

export function floorY(x: number, z: number) {
  let y = 0;
  for (const p of PLATFORMS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) y = Math.max(y, p.h);
  return y;
}

/** 地图上的地点：点一下沿路走过去（不是瞬移）。ry 是到了以后面朝的方向 */
export const WAYPOINTS = [
  { id: 'shanmen', label: '山门', x: 0, z: 52, ry: Math.PI },
  { id: 'pond', label: '放生池', x: -1.5, z: 34.6, ry: 0 },
  { id: 'bell', label: '钟楼', x: 14, z: 29.6, ry: 0 },
  { id: 'drum', label: '鼓楼', x: -14, z: 29.6, ry: 0 },
  { id: 'tianwang', label: '天王殿', x: -4, z: 22, ry: Math.PI },
  { id: 'burner', label: '香炉', x: 0, z: 4.4, ry: Math.PI },
  { id: 'courtyard', label: '银杏树下', x: -5, z: -4.5, ry: -Math.PI / 2 },
  { id: 'hall', label: '大雄宝殿', x: H.cx - 6.5, z: H.cz + H.d / 2 - 1.3, ry: Math.PI },
  { id: 'chantang', label: '禅堂', x: C.cx + C.w / 2 - 2.5, z: C.cz - 2, ry: -Math.PI / 2 },
  { id: 'zushi', label: '祖师殿', x: -17.4, z: -28, ry: -Math.PI / 2 },
  { id: 'qielan', label: '伽蓝殿', x: 18.6, z: 14, ry: Math.PI / 2 },
  { id: 'bamboo', label: '竹林小径', x: -27, z: 22, ry: -Math.PI / 2 },
];

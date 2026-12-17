// 生成人物模型：带骨骼和动画的 glTF（.glb）。
// 运行：npm run build:avatars（在 client 目录），输出到 src/assets/models/。
//
// 为什么用脚本生成：首版先用统一的卡通底模把骨骼、动作、换装流程跑通。
// 以后请美术做正式模型时，只要骨骼名（见 BONES）、动作名（见 CLIPS）、
// 网格名（Body / Face / EyesClosed / Hair_* / Kasaya / Manyi / Mala_*）保持一致，
// 直接替换 avatar.glb 即可，游戏代码不用改。
//
// 坐标：单位米，人物面朝 +z，左手在 +x。绑定姿势是双臂自然下垂。
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// GLTFExporter 在 Node 里需要 FileReader
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((b) => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(b).toString('base64'); this.onloadend?.(); this.onload?.({ target: this }); }); }
};

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/assets/models');

// ---------------- 骨骼 ----------------
// [名字, 父骨骼, 绑定姿势下的世界坐标]
const BONES = [
  ['root', null, [0, 0, 0]],
  ['hips', 'root', [0, 0.6, 0]],
  ['spine', 'hips', [0, 0.68, 0]],
  ['chest', 'spine', [0, 0.78, 0]],
  ['neck', 'chest', [0, 0.88, 0]],
  ['head', 'neck', [0, 0.92, 0]],
  ['upperArm.L', 'chest', [0.19, 0.85, 0]],
  ['lowerArm.L', 'upperArm.L', [0.205, 0.69, 0]],
  ['hand.L', 'lowerArm.L', [0.215, 0.545, 0]],
  ['upperArm.R', 'chest', [-0.19, 0.85, 0]],
  ['lowerArm.R', 'upperArm.R', [-0.205, 0.69, 0]],
  ['hand.R', 'lowerArm.R', [-0.215, 0.545, 0]],
  ['skirt', 'hips', [0, 0.3, 0]],   // 后摆：坐下、跪拜时把衣摆收拢铺在身下
  ['upperLeg.L', 'hips', [0.08, 0.58, 0]],
  ['lowerLeg.L', 'upperLeg.L', [0.08, 0.32, 0]],
  ['foot.L', 'lowerLeg.L', [0.08, 0.07, 0]],
  ['upperLeg.R', 'hips', [-0.08, 0.58, 0]],
  ['lowerLeg.R', 'upperLeg.R', [-0.08, 0.32, 0]],
  ['foot.R', 'lowerLeg.R', [-0.08, 0.07, 0]],
];
const BI = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const HEAD_C = [0, 1.1, 0];
const HEAD_R = 0.205;

const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const side = (x) => (x >= 0 ? 'L' : 'R');

// ---------------- 蒙皮权重 ----------------
const W = {
  head: () => ({ head: 1 }),
  hand: (x) => ({ ['hand.' + side(x)]: 1 }),
  foot: (x) => ({ ['foot.' + side(x)]: 1 }),
  /** 手臂：沿高度在肩、肘、腕处平滑过渡 */
  arm: (x, y) => {
    const s = side(x);
    const sh = ss(0.89, 0.81, y), el = ss(0.72, 0.66, y), wr = ss(0.565, 0.53, y);
    return { chest: 1 - sh, ['upperArm.' + s]: sh * (1 - el), ['lowerArm.' + s]: sh * el * (1 - wr), ['hand.' + s]: sh * el * wr };
  },
  /** 袖子：不跟手腕转，免得袖口被扯尖 */
  sleeve: (x, y) => {
    const s = side(x);
    const sh = ss(0.89, 0.81, y), el = ss(0.72, 0.66, y);
    return { chest: 1 - sh, ['upperArm.' + s]: sh * (1 - el), ['lowerArm.' + s]: sh * el };
  },
  /** 腿：髋、膝、踝处过渡 */
  leg: (x, y) => {
    const s = side(x);
    const hp = ss(0.62, 0.55, y), kn = ss(0.35, 0.29, y), an = ss(0.095, 0.05, y);
    return { hips: 1 - hp, ['upperLeg.' + s]: hp * (1 - kn), ['lowerLeg.' + s]: hp * kn * (1 - an), ['foot.' + s]: hp * kn * an };
  },
  /** 躯干与长衫：上身随胸、腰；下摆一部分跟着两条大腿走，走路时衣摆自然摆动 */
  robe: (x, y, z) => {
    if (y >= 0.6) {
      const up = ss(0.64, 0.7, y), ch = ss(0.74, 0.8, y), nk = ss(0.9, 0.95, y);
      return { hips: 1 - up, spine: up * (1 - ch), chest: up * ch * (1 - nk), neck: up * ch * nk };
    }
    // 前襟多跟腿走，后摆少跟，坐下时后摆不会被扯成一条尾巴
    const legK = ss(0.6, 0.2, y) * 0.96 * (0.04 + 0.96 * ss(-0.02, 0.16, z));
    const sL = ss(-0.14, 0.14, x);
    const sk = ss(0.52, 0.15, y) * 0.75 * (1 - legK);
    // 膝下的衣摆跟小腿走：坐下时小腿收回，衣摆也跟着收回盖住双腿
    const kn = ss(0.38, 0.2, y) * 0.85;
    return { hips: 1 - legK - sk, skirt: sk, 'upperLeg.L': legK * sL * (1 - kn), 'upperLeg.R': legK * (1 - sL) * (1 - kn),
      'lowerLeg.L': legK * sL * kn, 'lowerLeg.R': legK * (1 - sL) * kn };
  },
  neck: (x, y) => ({ neck: 1 - ss(0.92, 0.97, y), head: ss(0.92, 0.97, y) }),
  chest: () => ({ chest: 1 }),
};

function applyWeights(geo, wf) {
  const pos = geo.getAttribute('position');
  const si = new Uint16Array(pos.count * 4), sw = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const w = Object.entries(wf(pos.getX(i), pos.getY(i), pos.getZ(i))).filter(([, v]) => v > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = w.reduce((s, [, v]) => s + v, 0) || 1;
    w.forEach(([n, v], k) => { si[i * 4 + k] = BI[n]; sw[i * 4 + k] = v / sum; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return geo;
}

// ---------------- 几何体 ----------------
/**
 * 沿一条轴扫出来的“截面轮廓壳”：每一行是一个椭圆环。
 * rows: [沿轴位置, 半径a, 半径b, 偏移1, 偏移2]；axis 'y' 时 a/b 是 x/z 半径，'z' 时是 x/y。
 */
function shell(rows, seg, { axis = 'y', center = [0, 0, 0], arc = [0, Math.PI * 2], clipRow } = {}) {
  const n = rows.length, cols = seg + 1;
  const pos = new Float32Array(n * cols * 3), uv = new Float32Array(n * cols * 2);
  for (let r = 0; r < n; r++) {
    const [t, a, b, o1 = 0, o2 = 0] = rows[r];
    for (let c = 0; c < cols; c++) {
      const th = arc[0] + ((arc[1] - arc[0]) * c) / seg;
      const k = (r * cols + c) * 3;
      // th=0 指向 +z（正前方），逆时针俯视
      const s = Math.sin(th), co = Math.cos(th);
      if (axis === 'y') { pos[k] = center[0] + o1 + a * s; pos[k + 1] = center[1] + t; pos[k + 2] = center[2] + o2 + b * co; }
      else { pos[k] = center[0] + o1 + a * s; pos[k + 1] = center[1] + o2 + b * co; pos[k + 2] = center[2] + t; }
      if (clipRow) clipRow(pos, k, r, c, th);
      uv[(r * cols + c) * 2] = c / seg; uv[(r * cols + c) * 2 + 1] = r / (n - 1);
    }
  }
  const idx = [];
  // 绕序要让法线朝外：取决于轴向和轮廓是往上还是往下排
  const flip = (axis === 'y') !== (rows[0][0] > rows[n - 1][0]);
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < seg; c++) {
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
    if (flip) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 接缝处两列顶点重合，法线取平均，卡通明暗才不会出现竖线
  if (arc[1] - arc[0] > 6.28) {
    const nor = g.getAttribute('normal');
    for (let r = 0; r < n; r++) {
      const a = r * cols, b = r * cols + seg;
      const v = new THREE.Vector3(nor.getX(a) + nor.getX(b), nor.getY(a) + nor.getY(b), nor.getZ(a) + nor.getZ(b)).normalize();
      nor.setXYZ(a, v.x, v.y, v.z); nor.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
}

/** 球（可压扁），用 shell 做，方便统一蒙皮 */
function ellipsoid(c, rx, ry, rz, seg = 16, rings = 10) {
  const rows = [];
  for (let i = 0; i <= rings; i++) { const p = Math.PI * (1 - i / rings); rows.push([Math.cos(p) * ry, Math.sin(p) * rx, Math.sin(p) * rz]); }
  return shell(rows, seg, { center: c });
}

/** 沿 y 的胶囊（手臂、腿） */
function capsuleY(x, z, y0, y1, r0, r1, seg = 12) {
  const rows = [];
  for (let i = 0; i <= 3; i++) { const p = (Math.PI / 2) * (i / 3); rows.push([y0 - Math.cos(p) * r0 * 0.9, Math.sin(p) * r0 + 0.0001, Math.sin(p) * r0 + 0.0001]); }
  for (let i = 1; i <= 3; i++) { const t = i / 4; rows.push([y0 + (y1 - y0) * t, r0 + (r1 - r0) * t, r0 + (r1 - r0) * t]); }
  for (let i = 0; i <= 3; i++) { const p = (Math.PI / 2) * (1 - i / 3); rows.push([y1 + Math.cos(p) * r1 * 0.9, Math.sin(p) * r1 + 0.0001, Math.sin(p) * r1 + 0.0001]); }
  return shell(rows, seg, { center: [x, 0, z] });
}

function ring(c, R, r, seg, tube = 6, rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = new THREE.TorusGeometry(R, r, tube, seg);
  g.scale(...scale);
  g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]);
  g.translate(...c);
  return g;
}

// ---------------- 人物部件 ----------------
function buildParts(Q) {
  const seg = Q.seg; // 圆周分段，群众模型用更少
  const parts = {}; // 网格名 -> { 材质名: [几何体...] }
  const add = (mesh, mat, geo, wf) => {
    applyWeights(geo, wf);
    (parts[mesh] ??= {});
    (parts[mesh][mat] ??= []).push(geo);
  };

  // 头与五官
  add('Body', 'Skin', ellipsoid(HEAD_C, HEAD_R * 1.02, HEAD_R * 0.98, HEAD_R * 0.96, seg + 6, Q.rings + 4), W.head);
  for (const s of [-1, 1]) add('Body', 'Skin', ellipsoid([s * 0.2, 1.085, -0.005], 0.022, 0.04, 0.032, 8, 6), W.head);
  add('Body', 'Skin', capsuleY(0, 0, 0.86, 0.95, 0.055, 0.05, seg), W.neck);
  // 眼睛（睁）与眉、口、腮红
  for (const s of [-1, 1]) {
    add('Face', 'Eye', ellipsoid([s * 0.072, 1.085, 0.188], 0.021, 0.029, 0.012, 10, 6), W.head);
    add('Face', 'Eye', ellipsoid([s * 0.066, 1.096, 0.2], 0.006, 0.007, 0.004, 6, 4), W.head); // 高光由材质区分
    add('Face', 'Brow', ellipsoid([s * 0.078, 1.142, 0.184], 0.026, 0.0065, 0.008, 8, 4).rotateZ(0), W.head);
    add('Face', 'Blush', ellipsoid([s * 0.112, 1.04, 0.168], 0.026, 0.016, 0.01, 8, 4), W.head);
    // 闭眼：向下弯的弧线
    add('EyesClosed', 'Eye', ring([s * 0.072, 1.088, 0.192], 0.019, 0.0045, 10, 4, [0, 0, Math.PI], [1, 0.8, 1]).toNonIndexed(), W.head);
  }
  add('Face', 'Mouth', ring([0, 1.012, 0.196], 0.016, 0.0045, 10, 4, [0.15, 0, Math.PI], [1, 0.7, 1]), W.head);
  // 只保留下半圈作为嘴形和闭眼（去掉上半圈）
  for (const m of ['Face', 'EyesClosed']) for (const [mat, list] of Object.entries(parts[m])) {
    if (mat !== 'Mouth' && !(m === 'EyesClosed')) continue;
    list.forEach((g, i) => { list[i] = keepBelow(g); });
  }

  // 长衫（海青 / 僧衫）：交领、宽身、下摆外撇
  const robeRows = [
    [0.885, 0.07, 0.065], [0.875, 0.13, 0.11], [0.86, 0.175, 0.13], [0.82, 0.19, 0.14], [0.76, 0.185, 0.14],
    [0.7, 0.18, 0.14], [0.64, 0.185, 0.145], [0.56, 0.2, 0.155], [0.46, 0.22, 0.17], [0.34, 0.245, 0.19],
    [0.22, 0.27, 0.21], [0.12, 0.29, 0.225], [0.085, 0.292, 0.228], [0.075, 0.27, 0.21],
  ];
  add('Body', 'Robe', shell(robeRows.map(([y, a, b]) => [y, a, b]), seg + 8), W.robe);
  // 交领：右衽（左襟压右襟，领口从左肩斜到右腋下）——白色内领 + 深色衣襟边
  add('Body', 'Collar', neckBand(), W.robe);
  add('Body', 'Lapel', lapel(0.034), W.robe);
  // 手臂：上臂 + 宽袖（海青的广袖）
  for (const s of [-1, 1]) {
    const x = s * 0.2;
    add('Body', 'Robe', capsuleY(x, 0, 0.7, 0.83, 0.058, 0.056, seg - 2), W.arm);
    // 宽袖：从肘到腕外张，袖口向下垂
    const sl = [[0.76, 0.06, 0.062], [0.7, 0.074, 0.08], [0.64, 0.094, 0.104], [0.58, 0.11, 0.122], [0.54, 0.118, 0.132], [0.522, 0.112, 0.124], [0.528, 0.085, 0.095], [0.545, 0.045, 0.05], [0.56, 0.02, 0.02]];
    add('Body', 'Robe', shell(sl, seg, { center: [x + s * 0.005, 0, 0] }), W.sleeve);
    // 手：微扁的连指手形
    add('Body', 'Skin', ellipsoid([s * 0.215, 0.505, 0.008], 0.036, 0.05, 0.03, 10, 8), W.hand);
    add('Body', 'Skin', ellipsoid([s * 0.192, 0.52, 0.022], 0.014, 0.022, 0.014, 6, 4), W.hand); // 拇指
  }
  // 腿：长衫下只露出小腿和鞋
  for (const s of [-1, 1]) {
    const x = s * 0.08;
    add('Body', 'Robe', capsuleY(x, 0, 0.36, 0.58, 0.075, 0.085, seg - 2), W.leg);
    add('Body', 'Sock', capsuleY(x, 0, 0.075, 0.36, 0.05, 0.068, seg - 2), W.leg);
    // 鞋：沿 z 方向的圆头布鞋
    const shoe = [[-0.06, 0.0001, 0.0001], [-0.055, 0.04, 0.03], [-0.03, 0.05, 0.045], [0.03, 0.05, 0.04], [0.08, 0.045, 0.032], [0.105, 0.03, 0.02], [0.112, 0.0001, 0.0001]];
    add('Body', 'Shoe', shell(shoe, seg - 2, { axis: 'z', center: [x, 0.035, 0.02] }), W.foot);
  }

  // 发型（居士）
  add('Hair_short', 'Hair', hairCap(0.215, 1.05, 2.15, seg + 6, Q.rings + 2), W.head);
  for (const [dx, dz, r] of [[-0.07, 0.15, 0.06], [0.0, 0.17, 0.065], [0.075, 0.15, 0.058]]) add('Hair_short', 'Hair', ellipsoid([dx, 1.215, dz], r * 1.2, r * 0.6, r * 0.75, 10, 6), W.head);
  add('Hair_bun', 'Hair', hairCap(0.217, 1.2, 2.2, seg + 6, Q.rings + 2), W.head);
  add('Hair_bun', 'Hair', ellipsoid([0, 1.29, -0.12], 0.085, 0.08, 0.08, 12, 8), W.head);
  add('Hair_pony', 'Hair', hairCap(0.217, 1.15, 2.2, seg + 6, Q.rings + 2), W.head);
  add('Hair_pony', 'Hair', capsuleY(0, -0.2, 0.9, 1.12, 0.045, 0.055, 10).rotateX(0.18), W.head);
  add('Hair_pony', 'Hair', ellipsoid([0, 1.15, -0.205], 0.05, 0.035, 0.03, 8, 6), W.head);

  // 袈裟：搭左肩、从右腋下绕过，覆盖到膝下；田相纹理由客户端绘制
  add('Kasaya', 'Kasaya', kasayaShell(seg + 8), W.robe);
  add('Kasaya', 'KasayaRing', ring([0.115, 0.83, 0.135], 0.022, 0.006, 12, 6, [0.5, 0, 0]), W.robe);
  // 缦衣（受五戒居士）：同样斜披，略短，素色
  add('Manyi', 'Manyi', kasayaShell(seg + 8, 0.52, 1.012), W.robe);
  add('Manyi', 'KasayaRing', ring([0.115, 0.83, 0.137], 0.02, 0.006, 12, 6, [0.5, 0, 0]), W.robe);

  // 念珠：手串（左腕）、挂珠（颈）
  add('Mala_wrist', 'Mala', beads([0.212, 0.565, 0.0], 0.05, 0.012, 14, 'y'), W.hand);
  add('Mala_neck', 'Mala', beadsLoop(0.15, 0.27, 28), W.robe);
  return parts;
}

/** 去掉一个环的上半圈（保留 y 低于中心的部分），用来做“︶”形的嘴和闭眼 */
function keepBelow(g) {
  g = g.index ? g.toNonIndexed() : g;
  g.computeBoundingBox();
  const cy = (g.boundingBox.min.y + g.boundingBox.max.y) / 2;
  const pos = g.getAttribute('position');
  const keep = [];
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    if (y < cy) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name);
    const arr = new a.array.constructor(keep.length * a.itemSize);
    keep.forEach((v, k) => { for (let j = 0; j < a.itemSize; j++) arr[k * a.itemSize + j] = a.array[v * a.itemSize + j]; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  return out;
}

/** 发帽：球壳的上半部分，额前发际线高、脑后低 */
function hairCap(r, frontPolar, backPolar, seg, rings) {
  const cols = seg + 1;
  const pos = new Float32Array((rings + 1) * cols * 3), uv = new Float32Array((rings + 1) * cols * 2);
  for (let i = 0; i <= rings; i++) for (let c = 0; c < cols; c++) {
    const th = (Math.PI * 2 * c) / seg;
    const k = (1 - Math.cos(th)) / 2; // 0 前 1 后
    const pmax = frontPolar + (backPolar - frontPolar) * Math.pow(k, 0.8);
    const p = (pmax * i) / rings;
    const bulge = 1 + 0.04 * Math.sin((p / pmax) * Math.PI);
    const j = (i * cols + c) * 3;
    pos[j] = HEAD_C[0] + Math.sin(p) * Math.sin(th) * r * 1.02 * bulge;
    pos[j + 1] = HEAD_C[1] + 0.005 + Math.cos(p) * r * bulge;
    pos[j + 2] = HEAD_C[2] - 0.006 + Math.sin(p) * Math.cos(th) * r * 0.97 * bulge;
    uv[(i * cols + c) * 2] = c / seg; uv[(i * cols + c) * 2 + 1] = i / rings;
  }
  const idx = [];
  for (let i = 0; i < rings; i++) for (let c = 0; c < seg; c++) { const a = i * cols + c, b = a + 1, d = a + cols, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** 白色护领：贴着颈部的一圈 */
function neckBand() {
  return ring([0, 0.886, 0.004], 0.078, 0.013, 24, 6, [Math.PI / 2, 0, 0], [1, 1, 0.92]);
}

/** 交领门襟（右衽）：左襟压在上面，衣缘从颈前偏左斜下到右腋下 */
function lapel(width) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.888, 0.062), new THREE.Vector3(0.0, 0.86, 0.118), new THREE.Vector3(-0.06, 0.815, 0.139),
    new THREE.Vector3(-0.12, 0.755, 0.142), new THREE.Vector3(-0.165, 0.7, 0.128), new THREE.Vector3(-0.186, 0.66, 0.1),
  ]);
  const g = new THREE.TubeGeometry(curve, 24, width / 2, 6, false);
  // 压扁成布条，贴着前胸
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, i / pos.count);
    const p = curve.getPoint(t);
    pos.setZ(i, p.z + (pos.getZ(i) - p.z) * 0.35);
  }
  g.computeVertexNormals();
  return g;
}

/** 袈裟：一层略大于长衫的壳，上缘从左肩（+x）斜到右腋下 */
function kasayaShell(seg, bottomY = 0.3, grow = 1.025) {
  const rows = [
    [0.89, 0.12, 0.1], [0.87, 0.17, 0.125], [0.84, 0.19, 0.142], [0.78, 0.19, 0.145], [0.7, 0.186, 0.146],
    [0.62, 0.192, 0.152], [0.52, 0.21, 0.165], [0.42, 0.232, 0.18], [bottomY, 0.255, 0.198],
  ].filter((r) => r[0] >= bottomY - 0.001);
  const g = shell(rows.map(([y, a, b]) => [y, a * grow, b * grow]), seg);
  // 上缘：左肩高、右腋低。把高于斜线的顶点压到斜线上（形成斜披的边）
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i);
    const s = THREE.MathUtils.clamp((x + 0.19) / 0.3, 0, 1); // 右 0 → 左 1
    const top = 0.6 + 0.29 * Math.pow(s, 0.9) + (z < 0 ? 0.03 * s : 0);
    if (y > top) {
      // 沿表面往下压，保持贴身
      const row = rows.findIndex((r) => r[0] <= top);
      const rr = rows[Math.max(0, row)];
      const a = Math.atan2(x, z);
      pos.setXYZ(i, Math.sin(a) * rr[1] * grow, top, Math.cos(a) * rr[2] * grow);
    }
  }
  g.computeVertexNormals();
  return g;
}

function beads(c, R, r, n, axis) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const g = new THREE.SphereGeometry(r, 6, 4);
    if (axis === 'y') g.translate(c[0] + Math.sin(a) * R * 0.82, c[1], c[2] + Math.cos(a) * R);
    list.push(g);
  }
  return mergeGeometries(list);
}

function beadsLoop(R, drop, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const front = (1 + Math.cos(a)) / 2; // 前面垂得低
    const g = new THREE.SphereGeometry(0.011, 6, 4);
    g.translate(Math.sin(a) * R * 0.95, 0.885 - drop * Math.pow(front, 2.2), Math.cos(a) * (0.08 + 0.07 * front));
    list.push(g);
  }
  return mergeGeometries(list);
}

// ---------------- 动作 ----------------
// 每个姿势是 { 骨骼名: [x, y, z] 欧拉角 }，外加 hips 位置偏移 hipsPos。
// 绑定姿势里各骨骼旋转为 0，所以这里的角度就是相对绑定姿势的转动。
const D = THREE.MathUtils.degToRad;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => ss(e0, e1, x);

function heshiArms(p, k = 1) {
  // 合掌：双手在胸前合拢，指尖向上，略离开身体
  const set = (b, v) => { const o = p[b] ?? [0, 0, 0]; p[b] = o.map((x, i) => lerp(x, v[i], k)); };
  set('upperArm.L', [D(-36), D(0), D(-20)]);
  set('upperArm.R', [D(-36), D(0), D(20)]);
  // 欧拉角按 XYZ 顺序：先绕 z 把前臂向内收，再绕 x 抬到胸前
  set('lowerArm.L', [D(-100), D(0), D(-50)]);
  set('lowerArm.R', [D(-100), D(0), D(50)]);
  set('hand.L', [D(-35), D(0), D(42)]);
  set('hand.R', [D(-35), D(0), D(-42)]);
}

function relaxArms(p) {
  p['upperArm.L'] = [D(2), 0, D(7)]; p['upperArm.R'] = [D(2), 0, D(-7)];
  p['lowerArm.L'] = [D(-12), 0, D(-2)]; p['lowerArm.R'] = [D(-12), 0, D(2)];
}

function lotus(p) {
  // 跏趺坐：臀部落在蒲团上，大腿前伸外展，小腿交叠收回
  p.hipsPos = [0, -0.46, -0.02];
  p['upperLeg.L'] = [D(-82), D(-10), D(34)]; p['upperLeg.R'] = [D(-82), D(10), D(-34)];
  p['lowerLeg.L'] = [D(152), D(0), D(-14)]; p['lowerLeg.R'] = [D(152), D(0), D(14)];
  p['foot.L'] = [D(-30), 0, D(-30)]; p['foot.R'] = [D(-30), 0, D(30)];
  // 定印：两手叠放脐下
  p['upperArm.L'] = [D(-18), D(0), D(-6)]; p['upperArm.R'] = [D(-18), D(0), D(6)];
  p['lowerArm.L'] = [D(-70), D(0), D(-55)]; p['lowerArm.R'] = [D(-70), D(0), D(55)];
  p['hand.L'] = [D(-10), D(0), D(-20)]; p['hand.R'] = [D(-10), D(0), D(20)];
  p.spine = [D(-3), 0, 0]; p.chest = [D(2), 0, 0];
}

const CLIPS = {
  idle: { dur: 3.2, loop: true, pose(t) {
    const p = {}; relaxArms(p);
    const b = Math.sin((t / 3.2) * Math.PI * 2);
    p.hipsPos = [0, b * 0.004, 0];
    p.chest = [D(1.5 * b), 0, 0]; p.head = [D(-1 * b), 0, 0];
    p['upperArm.L'][2] += D(1.5 * b); p['upperArm.R'][2] -= D(1.5 * b);
    return p;
  } },
  walk: { dur: 1.0, loop: true, pose(t) {
    // 一个周期两步：慢步，衣摆随腿轻摆
    const ph = (t / 1.0) * Math.PI * 2;
    const s = Math.sin(ph), c = Math.cos(ph);
    const p = {};
    p.hipsPos = [0, -0.012 + Math.abs(c) * 0.018, 0];
    p.hips = [0, D(5 * s), D(2 * s)];
    p.spine = [D(3), D(-4 * s), 0]; p.chest = [D(2), D(-3 * s), 0];
    p.head = [D(-3), D(5 * s), 0];
    p['upperLeg.L'] = [D(-30 * s), 0, D(1)]; p['upperLeg.R'] = [D(30 * s), 0, D(-1)];
    p['lowerLeg.L'] = [D(Math.max(0, -c) * 42 + 6), 0, 0]; p['lowerLeg.R'] = [D(Math.max(0, c) * 42 + 6), 0, 0];
    p['foot.L'] = [D(18 * s - 6), 0, 0]; p['foot.R'] = [D(-18 * s - 6), 0, 0];
    p['upperArm.L'] = [D(22 * s), 0, D(9)]; p['upperArm.R'] = [D(-22 * s), 0, D(-9)];
    p['lowerArm.L'] = [D(-18 - Math.max(0, -s) * 22), 0, 0]; p['lowerArm.R'] = [D(-18 - Math.max(0, s) * 22), 0, 0];
    return p;
  } },
  heshi: { dur: 2.0, loop: true, pose(t) {
    const p = {}; heshiArms(p);
    const b = Math.sin((t / 2) * Math.PI * 2);
    p.head = [D(6), 0, 0]; p.chest = [D(1 + b), 0, 0];
    return p;
  } },
  wenxun: { dur: 2.4, loop: false, pose(t) {
    // 问讯：合掌，躬身约 45 度，稍停，起身
    const p = {}; heshiArms(p);
    const k = smooth(0.15, 0.9, t) * (1 - smooth(1.5, 2.3, t));
    p.hips = [D(28 * k), 0, 0]; p.spine = [D(14 * k), 0, 0]; p.chest = [D(8 * k), 0, 0]; p.head = [D(6 + 10 * k), 0, 0];
    p.hipsPos = [0, -0.01 * k, -0.04 * k];
    p['upperLeg.L'] = [D(-24 * k), 0, 0]; p['upperLeg.R'] = [D(-24 * k), 0, 0];
    return p;
  } },
  sit: { dur: 4, loop: true, pose(t) {
    const p = {}; lotus(p);
    p.skirtPos = [0, 0.2, 0.02]; p.skirtScale = [1.18, 0.32, 1.12];
    const b = Math.sin((t / 4) * Math.PI * 2);
    p.chest = [D(2 + b * 1.2), 0, 0]; p.hipsPos[1] += b * 0.002;
    return p;
  } },
  step: { dur: 1.15, loop: false, pose(t) {
    // 跨门槛：先迈左脚高抬腿，再收右脚
    const k = t / 1.15;
    const l = Math.sin(Math.min(1, k / 0.55) * Math.PI);
    const r = Math.sin(THREE.MathUtils.clamp((k - 0.4) / 0.6, 0, 1) * Math.PI);
    const p = {};
    p['upperLeg.L'] = [D(-62 * l + 12 * r), 0, D(2)]; p['lowerLeg.L'] = [D(78 * l), 0, 0]; p['foot.L'] = [D(20 * l), 0, 0];
    p['upperLeg.R'] = [D(-62 * r + 12 * l), 0, D(-2)]; p['lowerLeg.R'] = [D(78 * r), 0, 0]; p['foot.R'] = [D(20 * r), 0, 0];
    p.hipsPos = [0, 0.03 * Math.max(l, r), 0];
    p.spine = [D(8 * Math.max(l, r)), 0, 0];
    p['upperArm.L'] = [D(18 * l - 14 * r), 0, D(10)]; p['upperArm.R'] = [D(-18 * l + 14 * r), 0, D(-10)];
    p['lowerArm.L'] = [D(-20), 0, 0]; p['lowerArm.R'] = [D(-20), 0, 0];
    return p;
  } },
  pet: { dur: 2.4, loop: true, pose(t) {
    // 抚猫：右膝着地半跪，身子前倾，右手顺着猫背一下一下往后捋，左手扶在左膝上
    const ph = (t / 2.4) * Math.PI * 2 * 2; // 一个循环捋两下
    const s = Math.sin(ph), c = Math.cos(ph);
    const p = {};
    p.hipsPos = [0, -0.27, -0.04];
    p.skirtPos = [0, 0.1, 0]; p.skirtScale = [1.06, 0.72, 1];
    p['upperLeg.L'] = [D(-84), 0, D(6)]; p['lowerLeg.L'] = [D(88), 0, 0]; p['foot.L'] = [D(-4), 0, 0];
    p['upperLeg.R'] = [D(-6), 0, D(-4)]; p['lowerLeg.R'] = [D(96), 0, 0]; p['foot.R'] = [D(34), 0, 0];
    p.hips = [D(26), 0, 0]; p.spine = [D(14 + 2 * s), D(-6), 0]; p.chest = [D(6), D(-6), 0];
    p.head = [D(16), D(8), D(4)];
    // 右手：手掌朝下，从猫头顶往后捋到背上，手腕随之放平
    p['upperArm.R'] = [D(-74 + 14 * s), D(0), D(2)];
    p['lowerArm.R'] = [D(-8 - 8 * c), D(-10), D(2)];
    p['hand.R'] = [D(24 - 10 * s), 0, 0];
    // 左手扶膝
    p['upperArm.L'] = [D(-44), 0, D(14)]; p['lowerArm.L'] = [D(-38), 0, D(-10)]; p['hand.L'] = [D(10), 0, 0];
    return p;
  } },
  libai: { dur: 13.5, loop: false, pose(t) {
    // 礼佛三拜：合掌 → 跪下 → 两手前伸着地、额头触地 → 翻掌接足 → 起身。共三遍。
    const k = ((t / 13.5) * 3) % 1; // 每拜 4.5 秒
    const kneel = smooth(0.08, 0.28, k) * (1 - smooth(0.78, 0.95, k));
    const down = smooth(0.3, 0.46, k) * (1 - smooth(0.64, 0.78, k));
    const palm = smooth(0.46, 0.52, k) * (1 - smooth(0.58, 0.64, k));
    const p = {};
    heshiArms(p, 1 - down);
    p.skirtPos = [0, 0.16 * kneel, 0]; p.skirtScale = [1 + 0.08 * kneel, 1 - 0.5 * kneel, 1];
    // 跪：膝盖着地，臀部落到脚跟上方
    p.hipsPos = [0, lerp(0, -0.3, kneel) + lerp(0, -0.08, down), lerp(0, -0.06, kneel) + lerp(0, -0.06, down)];
    p['upperLeg.L'] = [D(lerp(0, -8, kneel) + lerp(0, -70, down)), 0, D(4 * kneel)];
    p['upperLeg.R'] = [D(lerp(0, -8, kneel) + lerp(0, -70, down)), 0, D(-4 * kneel)];
    p['lowerLeg.L'] = [D(lerp(0, 98, kneel) + lerp(0, 52, down)), 0, 0];
    p['lowerLeg.R'] = [D(lerp(0, 98, kneel) + lerp(0, 52, down)), 0, 0];
    p['foot.L'] = [D(lerp(0, 40, kneel)), 0, 0]; p['foot.R'] = [D(lerp(0, 40, kneel)), 0, 0];
    // 俯身：额头触地
    p.hips = [D(lerp(0, 6, kneel) + lerp(0, 62, down)), 0, 0];
    p.spine = [D(lerp(0, 4, kneel) + lerp(0, 22, down)), 0, 0];
    p.chest = [D(lerp(0, 2, kneel) + lerp(0, 10, down)), 0, 0];
    p.head = [D(6 + lerp(0, -8, down)), 0, 0];
    // 两手前伸撑地，掌心向下；随后翻掌向上
    const armDown = [D(-150), 0, 0];
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1;
      const cur = p['upperArm.' + s];
      p['upperArm.' + s] = cur.map((v, i) => lerp(v, [D(-128), 0, D(sg * 14)][i], down));
      p['lowerArm.' + s] = p['lowerArm.' + s].map((v, i) => lerp(v, [D(-8), D(sg * -90 * palm), 0][i], down));
      p['hand.' + s] = p['hand.' + s].map((v, i) => lerp(v, [D(10), 0, 0][i], down));
    }
    void armDown;
    return p;
  } },
};

function buildClips(bones) {
  const clips = [];
  for (const [name, def] of Object.entries(CLIPS)) {
    const fps = def.dur > 5 ? 20 : 30;
    const n = Math.round(def.dur * fps) + 1;
    const times = Array.from({ length: n }, (_, i) => Math.min(def.dur, i / fps));
    const samples = times.map((t) => def.pose(t));
    const tracks = [];
    const hipsBind = bones[BI.hips].position.clone();
    const posVals = [];
    samples.forEach((p) => { const o = p.hipsPos ?? [0, 0, 0]; posVals.push(hipsBind.x + o[0], hipsBind.y + o[1], hipsBind.z + o[2]); });
    tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, posVals));
    {
      const sb = bones[BI.skirt].position;
      const pv = [], sv = [];
      samples.forEach((p) => { const o = p.skirtPos ?? [0, 0, 0], k = p.skirtScale ?? [1, 1, 1]; pv.push(sb.x + o[0], sb.y + o[1], sb.z + o[2]); sv.push(...k); });
      tracks.push(new THREE.VectorKeyframeTrack('skirt.position', times, pv));
      tracks.push(new THREE.VectorKeyframeTrack('skirt.scale', times, sv));
    }
    for (const [bn] of BONES) {
      if (bn === 'root') continue;
      const vals = [];
      const q = new THREE.Quaternion(), e = new THREE.Euler();
      samples.forEach((p) => { const r = p[bn] ?? [0, 0, 0]; e.set(r[0], r[1], r[2], 'XYZ'); q.setFromEuler(e); vals.push(q.x, q.y, q.z, q.w); });
      tracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', times, vals));
    }
    const clip = new THREE.AnimationClip(name, def.dur, tracks);
    clip.optimize();
    clips.push(clip);
  }
  return clips;
}

// ---------------- 组装与导出 ----------------
const MAT_COLORS = {
  Skin: '#eec29f', Robe: '#2c2b30', Collar: '#efe8da', Lapel: '#1e1d21', Sock: '#efe9dc', Shoe: '#2f2a26', Eye: '#2a221d', Brow: '#3a2c24', Mouth: '#8a4a3a',
  Blush: '#f0a493', Hair: '#231c18', Kasaya: '#a0452e', KasayaRing: '#e9b949', Manyi: '#7a4b2a', Mala: '#6b3d22',
};

function buildModel(Q) {
  const bones = BONES.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; });
  BONES.forEach(([, parent, p], i) => {
    const b = bones[i];
    if (parent) {
      const pp = BONES[BI[parent]][2];
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
      bones[BI[parent]].add(b);
    } else b.position.set(...p);
  });
  const skeleton = new THREE.Skeleton(bones);
  const scene = new THREE.Group(); scene.name = 'Avatar';
  const armature = new THREE.Group(); armature.name = 'Armature';
  armature.add(bones[0]);
  scene.add(armature);
  scene.updateMatrixWorld(true);
  skeleton.calculateInverses();

  const mats = {};
  const matFor = (n) => (mats[n] ??= Object.assign(new THREE.MeshStandardMaterial({ color: MAT_COLORS[n] ?? '#ffffff', roughness: 1, metalness: 0 }), { name: n }));
  const parts = buildParts(Q);
  let tris = 0;
  for (const [meshName, byMat] of Object.entries(parts)) {
    const names = Object.keys(byMat);
    const geos = names.map((m) => {
      const list = byMat[m].map((g) => {
        g = g.index ? g : g; // 保留索引
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
        if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        return g.index ? g : indexify(g);
      });
      return mergeGeometries(list);
    });
    const geo = mergeGeometries(geos, true);
    tris += geo.index.count / 3;
    const mesh = new THREE.SkinnedMesh(geo, names.map(matFor));
    mesh.name = meshName;
    mesh.bind(skeleton);
    scene.add(mesh);
  }
  const clips = buildClips(bones);
  return { scene, clips, tris };
}

function indexify(g) {
  const n = g.getAttribute('position').count;
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}

async function exportGlb(model, file, withClips = true) {
  const exporter = new GLTFExporter();
  const buf = await exporter.parseAsync(model.scene, { binary: true, animations: withClips ? model.clips : [], onlyVisible: false });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, file), Buffer.from(buf));
  console.log(`${file}: ${(buf.byteLength / 1024).toFixed(0)} KB, ${model.tris} 三角面, ${withClips ? model.clips.length : 0} 个动作`);
}

await exportGlb(buildModel({ seg: 18, rings: 10 }), 'avatar.glb');
// 群众：同一套骨骼和动作，面数减半，给大殿、禅堂里的常驻同修用
await exportGlb(buildModel({ seg: 10, rings: 6 }), 'crowd.glb', false); // 动作沿用 avatar.glb 的

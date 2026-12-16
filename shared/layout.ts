// 寺院平面布局（单位：米）。北为 -z，东为 +x。服务端用它判断区域，客户端用它建模和碰撞。

export type Zone = 'shanmen' | 'courtyard' | 'tianwang' | 'hall' | 'chantang' | 'outside';

export const ZONE_LABEL: Record<Zone, string> = {
  shanmen: '山门',
  courtyard: '中轴庭院',
  tianwang: '天王殿',
  hall: '大雄宝殿',
  chantang: '禅堂',
  outside: '寺外',
};

export interface Box { x0: number; x1: number; z0: number; z1: number }

export const LAYOUT = {
  wall: { x0: -34, x1: 40, z0: -44, z1: 46 } as Box,
  shanmen: { cx: 0, cz: 46, w: 14, d: 6 },
  bell: { cx: 14, cz: 34 },
  drum: { cx: -14, cz: 34 },
  tianwang: { cx: 0, cz: 22, w: 16, d: 8 },
  hall: { cx: 0, cz: -22, w: 26, d: 18 },
  chantang: { cx: 28, cz: -4, w: 14, d: 18 }, // 东侧，门朝西开向庭院
  burner: { cx: 0, cz: 2 },
  spawn: { x: 0, z: 52 },
};

export function inBox(b: Box, x: number, z: number) {
  return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
}

export function rectBox(cx: number, cz: number, w: number, d: number): Box {
  return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 };
}

export function zoneAt(x: number, z: number): Zone {
  const L = LAYOUT;
  if (inBox(rectBox(L.hall.cx, L.hall.cz, L.hall.w, L.hall.d), x, z)) return 'hall';
  if (inBox(rectBox(L.chantang.cx, L.chantang.cz, L.chantang.w, L.chantang.d), x, z)) return 'chantang';
  if (inBox(rectBox(L.tianwang.cx, L.tianwang.cz, L.tianwang.w, L.tianwang.d), x, z)) return 'tianwang';
  if (!inBox(L.wall, x, z)) return z > L.wall.z1 - 1 && Math.abs(x) < 20 ? 'shanmen' : 'outside';
  if (z > 30) return 'shanmen';
  return 'courtyard';
}

/** 禅堂座位：沿南北两侧长单和东侧排列，面向堂中央。返回 [x, z, 朝向]。 */
export const CHANTANG_SEATS: [number, number, number][] = (() => {
  const c = LAYOUT.chantang;
  const seats: [number, number, number][] = [];
  const halfD = c.d / 2 - 1.6;
  const halfW = c.w / 2 - 1.6;
  // 北侧一排（面朝南）、南侧一排（面朝北）
  for (let i = 0; i < 7; i++) {
    const x = c.cx - halfW + 1 + i * ((2 * halfW - 2) / 6);
    seats.push([x, c.cz - halfD, 0]);           // 朝 +z
    seats.push([x, c.cz + halfD, Math.PI]);     // 朝 -z
  }
  // 东侧（圣僧像在东墙正中，两边各坐几位，面朝西）
  for (const dz of [-5.5, -3.5, 3.5, 5.5]) seats.push([c.cx + halfW, c.cz + dz, -Math.PI / 2]);
  return seats;
})();

export const CHAT_ZONES: Zone[] = ['shanmen', 'courtyard', 'outside'];

// 统一的卡通着色：三阶明暗 + 固定配色。整座寺院、人物、佛像共用，风格才统一。
import * as THREE from 'three';

function makeGradient(steps: number[]) {
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => { data.set([v, v, v, 255], i * 4); });
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export const GRAD = makeGradient([110, 185, 255]);

const cache = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: string, opts: { emissive?: string; side?: THREE.Side; map?: THREE.Texture; transparent?: boolean; opacity?: number; key?: string } = {}) {
  const key = opts.key ?? `${color}|${opts.emissive ?? ''}|${opts.side ?? ''}|${opts.map?.uuid ?? ''}|${opts.opacity ?? ''}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: GRAD, side: opts.side ?? THREE.FrontSide, map: opts.map ?? null,
      transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1 });
    if (opts.emissive) m.emissive = new THREE.Color(opts.emissive);
    cache.set(key, m);
  }
  return m;
}

/** 配色：黄墙、朱柱、青灰瓦、金顶、石基、木作 */
export const PAL = {
  wallYellow: '#e7bd62',
  wallRed: '#c7503f',
  hallRed: '#b8433a',
  column: '#c23f33',
  roofGrey: '#5f6d7a',
  roofDark: '#46515c',
  roofGold: '#e3a83c',
  ridge: '#3b444d',
  stone: '#d8d0bf',
  stoneDark: '#b7ad99',
  pave: '#e9e0cc',
  paveLine: '#d2c7ae',
  // 深秋：草色转黄，银杏金黄，枫叶朱红
  grass: '#b7b277',
  grassDark: '#9a9a62',
  wood: '#c08a57',
  woodDark: '#7a5238',
  teal: '#4e9c90',
  tealDark: '#2f6f69',
  gold: '#e9b949',
  goldDeep: '#c98f2a',
  bronze: '#8c6a45',
  cushion: '#d9a13b',
  cushionDark: '#4a403a',
  water: '#6fb3b0',
  leafBai: '#4f7a4f',
  leafYin: '#eab52f',
  leafYin2: '#f4cc4f',
  leafFeng: '#c8452e',
  leafFeng2: '#e0713a',
  moss: '#6f8a4a',
  trunk: '#7a5a42',
  sky: '#cfe3e6',
};

export const M = {
  gold: () => toon(PAL.gold, { emissive: '#3a2400' }),
  goldDeep: () => toon(PAL.goldDeep, { emissive: '#2a1600' }),
  bronze: () => toon(PAL.bronze),
  column: () => toon(PAL.column),
  stone: () => toon(PAL.stone),
  stoneDark: () => toon(PAL.stoneDark),
  wood: () => toon(PAL.wood),
  woodDark: () => toon(PAL.woodDark),
  teal: () => toon(PAL.teal),
  ridge: () => toon(PAL.ridge),
};

// 人物：glTF 模型 + 骨骼动画（模型由 tools/build-avatars.mjs 生成，可整体换成美术做的 glb）。
// 只做两套形象并做精：在家居士（海青）、出家众（僧服，可搭袈裟）。
// 动作：站、走、合掌、问讯、坐（跏趺）、跨门槛、礼佛三拜。
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { GRAD } from './materials';
import avatarUrl from '../assets/models/avatar.glb?url';
import crowdUrl from '../assets/models/crowd.glb?url';

export type Anim = 'idle' | 'walk' | 'heshi' | 'wenxun' | 'sit' | 'step' | 'libai' | 'pet';
export type HairId = 'short' | 'bun' | 'pony';
export type Kind = 'lay' | 'monk';

export interface AvatarConfig {
  kind: Kind;
  body: 'm' | 'f';
  skin: number;
  hair: HairId;
  hairColor: number;
  color: number;
  kasaya: boolean;   // 出家众：搭袈裟（上殿时）
  manyi: boolean;    // 在家居士：搭缦衣（受过五戒）
  mala: 'none' | 'wrist' | 'neck';
}

export const SKINS = ['#f6d6bd', '#eec29f', '#d9a57c', '#b57f58'];
export const HAIR_COLORS = ['#231c18', '#4a3326', '#8d8a86', '#d9d6d0'];
export const HAIRS: { id: HairId; label: string }[] = [
  { id: 'short', label: '短发' }, { id: 'bun', label: '盘发' }, { id: 'pony', label: '马尾' },
];
export const KINDS = {
  lay: { label: '在家居士 · 海青', colors: [['黑', '#2c2b30'], ['咖', '#5e4130'], ['褐', '#80593a']] },
  monk: { label: '出家众 · 僧服', colors: [['灰', '#7d7f7a'], ['黄', '#b88f3c'], ['褐', '#6e5039']] },
} as const;
export const KASAYA_COLORS = ['#a0452e', '#c98a2c'];

export const DEFAULT_AVATAR: AvatarConfig = { kind: 'lay', body: 'm', skin: 1, hair: 'short', hairColor: 0, color: 0, kasaya: false, manyi: false, mala: 'wrist' };

/** 兼容第二版保存的形象（outfit / 旧发型） */
export function normalizeAvatar(v: any): AvatarConfig {
  const c: AvatarConfig = { ...DEFAULT_AVATAR, ...(v ?? {}) };
  if (v && !v.kind) {
    c.kind = v.outfit === 'kasaya' ? 'monk' : 'lay';
    c.kasaya = v.outfit === 'kasaya';
    if (v.outfit !== 'haiqing') c.color = 0;
  }
  const h = c.hair as string;
  if (!['short', 'bun', 'pony'].includes(h)) c.hair = h === 'ponytail' ? 'pony' : h === 'long' || c.body === 'f' ? 'bun' : 'short';
  c.color = Math.min(c.color, KINDS[c.kind].colors.length - 1);
  if (c.kind === 'monk') c.manyi = false; else c.kasaya = false;
  return c;
}

export function parseAvatar(s: string | undefined | null): AvatarConfig {
  try { return normalizeAvatar(JSON.parse(s ?? '')); } catch { return DEFAULT_AVATAR; }
}

// ---- 材质 ----
function toonMat(color: string, map?: THREE.Texture) {
  return new THREE.MeshToonMaterial({ color, gradientMap: GRAD, map: map ?? null });
}

const kasayaTex = new Map<string, THREE.Texture>();
/** 袈裟的“田相”：条与格，像稻田一样的拼缝 */
function kasayaTexture(color: string) {
  let t = kasayaTex.get(color);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(70,30,15,0.45)'; g.lineWidth = 3;
  for (let x = 0; x <= 256; x += 256 / 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  for (let i = 0; i < 14; i++) {
    const off = i % 2 ? 22 : 0;
    for (let y = 18 + off; y < 128; y += 44) { g.beginPath(); g.moveTo((i * 256) / 14, y); g.lineTo(((i + 1) * 256) / 14, y); g.stroke(); }
  }
  g.strokeStyle = 'rgba(70,30,15,0.55)'; g.lineWidth = 7; g.strokeRect(0, 0, 256, 128);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  kasayaTex.set(color, t);
  return t;
}

function robeColor(c: AvatarConfig) { return KINDS[c.kind].colors[c.color]?.[1] ?? KINDS[c.kind].colors[0][1]; }

const FIXED: Record<string, string> = {
  Collar: '#efe8da', Sock: '#efe9dc', Eye: '#2a221d', Brow: '#3a2c24', Mouth: '#8a4a3a', Blush: '#f0a493', KasayaRing: '#e9b949', Mala: '#6b3d22', Manyi: '#6e4427',
};

/** 每帧可见的眼睛状态由动作决定：坐、拜时闭目 */
const CLOSED: Partial<Record<Anim, boolean>> = { sit: true, libai: true, wenxun: true };
/** 这些动作的进度由外部给出（门槛、礼佛按真实时间同步；走路按步幅） */
const DRIVEN: Partial<Record<Anim, 'progress' | 'phase'>> = { step: 'progress', libai: 'progress', walk: 'phase' };

export function Avatar({ config, anim, walkPhaseRef, progressRef, frozen, crowd }: {
  config: AvatarConfig; anim: Anim; walkPhaseRef?: { current: number }; progressRef?: { current: number }; frozen?: boolean; crowd?: boolean;
}) {
  const src = useGLTF(avatarUrl);
  const low = useGLTF(crowdUrl);
  const base = crowd ? low : src;
  const c = config;

  const { root, mixer, actions, eyeMats } = useMemo(() => {
    const root = cloneSkinned(base.scene) as THREE.Group;
    const mixer = new THREE.AnimationMixer(root);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const clip of src.animations) {
      const a = mixer.clipAction(clip);
      if (clip.name === 'wenxun') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      actions[clip.name] = a;
    }
    return { root, mixer, actions, eyeMats: { open: null as THREE.Material | null, closed: null as THREE.Material | null } };
  }, [base, src]);

  // 换装：按网格名显示/隐藏，按材质名上色
  useEffect(() => {
    const hair = c.kind === 'monk' ? null : c.hair;
    const robe = robeColor(c);
    const colors: Record<string, string> = {
      ...FIXED,
      Skin: SKINS[c.skin] ?? SKINS[1],
      Hair: HAIR_COLORS[c.hairColor] ?? HAIR_COLORS[0],
      Robe: robe,
      Lapel: '#' + new THREE.Color(robe).multiplyScalar(0.62).getHexString(),
      Shoe: c.kind === 'monk' ? '#c2ab7e' : '#2f2a26',
      Kasaya: '#ffffff',
    };
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = !crowd;
      m.frustumCulled = false;
      // 多材质的网格在 glTF 里会拆成一组子网格（Body_1、Body_2…），名字取父节点的
      const par = m.parent;
      const n = par && par.type === 'Group' && par.name && par.name !== 'Avatar' ? par.name : m.name;
      m.visible = n === 'Body' || n === 'Face' || n === 'EyesClosed'
        || (n.startsWith('Hair_') && n === 'Hair_' + hair)
        || (n === 'Kasaya' && c.kind === 'monk' && c.kasaya)
        || (n === 'Manyi' && c.kind === 'lay' && c.manyi)
        || (n === 'Mala_wrist' && c.mala === 'wrist') || (n === 'Mala_neck' && c.mala === 'neck');
      const srcMats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.Material[];
      const next = srcMats.map((sm) => {
        const name = sm.userData.base ?? sm.name;
        const tex = name === 'Kasaya' ? kasayaTexture(KASAYA_COLORS[c.color % 2]) : undefined;
        const col = name === 'Kasaya' ? KASAYA_COLORS[c.color % 2] : colors[name] ?? '#ffffff';
        const mat = toonMat(col, tex);
        mat.name = name; mat.userData.base = name;
        if (name === 'Eye' && n === 'Face') eyeMats.open = mat;
        if (name === 'Eye' && n === 'EyesClosed') eyeMats.closed = mat;
        return mat;
      });
      m.material = next.length === 1 ? next[0] : next;
    });
  }, [root, c.kind, c.skin, c.hair, c.hairColor, c.color, c.kasaya, c.manyi, c.mala, crowd, eyeMats]);

  const cur = useRef<{ anim: Anim | null; action: THREE.AnimationAction | null }>({ anim: null, action: null });

  useFrame((_, dt) => {
    if (cur.current.anim !== anim) {
      const next = actions[anim] ?? actions.idle;
      const prev = cur.current.action;
      next.reset();
      next.timeScale = DRIVEN[anim] ? 0 : 1;
      next.setEffectiveWeight(1);
      if (prev && prev !== next) { next.crossFadeFrom(prev, anim === 'step' || cur.current.anim === 'step' ? 0.15 : 0.35, false); }
      next.play();
      cur.current = { anim, action: next };
    }
    const a = cur.current.action!;
    const drive = DRIVEN[anim];
    if (drive === 'phase') {
      const ph = walkPhaseRef?.current ?? 0;
      a.time = (((ph / (Math.PI * 2)) % 1) + 1) % 1 * a.getClip().duration;
    } else if (drive === 'progress') {
      a.time = THREE.MathUtils.clamp(progressRef?.current ?? 0, 0, 0.999) * a.getClip().duration;
    }
    if (eyeMats.open) eyeMats.open.visible = !CLOSED[anim];
    if (eyeMats.closed) eyeMats.closed.visible = !!CLOSED[anim];
    mixer.update(frozen ? 0 : Math.min(0.1, dt));
  });

  return <primitive object={root} />;
}

useGLTF.preload(avatarUrl);
useGLTF.preload(crowdUrl);

import { create } from 'zustand';
import type { SessionPlan } from '../../shared/session';
import { LAYOUT, type Zone } from '../../shared/layout';

import { DEFAULT_AVATAR, normalizeAvatar, type AvatarConfig, type Anim } from './world/Avatar';
export type { Anim, AvatarConfig };

function loadAvatar(): AvatarConfig {
  try { return normalizeAvatar(JSON.parse(localStorage.getItem('chan.avatar') ?? '')); } catch { return DEFAULT_AVATAR; }
}
function loadName(): string { try { return localStorage.getItem('chan.name') ?? ''; } catch { return ''; } }

export interface PlayerView {
  id: string;
  name: string;
  avatar: AvatarConfig;
  x: number; z: number; ry: number;
  anim: Anim;
  zone: Zone;
  seat: number;
  chat: string;
}

/** 本地角色的实时位置：每帧都变，放在普通对象里，不进 React 状态 */
export const local = {
  x: LAYOUT.spawn.x, z: LAYOUT.spawn.z, y: 0, ry: Math.PI,
  anim: 'idle' as Anim,
  animUntil: 0,     // 合掌、问讯这类动作的结束时间
  locked: false,    // 一支香中由流程接管位置
  camYaw: 0, camPitch: 0.35, camDist: typeof window !== 'undefined' && window.innerWidth < window.innerHeight ? 9.5 : 7,
  teleport: null as null | { x: number; z: number; ry: number },
  /** 跨门槛：从门槛一侧走到另一侧 */
  step: null as null | { fx: number; fz: number; tx: number; tz: number; t0: number; dur: number },
  /** 当前动作的进度 0..1（跨门槛、礼佛用） */
  progress: 0,
  /** 自动沿路走：点地图地点、点地面、一键礼佛等 */
  route: null as null | {
    points: { x: number; z: number }[]; i: number; label: string; dest: { x: number; z: number; ry?: number };
    onArrive?: () => void; checkAt: number; checkX: number; checkZ: number; replanned: boolean;
  },
  /** 坐在大殿第几个蒲团上，-1 为没有 */
  cushion: -1,
  libai: null as null | { t0: number; dur: number },
  /** 坐在别处：禅堂坐单、庭院石凳 */
  perch: null as null | Perch,
};

export interface Perch { kind: 'chantang' | 'bench'; idx: number; x: number; z: number; y: number; ry: number; exit: { x: number; z: number } }

/** 其他同修：同样放在可变对象里，由网络回调更新 */
export const others = new Map<string, PlayerView>();

export type NetStatus = 'offline' | 'connecting' | 'online';

interface UIState {
  entered: boolean;
  name: string;
  avatar: AvatarConfig;
  net: NetStatus;
  serverOffset: number;          // 服务器时间 - 本地时间
  zone: Zone;
  othersVersion: number;         // 同修进出时 +1，触发重新渲染列表
  groupPlan: SessionPlan | null; // 全站定时共修
  soloPlan: SessionPlan | null;  // 独修
  mySeat: number;                // 全站共修里的座位号
  groupSeats: number[];          // 当前共修的所有座位，用于排行香队形
  notice: string;
  noticeAt: number;
  minimal: boolean;              // 极简坐香画面
  showTimer: boolean;
  chanting: boolean;
  soundSettings: SoundSettings;
  panel: null | 'session' | 'chant' | 'etiquette' | 'map' | 'cushion' | 'sound' | 'together' | 'sky';
  /** 天色：跟随本地时间，或固定白天 / 黄昏 / 夜晚 */
  skyMode: SkyMode;
  /** 正在自动前往的地方（显示“停止”） */
  going: string | null;
  /** 坐下后自动开始诵经 */
  chantAuto: boolean;
  /** 上香的时间（香炉里插着三支香，约三分钟） */
  incenseAt: number;
  cushion: number;               // 坐在大殿哪个蒲团上
  perch: null | 'chantang' | 'bench';
  /** 全屏特写：念珠、木鱼 */
  closeup: null | 'mala' | 'muyu' | 'incense';
  /** 登上钟楼 / 鼓楼，站在大钟或大鼓前 */
  instrument: null | 'bell' | 'drum';
  /** 正在抚摸的小猫名字 */
  petting: string | null;
  /** 早晚课：正在一起听 */
  together: boolean;
  /** 切到后台回来时的“暂歇片刻” */
  resting: boolean;
  selfSit: null | { startAt: number; endAt: number; method: 'shuxi' | 'suixi' | 'mozhao' };
  set: (p: Partial<UIState>) => void;
  say: (text: string) => void;
}

export type SkyMode = 'auto' | 'day' | 'dusk' | 'night';
function loadSky(): SkyMode {
  const q = new URLSearchParams(location.search).get('sky');
  if (q === 'day' || q === 'dusk' || q === 'night') return q;
  try { const v = localStorage.getItem('chan.sky'); if (v === 'day' || v === 'dusk' || v === 'night') return v; } catch { /* 无痕模式 */ }
  return 'auto';
}
export function saveSky(m: SkyMode) { try { localStorage.setItem('chan.sky', m); } catch { /* 无痕模式 */ } }

// ---- 声音设置（三路：环境 / 诵经 / 法器；默认静音、音量约三成） ----
export interface SoundSettings {
  on: boolean;
  ambient: number; chant: number; faqi: number;   // 0..1
  ambientOn: boolean; chantOn: boolean; faqiOn: boolean;
  background: boolean; // 切到后台时继续播放
}
export const SOUND_DEFAULTS: SoundSettings = { on: false, ambient: 0.3, chant: 0.35, faqi: 0.35, ambientOn: true, chantOn: true, faqiOn: true, background: false };
export function loadSound(): SoundSettings {
  try { return { ...SOUND_DEFAULTS, ...JSON.parse(localStorage.getItem('chan.sound') ?? '{}') }; } catch { return { ...SOUND_DEFAULTS }; }
}
export function saveSound(s: SoundSettings) { try { localStorage.setItem('chan.sound', JSON.stringify(s)); } catch { /* 无痕模式 */ } }

export const useStore = create<UIState>((set) => ({
  entered: false,
  name: loadName(),
  avatar: loadAvatar(),
  net: 'offline',
  serverOffset: 0,
  zone: 'shanmen',
  othersVersion: 0,
  groupPlan: null,
  soloPlan: null,
  mySeat: -1,
  groupSeats: [],
  notice: '',
  noticeAt: 0,
  minimal: false,
  showTimer: true,
  chanting: false,
  soundSettings: loadSound(),
  panel: null,
  skyMode: loadSky(),
  going: null,
  chantAuto: false,
  incenseAt: 0,
  cushion: -1,
  perch: null,
  closeup: null,
  instrument: null,
  petting: null,
  resting: false,
  together: false,
  selfSit: null,
  set: (p) => set(p),
  say: (text) => set({ notice: text, noticeAt: Date.now() }),
}));

export const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
export const isPhone = isTouch && Math.min(window.innerWidth, window.innerHeight) < 600;

export function now() {
  return Date.now() + useStore.getState().serverOffset;
}

/** 当前自己参与的那支香（独修优先） */
export function mySession(): { plan: SessionPlan; seat: number; seats: number[] } | null {
  const s = useStore.getState();
  if (s.soloPlan) return { plan: s.soloPlan, seat: 0, seats: [0] };
  if (s.groupPlan && s.mySeat >= 0) return { plan: s.groupPlan, seat: s.mySeat, seats: s.groupSeats };
  return null;
}

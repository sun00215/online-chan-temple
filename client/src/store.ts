import { create } from 'zustand';
import type { SessionPlan } from '../../shared/session';
import { LAYOUT, type Zone } from '../../shared/layout';

export type Anim = 'idle' | 'walk' | 'heshi' | 'wenxun' | 'sit';
export type AvatarId = 'haiqing-black' | 'haiqing-brown' | 'jushi-grey' | 'jushi-white';

export interface PlayerView {
  id: string;
  name: string;
  avatar: AvatarId;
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
};

/** 其他同修：同样放在可变对象里，由网络回调更新 */
export const others = new Map<string, PlayerView>();

export type NetStatus = 'offline' | 'connecting' | 'online';

interface UIState {
  entered: boolean;
  name: string;
  avatar: AvatarId;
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
  sound: boolean;
  panel: null | 'session' | 'chant' | 'etiquette' | 'map';
  set: (p: Partial<UIState>) => void;
  say: (text: string) => void;
}

export const useStore = create<UIState>((set) => ({
  entered: false,
  name: '',
  avatar: 'haiqing-black',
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
  sound: true,
  panel: null,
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

// 禅堂“一支香”的阶段与时间线。服务端和客户端共用同一个纯函数，
// 只要知道开始时间和各段时长，所有人算出的阶段都一致，不必逐帧同步。

export type Phase =
  | 'daban'      // 打板集众：可以入堂、问讯、找位
  | 'xingxiang'  // 行香：顺时针绕堂中央
  | 'zhijing'    // 止静：香板一响，归位上座
  | 'zuoxiang'   // 坐香：全程止语，不可加入
  | 'kaijing'    // 开静：引磬，下座按摩
  | 'done';

export interface SessionPlan {
  id: string;
  startAt: number;      // 毫秒时间戳（打板开始）
  dabanMs: number;
  xingxiangMs: number;  // 0 表示不行香
  zhijingMs: number;
  zuoxiangMs: number;
  kaijingMs: number;
  mode: 'solo' | 'group';
}

export const PHASE_LABEL: Record<Phase, string> = {
  daban: '打板集众',
  xingxiang: '行香',
  zhijing: '止静',
  zuoxiang: '坐香',
  kaijing: '开静',
  done: '圆满',
};

export interface PhaseInfo {
  phase: Phase;
  phaseStart: number;
  phaseEnd: number;
  /** 0..1 本阶段进度 */
  t: number;
}

export function phaseAt(plan: SessionPlan, now: number): PhaseInfo | null {
  if (now < plan.startAt) return null;
  const order: [Phase, number][] = [
    ['daban', plan.dabanMs],
    ['xingxiang', plan.xingxiangMs],
    ['zhijing', plan.zhijingMs],
    ['zuoxiang', plan.zuoxiangMs],
    ['kaijing', plan.kaijingMs],
  ];
  let s = plan.startAt;
  for (const [phase, dur] of order) {
    if (dur <= 0) continue;
    if (now < s + dur) return { phase, phaseStart: s, phaseEnd: s + dur, t: (now - s) / dur };
    s += dur;
  }
  return { phase: 'done', phaseStart: s, phaseEnd: s, t: 1 };
}

export function sessionEnd(plan: SessionPlan): number {
  return plan.startAt + plan.dabanMs + plan.xingxiangMs + plan.zhijingMs + plan.zuoxiangMs + plan.kaijingMs;
}

/** 只有打板和行香阶段可以加入；止静之后要等下一支香。 */
export function canJoin(plan: SessionPlan, now: number): boolean {
  const p = phaseAt(plan, now);
  return !p || p.phase === 'daban' || p.phase === 'xingxiang';
}

export function makePlan(opts: {
  id: string; startAt: number; sitMin: number; xingxiangMin: number; mode: 'solo' | 'group'; quick?: boolean;
}): SessionPlan {
  if (opts.quick) {
    // 快速体验：用于预览，整支香约两分半
    return { id: opts.id, startAt: opts.startAt, mode: opts.mode,
      dabanMs: 15_000, xingxiangMs: opts.xingxiangMin > 0 ? 30_000 : 0, zhijingMs: 10_000, zuoxiangMs: 60_000, kaijingMs: 30_000 };
  }
  return { id: opts.id, startAt: opts.startAt, mode: opts.mode,
    dabanMs: 45_000, xingxiangMs: opts.xingxiangMin * 60_000, zhijingMs: 12_000,
    zuoxiangMs: opts.sitMin * 60_000, kaijingMs: 60_000 };
}

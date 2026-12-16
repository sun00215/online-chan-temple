// 一支香里，每个参与者的位置由“开始时间 + 座位号”算出来，所有客户端结果一致。
import { phaseAt, type SessionPlan } from '../../../shared/session';
import { CHANTANG } from './plan';
import type { Anim } from '../store';

export interface Pose { x: number; z: number; ry: number; anim: Anim; y: number }

const SEAT_Y = 0.5 + 0.45 + 0.16; // 禅堂地面 + 长单 + 坐垫

function loopPos(a: number) {
  const { rx, rz } = CHANTANG.loop;
  const c = CHANTANG.center;
  // a=0 在北，a 增大为顺时针（俯视：北→东→南→西）
  const x = c.x + rx * Math.sin(a), z = c.z - rz * Math.cos(a);
  const dx = rx * Math.cos(a), dz = rz * Math.sin(a);
  return { x, z, ry: Math.atan2(dx, dz) };
}

/** 返回 null 表示此刻不受流程控制，可以自由走动 */
export function sessionPose(plan: SessionPlan, seat: number, seats: number[], now: number): Pose | null {
  const info = phaseAt(plan, now);
  if (!info) return null;
  const [sx, sz, sry] = CHANTANG.seats[seat] ?? CHANTANG.seats[0];
  const rank = Math.max(0, seats.indexOf(seat));
  const n = Math.max(1, seats.length);
  const a0 = (rank / n) * Math.PI * 2;
  const elapsed = (now - info.phaseStart) / 1000;

  const angleAt = (sec: number, total: number) => {
    // 行香由慢到快：角速度从 0.12 加到 0.4 弧度/秒
    const w0 = 0.12, w1 = 0.4;
    return a0 + w0 * sec + ((w1 - w0) * sec * sec) / (2 * Math.max(1, total));
  };

  switch (info.phase) {
    case 'daban':
      return null;
    case 'xingxiang': {
      const p = loopPos(angleAt(elapsed, plan.xingxiangMs / 1000));
      return { ...p, anim: 'walk', y: 0.5 };
    }
    case 'zhijing': {
      // 香板一响，从行香队列走回自己的座位
      const from = plan.xingxiangMs > 0 ? loopPos(angleAt(plan.xingxiangMs / 1000, plan.xingxiangMs / 1000)) : loopPos(a0);
      const k = Math.min(1, info.t / 0.7);
      if (k < 1) {
        const x = from.x + (sx - from.x) * k, z = from.z + (sz - from.z) * k;
        return { x, z, ry: Math.atan2(sx - from.x, sz - from.z), anim: 'walk', y: 0.5 + (SEAT_Y - 0.5) * Math.max(0, (k - 0.8) / 0.2) };
      }
      return { x: sx, z: sz, ry: sry, anim: 'sit', y: SEAT_Y };
    }
    case 'zuoxiang':
      return { x: sx, z: sz, ry: sry, anim: 'sit', y: SEAT_Y };
    case 'kaijing':
      // 前半段仍坐着按摩，后半段下座
      return info.t < 0.6 ? { x: sx, z: sz, ry: sry, anim: 'sit', y: SEAT_Y } : null;
    default:
      return null;
  }
}

export function walkPhase(plan: SessionPlan, now: number) {
  return ((now - plan.startAt) / 1000) * 5;
}

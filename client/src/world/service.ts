// 定时共修：每天早课、晚课（北京时间 05:30、18:00），所有人同一时刻一起听、一起诵《心经》三遍。
// 和一支香一样，只靠时间算进度：同一时刻每个人看到的经文位置相同，不需要服务器逐字同步。
// 网址加 ?svc=1 可以让下一场在一分钟后开始，方便预览。
import { now } from '../store';
import { XINJING } from '../texts';

export const CHANT_FLAT = XINJING.title + '\n' + XINJING.body + XINJING.ending.map((x) => x + '。').join('');
export const CHANT_CHARS = [...CHANT_FLAT];
export const TOGETHER_STEP = 720;          // 每字毫秒，与“缓”一档相同
export const TOGETHER_ROUNDS = 3;
const OPENING_MS = 24_000;                 // 开头的钟鼓
const CLOSING_MS = 12_000;

export interface Service { id: 'zaoke' | 'wanke'; name: string; startAt: number; chantAt: number; endAt: number }

const BJ = 8 * 3600_000;
const SLOTS = [{ id: 'zaoke' as const, name: '早课', h: 5, m: 30 }, { id: 'wanke' as const, name: '晚课', h: 18, m: 0 }];
const preview = typeof location !== 'undefined' && new URLSearchParams(location.search).has('svc') ? Date.now() + 60_000 : 0;

function make(id: Service['id'], name: string, startAt: number): Service {
  const chantAt = startAt + OPENING_MS;
  return { id, name, startAt, chantAt, endAt: chantAt + TOGETHER_ROUNDS * CHANT_CHARS.length * TOGETHER_STEP + CLOSING_MS };
}

/** 正在进行或下一场 */
export function currentService(t = now()): Service & { live: boolean } {
  if (preview && t < make('wanke', '晚课', preview).endAt) { const s = make('wanke', '晚课', preview); return { ...s, live: t >= s.startAt }; }
  const day = Math.floor((t + BJ) / 86400_000) * 86400_000 - BJ; // 北京时间当天零点
  for (const d of [-1, 0, 1]) for (const sl of SLOTS) {
    const s = make(sl.id, sl.name, day + d * 86400_000 + (sl.h * 60 + sl.m) * 60_000);
    if (t < s.endAt) return { ...s, live: t >= s.startAt };
  }
  return { ...make('zaoke', '早课', day + 86400_000 + 330 * 60_000), live: false };
}

/** 一起诵经此刻念到第几遍第几个字；还在钟鼓阶段时 idx 为 -1 */
export function togetherPos(s: Service, t = now()) {
  if (t < s.chantAt) return { round: 0, idx: -1 };
  const k = Math.floor((t - s.chantAt) / TOGETHER_STEP);
  const round = Math.floor(k / CHANT_CHARS.length);
  if (round >= TOGETHER_ROUNDS) return { round: TOGETHER_ROUNDS, idx: -2 };
  return { round, idx: k % CHANT_CHARS.length };
}

export function clock(t: number) {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 钟楼、鼓楼：登楼后站到大钟 / 大鼓前，可以撞钟、击鼓。
// 撞钟：拉撞木、松手撞向钟身，一下余音约五秒，余音未尽不再撞。击鼓：一下一槌，或“擂一通鼓”（由慢到快再收住）。
// 声音只在自己这里响（不打扰别人）；寺院按时的晨钟暮鼓仍由早晚课时间线统一敲。
import { useStore, local } from '../store';
import { play, unlockAudio } from '../audio';
import { TOWERS, TOWER_H } from './plan';
import { goTo } from './Player';
import { addCount } from './counts';

export const strike = { bellAt: 0, drumAt: 0, drumHand: 0 };
let rollTimers: number[] = [];

export function atInstrument(kind: 'bell' | 'drum') {
  const t = TOWERS.find((x) => x.kind === kind)!;
  return local.y > TOWER_H - 0.3 && Math.hypot(local.x - t.stand.x, local.z - t.stand.z) < 0.9;
}

export function goToInstrument(kind: 'bell' | 'drum') {
  const t = TOWERS.find((x) => x.kind === kind)!;
  goTo(t.stand.x, t.stand.z, { label: kind === 'bell' ? '大钟前' : '大鼓前', ry: t.stand.ry, onArrive: () => { local.camYaw = t.stand.ry + Math.PI + (kind === 'bell' ? 0.8 : -0.8); useStore.getState().set({ instrument: kind }); } });
}

export function strikeBell() {
  const st = useStore.getState();
  const nowT = performance.now();
  if (nowT - strike.bellAt < 5000) { st.say('钟声余韵未尽，稍候再撞'); return false; }
  unlockAudio();
  strike.bellAt = nowT;
  // 撞木先后拉，约 0.6 秒后撞上钟身
  setTimeout(() => play('bell'), 600);
  addCount('bell');
  return true;
}

export function strikeDrum(soft = 1) {
  unlockAudio();
  strike.drumAt = performance.now();
  strike.drumHand = 1 - strike.drumHand;
  play('drum', 0, 'faqi', 0.92 + soft * 0.1);
  addCount('drum');
}

/** 擂一通鼓：由慢到快，再渐慢收住，三下重槌结束 */
export function drumRoll() {
  stopRoll();
  const gaps: number[] = [];
  for (let i = 0; i < 6; i++) gaps.push(900 - i * 60);
  for (let i = 0; i < 20; i++) gaps.push(Math.max(180, 520 - i * 18));
  for (let i = 0; i < 6; i++) gaps.push(300 + i * 90);
  gaps.push(900, 900);
  let t = 0;
  for (const g of gaps) { rollTimers.push(window.setTimeout(() => strikeDrum(), t)); t += g; }
  rollTimers.push(window.setTimeout(() => { rollTimers = []; useStore.getState().say('一通鼓毕'); }, t));
}
export function stopRoll() { rollTimers.forEach(clearTimeout); rollTimers = []; }
export function rolling() { return rollTimers.length > 0; }

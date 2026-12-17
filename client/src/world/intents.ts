// “意图一键化”：点一个按钮，自己走过去、坐下、开始。每一步都可以“停止”。
import { useStore, local, mySession, now } from '../store';
import { goTo, requestCushion, nearestFreeCushion, startLibai, standUp, gesture } from './Player';
import { CHANTANG, COURTYARD, WAYPOINTS } from './plan';
import { beginSelfSit } from '../ui/Panels';
import { makePlan, phaseAt, canJoin } from '../../../shared/session';
import { joinGroupSession } from '../net';
import { LAYOUT } from '../../../shared/layout';

function busy() {
  const st = useStore.getState();
  if (mySession()) { st.say('一支香进行中'); return true; }
  if (st.chanting || st.selfSit) { st.say('请先结束当前的功课'); return true; }
  return false;
}

/** 在大殿蒲团上做某件事：不在蒲团上就先找最近的空蒲团走过去坐下 */
function onCushion(then: () => void, what: string) {
  if (busy()) return;
  const st = useStore.getState();
  if (local.cushion >= 0) { then(); return; }
  const i = nearestFreeCushion(999);
  if (i < 0) { st.say('蒲团都有同修了，请稍候'); return; }
  st.set({ panel: null });
  requestCushion(i, then);
  st.say(`前往大雄宝殿 · ${what}`);
}

export function intentLibai() {
  onCushion(() => { startLibai(); useStore.getState().say('礼佛三拜'); useStore.getState().set({ panel: null }); }, '礼佛');
}

export function intentChant() {
  onCushion(() => useStore.getState().set({ panel: 'chant', chantAuto: true }), '诵经');
}

export function intentSit() {
  onCushion(() => {
    const last = loadSitPref();
    beginSelfSit(last.min, last.method);
    useStore.getState().set({ panel: null });
  }, '静坐');
}

export function loadSitPref(): { min: number; method: 'shuxi' | 'suixi' | 'mozhao' } {
  try { const v = JSON.parse(localStorage.getItem('chan.sit') ?? ''); if (v.min && v.method) return v; } catch { /* 没存过 */ }
  return { min: 10, method: 'shuxi' };
}

/** 禅堂一支香：独修走到禅堂坐下再开始；随众先登记再走过去 */
export function intentSolo(sitMin: number, xing: boolean, quick: boolean) {
  const st = useStore.getState();
  if (busy()) return;
  standUp();
  st.set({ panel: null });
  const [sx, sz] = CHANTANG.seats[0];
  goTo(sx, sz + 1.2, {
    label: '禅堂', ry: Math.PI,
    onArrive: () => {
      const plan = makePlan({ id: 's' + Date.now(), startAt: now(), sitMin, xingxiangMin: xing ? 5 : 0, mode: 'solo', quick });
      useStore.getState().set({ soloPlan: plan });
    },
  });
}

export function intentJoinGroup() {
  const st = useStore.getState();
  const g = st.groupPlan;
  if (!g || !canJoin(g, now())) return;
  joinGroupSession();
  st.set({ panel: null });
  const info = phaseAt(g, now());
  if (!info) st.say('已登记，打板时请到禅堂');
  const w = WAYPOINTS.find((p) => p.id === 'chantang')!;
  goTo(w.x, w.z, { label: '禅堂', ry: w.ry });
}

/** 上香：先到香炉东侧的烛台前请香、点香，再到炉前举香、问讯、插香（流程见 ui/IncenseRite.tsx） */
export function intentIncense() {
  if (busy()) return;
  const B = COURTYARD.burner;
  goTo(B.x + 2.4, B.z + 1.05, {
    label: '烛台', ry: Math.PI,
    onArrive: () => useStore.getState().set({ closeup: 'incense', panel: null }),
  });
}

/** 地图上的地点 */
export function intentPlace(id: string) {
  const w = WAYPOINTS.find((p) => p.id === id);
  if (!w) return;
  const st = useStore.getState();
  if (id === 'chantang') {
    const g = st.groupPlan; const p = g ? phaseAt(g, now()) : null;
    if (!mySession() && p && (p.phase === 'zhijing' || p.phase === 'zuoxiang')) { st.say('坐香中，请等下一支香'); return; }
  }
  if (busy()) return;
  st.set({ panel: null });
  goTo(w.x, w.z, { label: w.label, ry: w.ry });
}

export function near(x: number, z: number, r: number) { return Math.hypot(local.x - x, local.z - z) < r; }
export const nearBurner = () => near(COURTYARD.burner.x, COURTYARD.burner.z, 6);
export const nearChantang = () => near(LAYOUT.chantang.cx, LAYOUT.chantang.cz, 14);

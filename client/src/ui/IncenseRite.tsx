// 上香：按寺院常见的礼仪一步步来，简单、自然、有仪式感。
// 请香（三支：戒、定、慧）→ 烛台点香 → 轻摇熄灭明火（不用嘴吹）→ 持香走到炉前、面朝大殿 →
// 举香齐眉、默念发愿 → 持香问讯三次 → 左手插香：先中（供养佛）、次右（供养法）、后左（供养僧）→ 合掌问讯，退步离开。
// 画面不挡住人物：底部一张小卡片，3D 里人物照着走位、问讯。
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { goTo, gesture, cancelRoute } from '../world/Player';
import { COURTYARD } from '../world/plan';
import { addCount, getCount } from '../world/counts';
import { play, unlockAudio } from '../audio';

const VOWS = ['愿一切众生离苦得乐', '愿家人平安吉祥', '愿自己少烦少恼、智慧增长', '默然一念，不作他想'];
const SLOTS = [
  { label: '中', x: 60, offer: '供养佛' },
  { label: '右', x: 84, offer: '供养法' },
  { label: '左', x: 36, offer: '供养僧' },
];
type Step = 'take' | 'light' | 'shake' | 'walk' | 'raise' | 'bow' | 'insert' | 'done';
const ORDER: Step[] = ['take', 'light', 'shake', 'walk', 'raise', 'bow', 'insert', 'done'];

function end() { useStore.getState().set({ closeup: null }); }

export function IncenseRite() {
  const [step, setStep] = useState<Step>('take');
  const [vow, setVow] = useState(0);
  const [hold, setHold] = useState(0);         // 举香进度 0..1
  const [bows, setBows] = useState(0);
  const [bowBusy, setBowBusy] = useState(false);
  const [inserted, setInserted] = useState(0);
  const [wrong, setWrong] = useState('');
  const holdT = useRef<number | null>(null);
  const st = useStore.getState();
  const n = ORDER.indexOf(step);

  const next = (s: Step) => { setWrong(''); setStep(s); };

  // 持香走到炉前
  useEffect(() => {
    if (step !== 'walk') return;
    const B = COURTYARD.burner;
    const ok = goTo(B.x, B.z + 2.3, { label: '香炉', ry: Math.PI, onArrive: () => next('raise') });
    if (!ok) next('raise');
  }, [step]);

  // 按住举香三秒
  useEffect(() => () => { if (holdT.current) cancelAnimationFrame(holdT.current); }, []);
  const startHold = () => {
    const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / 3000);
      setHold(k);
      if (k >= 1) { holdT.current = null; next('bow'); return; }
      holdT.current = requestAnimationFrame(tick);
    };
    holdT.current = requestAnimationFrame(tick);
  };
  const stopHold = () => { if (holdT.current) { cancelAnimationFrame(holdT.current); holdT.current = null; } setHold((h) => (h >= 1 ? h : 0)); };

  const bow = () => {
    if (bowBusy) return;
    gesture('wenxun');
    setBowBusy(true);
    setTimeout(() => {
      setBowBusy(false);
      setBows((b) => { const v = b + 1; if (v >= 3) next('insert'); return v; });
    }, 2500);
  };

  const insert = (i: number) => {
    if (i !== inserted) { setWrong(`这一支请插在${SLOTS[inserted].label}边`); return; }
    setWrong('');
    unlockAudio(); play('bead', 0, 'faqi', 0.6);
    const v = inserted + 1;
    setInserted(v);
    if (v === 3) {
      useStore.getState().set({ incenseAt: Date.now() });
      addCount('incense');
      setTimeout(() => next('done'), 700);
    }
  };

  const finish = () => {
    gesture('heshi');
    end();
    useStore.getState().say('戒香、定香、慧香，愿此香云遍十方');
  };
  const cancel = () => { cancelRoute(true); end(); st.say('已放下香'); };

  const lit = n >= ORDER.indexOf('shake');
  const ember = n > ORDER.indexOf('shake');
  return (
    <div className="rite" onPointerDown={(e) => e.stopPropagation()}>
      <div className="rite-steps">{['请香', '点香', '持香', '发愿', '问讯', '插香', '礼毕'].map((t, i) => {
        const at = [0, 1, 3, 4, 5, 6, 7][i];
        return <span key={t} className={n >= at ? (n === at || (i === 1 && n === 2) ? 'cur' : 'done') : ''}>{t}</span>;
      })}</div>
      <div className="rite-body">
        <svg className="rite-art" viewBox="0 0 120 100" width="120" height="100" aria-hidden>
          {step === 'insert' || step === 'done' ? (
            <g>
              <ellipse cx="60" cy="70" rx="46" ry="16" fill="#6b5038" />
              <ellipse cx="60" cy="66" rx="40" ry="12" fill="#cfc3a3" />
              {SLOTS.map((s, i) => (
                <g key={i}>
                  {i < inserted ? (
                    <g><line x1={s.x} y1="66" x2={s.x} y2="22" stroke="#a8452a" strokeWidth="2.4" /><circle cx={s.x} cy="22" r="2.4" fill="#ff7a3a" /></g>
                  ) : step === 'insert' && i === inserted ? (
                    <circle cx={s.x} cy="66" r="5" fill="none" stroke="#ffd47a" strokeWidth="1.6"><animate attributeName="r" values="4;7;4" dur="1.4s" repeatCount="indefinite" /></circle>
                  ) : null}
                </g>
              ))}
            </g>
          ) : (
            <g transform={step === 'raise' ? `translate(0 ${-14 * hold})` : undefined}>
              {/* 三支香 */}
              {n >= 1 && [52, 60, 68].map((x, i) => (
                <g key={x} className={step === 'shake' ? 'wiggle' : ''}>
                  <line x1={x} y1="88" x2={x + (i - 1) * 2} y2="24" stroke="#a8452a" strokeWidth="2.4" />
                  {lit && !ember && <path d={`M${x + (i - 1) * 2 - 3} 24 Q${x + (i - 1) * 2} 10 ${x + (i - 1) * 2 + 3} 24Z`} fill="#ffb648" />}
                  {ember && <circle cx={x + (i - 1) * 2} cy="24" r="2.4" fill="#ff7a3a" />}
                  {ember && <path d={`M${x + (i - 1) * 2} 22 q-4 -6 0 -12 q4 -6 0 -12`} stroke="#ffffff88" strokeWidth="1.2" fill="none" />}
                </g>
              ))}
              {n === 0 && [44, 52, 60, 68, 76].map((x) => <line key={x} x1={x} y1="90" x2={x} y2="40" stroke="#a8452a" strokeWidth="2.2" opacity="0.7" />)}
              {step === 'light' && <g><rect x="76" y="62" width="10" height="26" fill="#d4443a" /><path d="M81 46 Q76 56 81 62 Q86 56 81 46Z" fill="#ffd06a" /></g>}
              {n >= 1 && <rect x="49" y="78" width="22" height="12" rx="5" fill="#e8c79a" />}
            </g>
          )}
        </svg>
        <div className="rite-text">
          {step === 'take' && <><b>请香</b><p>从香案上请香三支，代表戒香、定香、慧香。香不在多，心诚即可。</p></>}
          {step === 'light' && <><b>点香</b><p>把三支香的香头一起凑近烛火点燃。</p></>}
          {step === 'shake' && <><b>熄灭明火</b><p>香头起了火苗，轻轻摇动让明火熄灭，只留香头红光。不要用嘴吹。</p></>}
          {step === 'walk' && <><b>持香到炉前</b><p>香头朝上，持香走到香炉前，面朝大殿站定。</p></>}
          {step === 'raise' && <><b>举香发愿</b><p>右手持香，左手护在外侧，举至齐眉，心中默念：</p>
            <div className="chips">{VOWS.map((v, i) => <button key={v} className={vow === i ? 'on' : ''} onClick={() => setVow(i)}>{v}</button>)}</div></>}
          {step === 'bow' && <><b>持香问讯</b><p>面向大殿，持香问讯三次。（{bows} / 3）</p></>}
          {step === 'insert' && <><b>插香</b><p>用左手插香：{SLOTS[Math.min(inserted, 2)].label === '中' ? '第一支插在中间，供养佛' : SLOTS[Math.min(inserted, 2)].label === '右' ? '第二支插在右边，供养法' : '第三支插在左边，供养僧'}。点香炉里发光的位置。</p>
            {wrong && <p className="rite-wrong">{wrong}</p>}</>}
          {step === 'done' && <><b>礼毕</b><p>香已插好。合掌问讯，退后两步再转身离开，不要背对佛像直接走开。今天上香 {getCount('incense')} 次。</p></>}
        </div>
      </div>
      <div className="rite-actions">
        {step === 'take' && <button className="primary" onClick={() => next('light')}>取三支香</button>}
        {step === 'light' && <button className="primary" onClick={() => next('shake')}>凑近烛火点燃</button>}
        {step === 'shake' && <button className="primary" onClick={() => next('walk')}>轻轻摇灭明火</button>}
        {step === 'walk' && <button disabled>正在走到香炉前…</button>}
        {step === 'raise' && (
          <button className="primary hold" style={{ ['--k' as string]: hold }}
            onPointerDown={(e) => { e.preventDefault(); startHold(); }} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold}>
            {hold > 0 ? `“${VOWS[vow]}”` : '按住，举香齐眉（约三秒）'}
          </button>
        )}
        {step === 'bow' && <button className="primary" disabled={bowBusy} onClick={bow}>{bowBusy ? '问讯中…' : `问讯（第 ${bows + 1} 次）`}</button>}
        {step === 'insert' && SLOTS.map((s, i) => <button key={i} className={i === inserted ? 'primary' : ''} disabled={i < inserted} onClick={() => insert(i)}>插在{s.label}边 · {s.offer}</button>)}
        {step === 'done' && <button className="primary" onClick={finish}>合掌问讯，离开</button>}
        {step !== 'done' && <button onClick={cancel}>放下香</button>}
      </div>
    </div>
  );
}

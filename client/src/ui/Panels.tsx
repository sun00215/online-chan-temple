import { useEffect, useRef, useState } from 'react';
import { useStore, now, mySession, local, others } from '../store';
import { phaseAt, canJoin, makePlan, PHASE_LABEL, sessionEnd } from '../../../shared/session';
import { joinGroupSession, leaveGroupSession, isOnline } from '../net';
import { CHANTANG, HALL, WAYPOINTS, BUILDINGS, COURTYARD } from '../world/plan';
import { standUp, startLibai } from '../world/Player';
import { intentSolo, intentJoinGroup, intentPlace, loadSitPref } from '../world/intents';
import { XINJING, ETIQUETTE, KAIJING_TIPS, SHUXI_TIPS, METHODS } from '../texts';
import { play, unlockAudio, applySettings, CREDITS, CREDITS_NOTE } from '../audio';
import type { SoundSettings, SkyMode } from '../store';
import { saveSky } from '../store';
import { currentService, togetherPos, clock, CHANT_CHARS } from '../world/service';
import { LAYOUT } from '../../../shared/layout';

export function useTick(ms = 500) {
  const [, set] = useState(0);
  useEffect(() => { const id = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(id); }, [ms]);
}

export function fmt(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="sheet" onPointerDown={(e) => e.stopPropagation()}>
      <div className="sheet-head"><span>{title}</span><button className="x" onClick={onClose}>关闭</button></div>
      <div className="sheet-body">{children}</div>
    </div>
  );
}

/** 禅堂一支香：全站定时共修 + 独修 */
export function SessionPanel() {
  useTick();
  const st = useStore();
  const close = () => st.set({ panel: null });
  const t = now();
  const g = st.groupPlan;
  const gInfo = g ? phaseAt(g, t) : null;
  const mine = mySession();
  const [sitMin, setSitMin] = useState(20);
  const [xing, setXing] = useState(true);

  const startSolo = (quick: boolean) => intentSolo(sitMin, xing, quick);

  if (mine) {
    const info = phaseAt(mine.plan, t);
    const locked = info && (info.phase === 'zhijing' || info.phase === 'zuoxiang');
    return (
      <Sheet title={mine.plan.mode === 'solo' ? '独修 · 一支香' : '随众 · 一支香'} onClose={close}>
        <p className="big">{info ? PHASE_LABEL[info.phase] : '即将开始'}{info && info.phase !== 'done' && <small>　本段还有 {fmt(info.phaseEnd - t)}</small>}</p>
        <p className="muted">全程约 {Math.round((sessionEnd(mine.plan) - mine.plan.startAt) / 60000)} 分钟。止静之后请不要离开，确有急事可从侧门安静离开。</p>
        <div className="row">
          {locked ? <button onClick={() => leaveQuietly()}>中途离开（走侧门）</button>
            : <button onClick={() => leaveQuietly()}>{mine.plan.mode === 'solo' ? '结束独修' : '不参加这支香'}</button>}
          {info?.phase === 'zuoxiang' && <button className="primary" onClick={() => st.set({ minimal: true, panel: null })}>极简坐香画面</button>}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="禅堂 · 一支香" onClose={close}>
      <h4>全站定时共修</h4>
      {!isOnline() && <p className="muted">现在是独修模式，没有连上多人服务，所以暂时没有定时共修。</p>}
      {isOnline() && g && (
        <>
          <p>
            {!gInfo ? <>下一支香 <b>{fmt(g.startAt - t)}</b> 后打板</> : <>当前：<b>{PHASE_LABEL[gInfo.phase]}</b>，本段还有 {fmt(gInfo.phaseEnd - t)}</>}
            　坐香 {Math.round(g.zuoxiangMs / 60000) || 1} 分钟 · 已随众 {st.groupSeats.length} 人
          </p>
          {canJoin(g, t) ? <button className="primary" onClick={() => intentJoinGroup()}>随众参加（自动走到禅堂）</button>
            : <p className="muted">坐香已经开始，请等下一支香。</p>}
        </>
      )}
      <h4>独修</h4>
      <div className="row">
        {[20, 30, 40].map((m) => <button key={m} className={sitMin === m ? 'on' : ''} onClick={() => setSitMin(m)}>坐香 {m} 分钟</button>)}
      </div>
      <label className="check"><input type="checkbox" checked={xing} onChange={(e) => setXing(e.target.checked)} /> 先行香 5 分钟</label>
      <p className="muted">{SHUXI_TIPS}</p>
      <div className="row">
        <button className="primary" onClick={() => startSolo(false)}>开始独修（自动走到禅堂）</button>
        <button onClick={() => startSolo(true)}>快速体验（约 2 分半）</button>
      </div>
    </Sheet>
  );
}

export function leaveQuietly() {
  const st = useStore.getState();
  const mine = mySession();
  if (!mine) return;
  if (mine.plan.mode === 'solo') st.set({ soloPlan: null, minimal: false });
  else { leaveGroupSession(); st.set({ mySeat: -1, minimal: false }); }
  const info = phaseAt(mine.plan, now());
  if (info && (info.phase === 'zhijing' || info.phase === 'zuoxiang' || info.phase === 'xingxiang')) {
    local.locked = false;
    local.teleport = { x: CHANTANG.sideOutside.x, z: CHANTANG.sideOutside.z, ry: -Math.PI / 2 };
  }
  st.set({ panel: null });
}

/** 大殿诵经：心经，屏幕滚动经文，木鱼一字一声 */
export function ChantPanel() {
  const st = useStore();
  const [speed, setSpeed] = useState<'slow' | 'mid'>('slow');
  const [idx, setIdx] = useState(-1);
  const timer = useRef<number | null>(null);
  const chars = useRef<string[]>([]);
  const box = useRef<HTMLDivElement>(null);

  // 经题单独一行；标点不敲木鱼
  const flat = XINJING.title + '\n' + XINJING.body + XINJING.ending.map((x) => x + '。').join('');

  const stop = () => {
    if (timer.current) clearInterval(timer.current); timer.current = null; setIdx(-1);
    st.set({ chanting: false });
  };
  const start = () => {
    if (local.cushion < 0) { st.say('请先坐上蒲团'); return; }
    chars.current = [...flat];
    st.set({ chanting: true });
    let i = 0; setIdx(0);
    const step = speed === 'slow' ? 720 : 520;
    timer.current = window.setInterval(() => {
      const ch = chars.current[i];
      if (ch && !'，。：\n'.includes(ch)) play('muyu', 0, 'chant');
      i++;
      if (i >= chars.current.length) { stop(); st.say('诵经圆满。愿以此功德，普及于一切'); return; }
      setIdx(i);
    }, step);
  };
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  // 一键“诵经”：坐上蒲团后直接开始
  useEffect(() => { if (st.chantAuto) { st.set({ chantAuto: false }); start(); } }, []); // eslint-disable-line
  useEffect(() => {
    const el = box.current?.querySelector('.cur');
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [idx]);

  return (
    <Sheet title="大雄宝殿 · 诵经" onClose={() => { stop(); st.set({ panel: local.cushion >= 0 ? 'cushion' : null }); }}>
      {idx < 0 && (
        <>
          <p>《{XINJING.title}》　{XINJING.translator}　约 3 分钟</p>
          <p className="muted">大悲咒（约 10 分钟）与完整早课（约 60 分钟）还在准备，经文需请法师校对后上线。</p>
          <div className="row">
            <button className={speed === 'slow' ? 'on' : ''} onClick={() => setSpeed('slow')}>缓</button>
            <button className={speed === 'mid' ? 'on' : ''} onClick={() => setSpeed('mid')}>中</button>
            <button className="primary" onClick={start}>开始诵经</button>
          </div>
        </>
      )}
      {idx >= 0 && (
        <>
          <div className="sutra" ref={box}>
            {[...flat].map((c, i) => c === '\n' ? <br key={i} /> : <span key={i} className={i === idx ? 'cur' : i < idx ? 'done' : ''}>{c}</span>)}
          </div>
          <div className="row"><button onClick={stop}>停止</button></div>
        </>
      )}
    </Sheet>
  );
}

/** 天色：默认跟随本地时间；也可以固定成白天、黄昏或夜晚（只改画面，不影响早晚课时间） */
export function SkyPanel() {
  const st = useStore();
  const opts: { k: SkyMode; label: string; tip: string }[] = [
    { k: 'auto', label: '跟随本地时间', tip: '早晚有晨昏，夜里见星月' },
    { k: 'day', label: '白天', tip: '晴空、白云' },
    { k: 'dusk', label: '黄昏', tip: '暮色、淡月' },
    { k: 'night', label: '夜晚', tip: '明月、星空、灯火' },
  ];
  return (
    <Sheet title="天色" onClose={() => st.set({ panel: null })}>
      <div className="sky-opts">
        {opts.map((o) => (
          <button key={o.k} className={st.skyMode === o.k ? 'on' : ''} onClick={() => { saveSky(o.k); st.set({ skyMode: o.k }); }}>
            {o.label}<br /><span className="muted small">{o.tip}</span>
          </button>
        ))}
      </div>
      <p className="muted small">只改变画面的天色，早晚课仍按北京时间进行。</p>
    </Sheet>
  );
}

export function EtiquettePanel() {
  const set = useStore((s) => s.set);
  return (
    <Sheet title="寺院礼仪" onClose={() => set({ panel: null })}>
      <ul className="rules">{ETIQUETTE.map((r) => <li key={r}>{r}</li>)}</ul>
    </Sheet>
  );
}

export function MapPanel() {
  const set = useStore((s) => s.set);
  const L = LAYOUT;
  return (
    <Sheet title="寺院地图 · 点地点自动走过去" onClose={() => set({ panel: null })}>
      <svg viewBox="-36 -46 78 110" className="map">
        <rect x={L.wall.x0} y={L.wall.z0} width={L.wall.x1 - L.wall.x0} height={L.wall.z1 - L.wall.z0} className="m-wall" />
        <rect x={-2.1} y={-20} width={4.2} height={74} className="m-path" />
        {BUILDINGS.map((b) => (
          <g key={b.id}><rect x={b.cx - b.w / 2} y={b.cz - b.d / 2} width={b.w} height={b.d} className="m-b" /><text x={b.cx} y={b.cz + 1.5}>{b.name}</text></g>
        ))}
        <rect x={COURTYARD.pond.x0} y={COURTYARD.pond.z0} width={COURTYARD.pond.x1 - COURTYARD.pond.x0} height={COURTYARD.pond.z1 - COURTYARD.pond.z0} className="m-pond" />
        {WAYPOINTS.map((w) => (
          <g key={w.id} className="m-pt" onClick={() => intentPlace(w.id)}>
            <circle cx={w.x} cy={w.z} r={2.4} />
          </g>
        ))}
        <circle cx={local.x} cy={local.z} r={1.6} className="m-me" />
      </svg>
      <div className="row places">{WAYPOINTS.map((w) => <button key={w.id} onClick={() => intentPlace(w.id)}>{w.label}</button>)}</div>
    </Sheet>
  );
}

/** 坐香时的极简画面：只留佛像轮廓、计时与同修人数；3D 渲染暂停，省电 */
export function MinimalSit() {
  useTick(1000);
  const st = useStore();
  const mine = mySession();
  const [count, setCount] = useState(0);
  const self = st.selfSit;
  if (!mine && !self) return null;
  const info = mine ? phaseAt(mine.plan, now())
    : { phase: (now() < self!.endAt ? 'zuoxiang' : 'kaijing') as 'zuoxiang' | 'kaijing', phaseEnd: self!.endAt, phaseStart: self!.startAt, t: 0 };
  if (!info) return null;
  const n = !mine || mine.plan.mode === 'solo' ? 1 : st.groupSeats.length;
  return (
    <div className="minimal" onPointerDown={(e) => e.stopPropagation()}>
      <svg viewBox="0 0 100 100" className="silhouette" aria-hidden>
        <circle cx="50" cy="40" r="26" className="halo" />
        <path d="M50 22c-5 0-8 4-8 9s3 9 8 9 8-4 8-9-3-9-8-9zM34 52c3-6 9-9 16-9s13 3 16 9l4 14c6 1 12 4 12 9H18c0-5 6-8 12-9z" />
      </svg>
      <div className="m-phase">{PHASE_LABEL[info.phase]}</div>
      {st.showTimer && info.phase !== 'done' && <div className="m-time">{fmt(info.phaseEnd - now())}</div>}
      <div className="m-count">{n > 1 ? `${n} 位同修在堂` : self ? `静坐 · ${METHODS[self.method].label}` : '独修'}</div>
      {info.phase === 'zuoxiang' && (
        <button className="m-shuxi" onClick={() => setCount((c) => (c % 10) + 1)}>{count ? `数息 ${'一二三四五六七八九十'[count - 1]}` : '数息（可轻点计数，可不用）'}</button>
      )}
      {info.phase === 'kaijing' && <p className="m-tip">{KAIJING_TIPS}</p>}
      <div className="m-actions">
        <button onClick={() => st.set({ showTimer: !st.showTimer })}>{st.showTimer ? '隐藏计时' : '显示计时'}</button>
        <button onClick={() => st.set({ minimal: false })}>{mine ? '回到禅堂画面' : '回到大殿画面'}</button>
        {mine ? <button onClick={() => leaveQuietly()}>中途离开</button> : <button onClick={() => endSelfSit()}>出定</button>}
      </div>
    </div>
  );
}

export function KaijingTip() {
  useTick(1000);
  const mine = mySession();
  const minimal = useStore((s) => s.minimal);
  if (!mine || minimal) return null;
  const info = phaseAt(mine.plan, now());
  if (info?.phase !== 'kaijing') return null;
  return <div className="tip-card">{KAIJING_TIPS}</div>;
}

export function endSelfSit() {
  const st = useStore.getState();
  if (!st.selfSit) return;
  play('yinqing');
  st.set({ selfSit: null, minimal: false });
}

/** 大殿静坐：引磬三声起坐 */
export function beginSelfSit(min: number, method: keyof typeof METHODS) {
  const st = useStore.getState();
  if (local.cushion < 0 && !local.perch) return;
  const t = now();
  play('yinqing'); play('yinqing', 1.6); play('yinqing', 3.2);
  st.set({ selfSit: { startAt: t, endAt: t + min * 60_000, method } });
  try { localStorage.setItem('chan.sit', JSON.stringify({ min, method })); } catch { /* 无痕模式 */ }
}

/** 坐在大殿蒲团上：自己选做什么 */
export function CushionPanel() {
  useTick(1000);
  const st = useStore();
  const [min, setMin] = useState(() => loadSitPref().min);
  const [method, setMethod] = useState<keyof typeof METHODS>(() => loadSitPref().method);
  if (st.cushion < 0) return null;
  const self = st.selfSit;
  const startSit = () => beginSelfSit(min, method);
  return (
    <Sheet title="大雄宝殿 · 蒲团" onClose={() => st.set({ panel: null })}>
      {self ? (
        <>
          <p className="big">静坐中<small>　{METHODS[self.method].label} · 还有 {fmt(self.endAt - now())}</small></p>
          <p className="muted">{METHODS[self.method].tip}</p>
          <div className="row">
            <button className="primary" onClick={() => st.set({ minimal: true, panel: null })}>极简画面</button>
            <button onClick={endSelfSit}>出定</button>
          </div>
        </>
      ) : (
        <>
          <h4>静坐</h4>
          <div className="row">
            {(Object.keys(METHODS) as (keyof typeof METHODS)[]).map((m) => (
              <button key={m} className={method === m ? 'on' : ''} onClick={() => setMethod(m)}>{METHODS[m].label}</button>
            ))}
          </div>
          <p className="muted small">{METHODS[method].tip}</p>
          <div className="row">
            {[5, 10, 20, 30].map((m) => <button key={m} className={min === m ? 'on' : ''} onClick={() => setMin(m)}>{m} 分钟</button>)}
            <button className="primary" onClick={startSit}>开始静坐</button>
          </div>
          <h4>诵经与礼佛</h4>
          <div className="row">
            <button onClick={() => st.set({ panel: 'chant' })}>诵《心经》</button>
            <button onClick={() => { startLibai(); st.say('顶礼三拜'); st.set({ panel: null }); }}>礼佛三拜</button>
            <button onClick={() => standUp()}>起身</button>
          </div>
          <p className="muted small">话头禅需要老师当面指导，这里只介绍不教学。</p>
        </>
      )}
    </Sheet>
  );
}

/** 声音：总开关 + 环境 / 诵经 / 法器三路，各自开关与音量；后台播放；录音出处 */
export function SoundPanel() {
  const st = useStore();
  const s = st.soundSettings;
  const upd = (p: Partial<SoundSettings>) => { unlockAudio(); st.set({ soundSettings: { ...s, ...p } }); setTimeout(applySettings, 0); };
  const rows: { key: 'ambient' | 'chant' | 'faqi'; label: string; tip: string }[] = [
    { key: 'ambient', label: '环境', tip: '林间风、山林、放生池流水' },
    { key: 'chant', label: '诵经', tip: '诵经与木鱼' },
    { key: 'faqi', label: '法器', tip: '大钟、板、香板、引磬' },
  ];
  return (
    <Sheet title="声音" onClose={() => st.set({ panel: null })}>
      <div className="row">
        <button className={s.on ? 'on primary' : 'primary'} onClick={() => upd({ on: !s.on })}>{s.on ? '声音已开 · 点此静音' : '打开声音'}</button>
      </div>
      {rows.map((r) => {
        const onKey = (r.key + 'On') as 'ambientOn' | 'chantOn' | 'faqiOn';
        return (
          <div key={r.key} className={'snd-row' + (s.on && s[onKey] ? '' : ' off')}>
            <button className={s[onKey] ? 'on' : ''} onClick={() => upd({ [onKey]: !s[onKey] } as Partial<SoundSettings>)}>{r.label}</button>
            <input type="range" min={0} max={1} step={0.05} value={s[r.key]} aria-label={r.label + '音量'}
              onChange={(e) => upd({ [r.key]: Number(e.target.value), [onKey]: true } as Partial<SoundSettings>)} />
            <span className="muted small">{r.tip}</span>
          </div>
        );
      })}
      <label className="snd-bg"><input type="checkbox" checked={s.background} onChange={(e) => upd({ background: e.target.checked })} /> 切到别的页面时继续播放（静坐、一支香进行中时总是继续）</label>
      <p className="muted small">每天早课（北京时间 05:30）、晚课（18:00），大家一起听诵《心经》。下一场：{currentService().name} {clock(currentService().startAt)}</p>
      <h4>录音出处</h4>
      <ul className="credits">
        {CREDITS.map((c) => <li key={c.what}><b>{c.what}</b>　{c.src} · {c.author} · {c.license} · <a href={c.url} target="_blank" rel="noreferrer">来源</a></li>)}
      </ul>
      <p className="muted small">{CREDITS_NOTE}</p>
    </Sheet>
  );
}

/** 早晚课：所有人同一时刻一起听、一起诵《心经》三遍 */
export function TogetherPanel() {
  useTick(250);
  const st = useStore();
  const box = useRef<HTMLDivElement>(null);
  const s = currentService();
  const pos = togetherPos(s);
  useEffect(() => { box.current?.querySelector('.cur')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [pos.idx]);
  const leave = () => st.set({ together: false, panel: null });
  return (
    <Sheet title={`${s.name} · 大家一起诵《心经》`} onClose={() => st.set({ panel: null })}>
      {!s.live ? (
        <p>{s.name}将在 {clock(s.startAt)} 开始。到时钟鼓声起，所有在寺里的人一起诵《心经》三遍。</p>
      ) : pos.idx === -1 ? (
        <p className="big">钟鼓声中，请合掌静候<small>　{fmt(s.chantAt - now())} 后起腔</small></p>
      ) : pos.idx === -2 ? (
        <p className="big">{s.name}圆满<small>　愿以此功德，普及于一切</small></p>
      ) : (
        <>
          <p className="muted small">第{['一', '二', '三'][pos.round]}遍 · 和大家同一个字 · 木鱼一字一声</p>
          <div className="sutra" ref={box}>
            {CHANT_CHARS.map((c, i) => c === '\n' ? <br key={i} /> : <span key={i} className={i === pos.idx ? 'cur' : i < pos.idx ? 'done' : ''}>{c}</span>)}
          </div>
        </>
      )}
      <div className="row">
        <button onClick={() => st.set({ panel: null })}>收起经本（继续听）</button>
        <button onClick={leave}>不听了</button>
      </div>
    </Sheet>
  );
}

/** 一起听时的木鱼：按时间线逐字敲，经本收起也照常 */
export function TogetherAudio() {
  const last = useRef(-1);
  useEffect(() => {
    const id = setInterval(() => {
      const st = useStore.getState();
      const s = currentService();
      if (!st.together || !s.live) { last.current = -1; return; }
      const { idx, round } = togetherPos(s);
      const k = round * 10000 + idx;
      if (idx < 0 || k === last.current) return;
      last.current = k;
      const ch = CHANT_CHARS[idx];
      if (ch && !'，。：\n'.includes(ch)) play('muyu', 0, 'chant');
    }, 60);
    return () => clearInterval(id);
  }, []);
  return null;
}

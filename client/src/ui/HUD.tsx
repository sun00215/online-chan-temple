import { useEffect, useRef, useState } from 'react';
import { useStore, isTouch, now, mySession, others } from '../store';
import { ZONE_LABEL, CHAT_ZONES } from '../../../shared/layout';
import { phaseAt, PHASE_LABEL } from '../../../shared/session';
import { gesture, input, standUp, startLibai, cancelRoute, stopPetting } from '../world/Player';
import { intentLibai, intentSit, loadSitPref, nearChantang as nearChantangFn } from '../world/intents';
import { nearby } from '../world/interact';
import { local } from '../store';
import { sendChat, isOnline } from '../net';
import { SessionPanel, ChantPanel, EtiquettePanel, MapPanel, MinimalSit, KaijingTip, CushionPanel, SoundPanel, TogetherPanel, TogetherAudio, SkyPanel, endSelfSit, beginSelfSit, useTick, fmt } from './Panels';
import { dayLight } from '../world/Scene';
import { Closeup } from './Closeup';
import { StrikeCard } from './StrikeCard';
import { currentService, clock } from '../world/service';
import { unlockAudio } from '../audio';

function timeOfDay() {
  const h = dayLight().h;
  if (h < 5) return '夜深'; if (h < 7) return '清晨'; if (h < 11) return '上午'; if (h < 13) return '午时';
  if (h < 17) return '下午'; if (h < 19) return '黄昏'; return '夜晚';
}

export function HUD() {
  useTick(500);
  const st = useStore();
  const t = now();
  const mine = mySession();
  const g = st.groupPlan;
  const gInfo = g ? phaseAt(g, t) : null;
  const zone = st.zone;
  const canChat = isOnline() && CHAT_ZONES.includes(zone);
  const notice = st.notice && Date.now() - st.noticeAt < 6000 ? st.notice : '';

  return (
    <div className="hud">
      <div className="top-left">
        <div className="zone">{ZONE_LABEL[zone]}</div>
        <div className="sub">{timeOfDay()} · {st.net === 'online' ? `多人在线 · ${others.size + 1} 人在寺` : st.net === 'connecting' ? '连接中…' : '独修模式'}</div>
        {g && st.net === 'online' && (
          <div className="chip">禅堂 · {gInfo ? `${PHASE_LABEL[gInfo.phase]} ${gInfo.phase !== 'done' ? fmt(gInfo.phaseEnd - t) : ''}` : `下一支香 ${fmt(g.startAt - t)}`}</div>
        )}
        <ServiceChip />
        {st.selfSit && <div className="chip mine">静坐 · {fmt(st.selfSit.endAt - t)}</div>}
        {mine && <div className="chip mine">{mine.plan.mode === 'solo' ? '独修中' : '随众中'} · {(() => { const i = phaseAt(mine.plan, t); return i ? PHASE_LABEL[i.phase] : ''; })()}</div>}
      </div>
      <div className="top-right">
        <button onClick={() => st.set({ panel: 'map' })}>地图</button>
        <button onClick={() => st.set({ panel: 'etiquette' })}>礼仪</button>
        <button onClick={() => st.set({ panel: st.panel === 'sky' ? null : 'sky' })}>天色</button>
        <button className={st.soundSettings.on ? '' : 'muted-btn'} onClick={() => st.set({ panel: st.panel === 'sound' ? null : 'sound' })}>{st.soundSettings.on ? '声音' : '声音 · 静音'}</button>
      </div>
      {notice && <div className="notice">{notice}</div>}
      <KaijingTip />

      {isTouch && !mine && !st.chanting && !st.selfSit && <Joystick />}
      {!isTouch && !st.panel && !mine && <div className="keys-hint">W A S D 或方向键行走 · 拖动画面转视角 · 滚轮远近{zone === 'hall' ? ' · 点蒲团可坐下' : ''}</div>}

      {st.going !== null && !mine && (
        <div className="going"><span>正在前往{st.going ? ' ' + st.going : ''}…</span><button onClick={() => { cancelRoute(); st.say('已停下'); }}>停止</button></div>
      )}
      {!st.minimal && <ActionBar />}
      {canChat && !mine && <ChatBox />}

      {st.panel === 'session' && <SessionPanel />}
      {st.panel === 'chant' && <ChantPanel />}
      {st.panel === 'etiquette' && <EtiquettePanel />}
      {st.panel === 'map' && <MapPanel />}
      {st.panel === 'cushion' && <CushionPanel />}
      {st.panel === 'sound' && <SoundPanel />}
      {st.panel === 'together' && <TogetherPanel />}
      {st.panel === 'sky' && <SkyPanel />}
      <TogetherAudio />
      {st.minimal && <MinimalSit />}
      <Closeup />
      <StrikeCard />
      <Resting />
    </div>
  );
}

/**
 * 底部动作栏（参考 Sansa）：常驻四个动作；走近某处或某物时，上面一行冒出对应的情境按钮（最多两个）。
 * 站着：合掌 礼佛 念珠 木鱼；坐在蒲团上：礼佛 诵经 静坐 念珠；坐单、石凳上：静坐 念珠。屏幕上总数不超过六个。
 */
function ActionBar() {
  const st = useStore();
  const mine = mySession();
  const onCushion = st.cushion >= 0;
  const main: { k: string; label: string; on?: boolean; fn: () => void }[] = [];
  const ctx: { k: string; label: string; fn: () => void }[] = [];
  const mala = { k: 'mala', label: '念珠', fn: () => st.set({ closeup: 'mala', panel: null }) };
  const muyu = { k: 'muyu', label: '木鱼', fn: () => st.set({ closeup: 'muyu', panel: null }) };
  if (st.closeup || st.instrument) return null;
  if (mine) {
    if (mine.plan.mode === 'solo' || st.net === 'online') ctx.push({ k: 'session', label: '一支香', fn: () => st.set({ panel: 'session' }) });
  } else if (st.selfSit) {
    main.push({ k: 'min', label: '极简画面', fn: () => st.set({ minimal: true, panel: null }) }, mala, { k: 'out', label: '出定', fn: endSelfSit });
  } else if (st.chanting) {
    main.push({ k: 'chant', label: '经本', on: st.panel === 'chant', fn: () => st.set({ panel: st.panel === 'chant' ? null : 'chant' }) });
  } else if (onCushion) {
    main.push({ k: 'libai', label: '礼佛', fn: () => { startLibai(); st.say('礼佛三拜'); st.set({ panel: null }); } });
    main.push({ k: 'chant', label: '诵经', fn: () => st.set({ panel: 'chant', chantAuto: true }) });
    main.push({ k: 'sit', label: '静坐', fn: intentSit });
    main.push(mala);
    ctx.push({ k: 'up', label: '起身', fn: () => standUp() }, muyu);
  } else if (st.perch) {
    main.push({ k: 'sit', label: '静坐', fn: () => { const p = loadSitPref(); beginSelfSit(p.min, p.method); } }, mala);
    if (st.perch === 'bench') main.push(muyu);
    ctx.push({ k: 'up', label: '起身', fn: () => standUp() });
  } else if (st.petting) {
    main.push({ k: 'heshi', label: '合掌', fn: () => { stopPetting(); gesture('heshi'); } });
    ctx.push({ k: 'up', label: '起身', fn: stopPetting });
  } else {
    main.push({ k: 'heshi', label: '合掌', fn: () => gesture('heshi') });
    main.push({ k: 'libai', label: '礼佛', fn: intentLibai });
    main.push(mala, muyu);
    for (const it of nearby().slice(0, 2)) ctx.push({ k: it.id, label: it.label, fn: it.run });
    if (ctx.length < 2 && nearestOther(3)) ctx.push({ k: 'wenxun', label: '问讯', fn: () => gesture('wenxun') });
    if (ctx.length < 2 && nearChantangFn() && st.zone !== 'chantang') ctx.push({ k: 'session', label: '一支香', fn: () => st.set({ panel: 'session' }) });
    if (ctx.length < 2 && st.zone === 'chantang') ctx.push({ k: 'session', label: '一支香', fn: () => st.set({ panel: 'session' }) });
  }
  const shownCtx = ctx.slice(0, Math.min(2, 6 - main.length));
  return (
    <div className="actions" onPointerDown={(e) => e.stopPropagation()}>
      {shownCtx.length > 0 && <div className="ctxrow">{shownCtx.map((b) => <button key={b.k} className="ctx" onClick={b.fn}><i />{b.label}</button>)}</div>}
      <div className="actionbar">{main.map((b) => <button key={b.k} className={b.on ? 'on' : ''} onClick={b.fn}>{b.label}</button>)}</div>
    </div>
  );
}

function nearestOther(r: number) {
  for (const o of others.values()) if (Math.hypot(o.x - local.x, o.z - local.z) < r) return o;
  return null;
}

/** 切到别的页面再回来：先盖一层“暂歇片刻”，点一下再继续（静坐、一支香、开了后台播放时不打扰） */
function Resting() {
  const st = useStore();
  useEffect(() => {
    const on = () => {
      const s = useStore.getState();
      if (document.hidden && !s.selfSit && !mySession() && !s.soundSettings.background && !s.minimal) s.set({ resting: true });
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  if (!st.resting) return null;
  return (
    <div className="resting" onPointerDown={(e) => e.stopPropagation()}>
      <div className="r-title">暂歇片刻</div>
      <p>刚才离开了一会儿，寺里一切如常</p>
      <button className="primary" onClick={() => { st.set({ resting: false }); unlockAudio(); }}>继续在这里修行</button>
    </div>
  );
}

/** 左上角：下一场早晚课；进行中可以点“一起听” */
function ServiceChip() {
  const st = useStore();
  const s = currentService();
  const t = now();
  if (s.live) {
    return <button className="chip svc live" onClick={() => { unlockAudio(); st.set({ together: true, panel: 'together' }); }}>
      {s.name}进行中 · {st.together ? '一起听中' : '一起听'}
    </button>;
  }
  const mins = Math.round((s.startAt - t) / 60000);
  return <div className="chip svc">下一场：{s.name} {clock(s.startAt)}{mins <= 60 ? ` · ${mins} 分钟后` : ''}</div>;
}

function ChatBox() {
  const [v, setV] = useState('');
  return (
    <form className="chat" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { sendChat(v); setV(''); } (document.activeElement as HTMLElement)?.blur(); }}>
      <input value={v} maxLength={40} placeholder="庭院里可轻声交流（殿内止语）" onChange={(e) => setV(e.target.value)} />
    </form>
  );
}

function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const R = 48;
  const update = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy); if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    setKnob({ x: dx, y: dy }); input.fx = dx / R; input.fz = dy / R;
  };
  const end = () => { active.current = null; setKnob({ x: 0, y: 0 }); input.fx = 0; input.fz = 0; };
  return (
    <div ref={base} className="joy"
      onPointerDown={(e) => { e.stopPropagation(); active.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); update(e); }}
      onPointerMove={(e) => { if (active.current === e.pointerId) update(e); }}
      onPointerUp={end} onPointerCancel={end}>
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

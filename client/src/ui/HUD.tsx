import { useRef, useState } from 'react';
import { useStore, isTouch, now, mySession, others } from '../store';
import { ZONE_LABEL, CHAT_ZONES } from '../../../shared/layout';
import { phaseAt, PHASE_LABEL } from '../../../shared/session';
import { gesture, input, requestCushion, nearestFreeCushion, standUp } from '../world/Player';
import { sendChat, isOnline } from '../net';
import { SessionPanel, ChantPanel, EtiquettePanel, MapPanel, MinimalSit, KaijingTip, CushionPanel, useTick, fmt } from './Panels';
import { dayLight } from '../world/Scene';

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
  const nearChantang = zone === 'chantang' || zone === 'courtyard';
  const notice = st.notice && Date.now() - st.noticeAt < 6000 ? st.notice : '';

  return (
    <div className="hud">
      <div className="top-left">
        <div className="zone">{ZONE_LABEL[zone]}</div>
        <div className="sub">{timeOfDay()} · {st.net === 'online' ? `多人在线 · ${others.size + 1} 人在寺` : st.net === 'connecting' ? '连接中…' : '独修模式'}</div>
        {g && st.net === 'online' && (
          <div className="chip">禅堂 · {gInfo ? `${PHASE_LABEL[gInfo.phase]} ${gInfo.phase !== 'done' ? fmt(gInfo.phaseEnd - t) : ''}` : `下一支香 ${fmt(g.startAt - t)}`}</div>
        )}
        {st.selfSit && <div className="chip mine">大殿静坐 · {fmt(st.selfSit.endAt - t)}</div>}
        {mine && <div className="chip mine">{mine.plan.mode === 'solo' ? '独修中' : '随众中'} · {(() => { const i = phaseAt(mine.plan, t); return i ? PHASE_LABEL[i.phase] : ''; })()}</div>}
      </div>
      <div className="top-right">
        <button onClick={() => st.set({ panel: 'map' })}>地图</button>
        <button onClick={() => st.set({ panel: 'etiquette' })}>礼仪</button>
        <button onClick={() => st.set({ sound: !st.sound })}>{st.sound ? '声音 开' : '声音 关'}</button>
      </div>
      {notice && <div className="notice">{notice}</div>}
      <KaijingTip />

      {isTouch && !mine && !st.chanting && !st.selfSit && <Joystick />}
      {!isTouch && !st.panel && !mine && <div className="keys-hint">W A S D 或方向键行走 · 拖动画面转视角 · 滚轮远近{zone === 'hall' ? ' · 点蒲团可坐下' : ''}</div>}

      <div className="bottom-right">
        {zone === 'hall' && !mine && st.cushion < 0 && <button className="ctx" onClick={() => { const i = nearestFreeCushion(99); if (i >= 0) requestCushion(i); else st.say('蒲团都有人了'); }}>坐上蒲团</button>}
        {st.cushion >= 0 && <button className="ctx" onClick={() => st.set({ panel: 'cushion' })}>蒲团</button>}
        {st.cushion >= 0 && !st.selfSit && !st.chanting && <button onClick={() => standUp()}>起身</button>}
        {(nearChantang || mine) && <button className="ctx" onClick={() => st.set({ panel: 'session' })}>一支香</button>}
        {!mine && !st.chanting && st.cushion < 0 && <>
          <button onClick={() => gesture('heshi')}>合掌</button>
          <button onClick={() => gesture('wenxun')}>问讯</button>
        </>}
      </div>
      {canChat && !mine && <ChatBox />}

      {st.panel === 'session' && <SessionPanel />}
      {st.panel === 'chant' && <ChantPanel />}
      {st.panel === 'etiquette' && <EtiquettePanel />}
      {st.panel === 'map' && <MapPanel />}
      {st.panel === 'cushion' && <CushionPanel />}
      {st.minimal && <MinimalSit />}
    </div>
  );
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

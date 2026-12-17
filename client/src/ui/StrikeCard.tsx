// 钟楼、鼓楼上的敲击卡片：站到大钟 / 大鼓前出现，走开自动收起。
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { atInstrument, strikeBell, strikeDrum, drumRoll, stopRoll, rolling } from '../world/towers';
import { getCount } from '../world/counts';

export function StrikeCard() {
  const kind = useStore((s) => s.instrument);
  const [, setT] = useState(0);
  useEffect(() => {
    if (!kind) return;
    const id = setInterval(() => {
      if (!atInstrument(kind)) { stopRoll(); useStore.getState().set({ instrument: null }); }
      setT((t) => t + 1);
    }, 300);
    return () => clearInterval(id);
  }, [kind]);
  if (!kind) return null;
  const leave = () => { stopRoll(); useStore.getState().set({ instrument: null }); };
  if (kind === 'bell') {
    return (
      <div className="strike-card" onPointerDown={(e) => e.stopPropagation()}>
        <b>大钟</b>
        <p>双手拉住撞木的绳子，往后一拉，松手撞向钟身的撞座。一下之后，等余音渐渐散去再撞下一下。今天撞钟 {getCount('bell')} 下。</p>
        <p className="muted small">闻钟声，烦恼轻；智慧长，菩提生。</p>
        <div className="rite-actions">
          <button className="primary" onClick={() => { if (strikeBell()) useStore.getState().say('当——'); }}>撞钟</button>
          <button onClick={leave}>离开</button>
        </div>
      </div>
    );
  }
  const r = rolling();
  return (
    <div className="strike-card" onPointerDown={(e) => e.stopPropagation()}>
      <b>大鼓</b>
      <p>双手执槌，左右交替击打鼓心。可以一下一下自己敲，也可以擂一通鼓：由慢到快，再渐渐收住。今天击鼓 {getCount('drum')} 下。</p>
      <div className="rite-actions">
        <button className="primary" disabled={r} onClick={() => strikeDrum()}>击鼓</button>
        {r ? <button onClick={stopRoll}>停下</button> : <button onClick={drumRoll}>擂一通鼓</button>}
        <button onClick={leave}>离开</button>
      </div>
    </div>
  );
}

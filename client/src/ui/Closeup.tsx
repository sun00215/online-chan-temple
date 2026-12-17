// 念珠、木鱼的全屏特写（参考 Sansa）：背景虚化，只留法器本身；手机上用手指滑、点即可。
// 计数只给自己看，存在本机，没有排行。
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { play, unlockAudio } from '../audio';
import { addCount, getCount } from '../world/counts';
import { IncenseRite } from './IncenseRite';

const CN = '〇一二三四五六七八九十';
function cnNum(n: number) { return n <= 10 ? CN[n] : n < 20 ? '十' + CN[n - 10] : CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : ''); }

const RECITE = [
  { id: 'amituo', label: '南无阿弥陀佛' },
  { id: 'shijia', label: '南无本师释迦牟尼佛' },
  { id: 'guanyin', label: '南无观世音菩萨' },
  { id: 'none', label: '只数不念' },
];

export function Closeup() {
  const which = useStore((s) => s.closeup);
  if (!which) return null;
  return which === 'mala' ? <Mala /> : which === 'incense' ? <IncenseRite /> : <Muyu />;
}

function close() { useStore.getState().set({ closeup: null }); }

/** 念珠：按住上下滑动拨珠，一百零八颗一圈 */
function Mala() {
  const cv = useRef<HTMLCanvasElement>(null);
  const [count, setCount] = useState(0);
  const [lap, setLap] = useState(1);
  const [today, setToday] = useState(() => getCount('mala'));
  const [recite, setRecite] = useState(() => localStorage.getItem('chan.recite') ?? 'amituo');
  const [flash, setFlash] = useState(0);
  const st = useRef({ off: 0, vel: 0, drag: false, lastY: 0, lastT: 0, counted: 0, snap: 0 });
  const SP = 52; // 珠距（像素）

  const advance = () => {
    unlockAudio();
    play('bead', 0, 'faqi', 0.95 + Math.random() * 0.1);
    setToday(addCount('mala'));
    setFlash(performance.now());
    setCount((c) => {
      const n = c + 1;
      if (n >= 108) { play('yinqing', 0.15); setLap((l) => l + 1); useStore.getState().say('一圈圆满'); return 0; }
      return n;
    });
  };

  useEffect(() => {
    const c = cv.current!; const g = c.getContext('2d')!;
    let raf = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; };
    resize(); window.addEventListener('resize', resize);
    const draw = () => {
      const s = st.current;
      if (!s.drag) {
        // 松手后吸附到最近一颗
        const target = Math.round(s.off / SP) * SP;
        s.off += (target - s.off) * 0.18;
      }
      // 每越过一颗珠子计一次（只算往下拨）
      const k = Math.floor((s.off + SP / 2) / SP);
      while (k > s.counted) { s.counted++; advance(); }
      if (k < s.counted) s.counted = k;

      const W = c.width, H = c.height; g.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2, R = 19 * dpr, sp = SP * dpr;
      // 线
      g.strokeStyle = 'rgba(120,70,40,0.6)'; g.lineWidth = 2 * dpr;
      g.beginPath();
      for (let y = -H; y <= H * 2; y += 8) { const x = cx + Math.sin(y / H * 2.2) * 30 * dpr; if (y === -H) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
      const frac = (((s.off * dpr) % sp) + sp) % sp;
      const base = Math.floor(s.off / SP);
      const N = Math.ceil(H / sp / 2) + 2;
      for (let j = -N; j <= N; j++) {
        const yy = cy + j * sp + frac;
        const x = cx + Math.sin(yy / H * 2.2) * 30 * dpr;
        const idx = (((j - base) % 108) + 108) % 108;
        const guru = idx === 0;
        const r = guru ? R * 1.35 : R;
        const near = 1 - Math.min(1, Math.abs(yy - cy) / (H * 0.55));
        const grd = g.createRadialGradient(x - r * 0.35, yy - r * 0.4, r * 0.1, x, yy, r);
        grd.addColorStop(0, guru ? '#e9b77a' : '#c98a56'); grd.addColorStop(0.55, guru ? '#a8652e' : '#8a4f2a'); grd.addColorStop(1, '#4a2614');
        g.globalAlpha = 0.35 + near * 0.65;
        g.fillStyle = grd; g.beginPath(); g.arc(x, yy, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,240,220,0.35)'; g.beginPath(); g.ellipse(x - r * 0.35, yy - r * 0.45, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2); g.fill();
        if (guru) { g.fillStyle = '#b8432f'; g.fillRect(x - 3 * dpr, yy - r - 22 * dpr, 6 * dpr, 20 * dpr); }
      }
      g.globalAlpha = 1;
      // 拇指位置
      g.strokeStyle = 'rgba(255,230,170,0.55)'; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(cx + Math.sin(cy / H * 2.2) * 30 * dpr, cy, R * 1.6, 0, Math.PI * 2); g.stroke();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowDown') { e.preventDefault(); st.current.off = Math.round(st.current.off / SP) * SP + SP; }
      if (e.code === 'Escape') close();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const down = (e: React.PointerEvent) => { const s = st.current; s.drag = true; s.lastY = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const s = st.current; if (!s.drag) return;
    const dy = e.clientY - s.lastY; s.lastY = e.clientY;
    if (dy > 0) s.off += dy; // 只能往下拨，像真的拨珠
  };
  const up = () => { st.current.drag = false; };
  const word = RECITE.find((r) => r.id === recite)!;
  const showWord = recite !== 'none' && flash > 0;

  return (
    <div className="closeup" onPointerDown={(e) => e.stopPropagation()}>
      <canvas ref={cv} className="mala-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => { if (e.deltaY > 0) st.current.off += Math.min(SP, e.deltaY * 0.5); }} />
      <div className="cu-top">
        <div className="cu-count">{count} <small>/ 108</small></div>
        <div className="cu-sub">第{cnNum(lap)}圈 · 今日 {today} 颗</div>
      </div>
      {showWord && <div className="cu-word" key={flash}>{word.label}</div>}
      <div className="cu-hint">按住念珠往下拨，一颗一念{recite === 'none' ? '' : `：${word.label}`}</div>
      <div className="cu-bottom">
        <div className="chips center">
          {RECITE.map((r) => <button key={r.id} className={recite === r.id ? 'on' : ''} onClick={() => { setRecite(r.id); try { localStorage.setItem('chan.recite', r.id); } catch { /* 无痕 */ } }}>{r.label}</button>)}
        </div>
        <button className="cu-close" onClick={close}>放下念珠</button>
      </div>
    </div>
  );
}

/** 木鱼：点一下敲一下，也可以自动敲（慢、中两档） */
function Muyu() {
  const [hits, setHits] = useState(0);
  const [today, setToday] = useState(() => getCount('muyu'));
  const [auto, setAuto] = useState<0 | 1 | 2>(0);
  const [beat, setBeat] = useState(0);
  const strike = () => {
    unlockAudio();
    play('muyu', 0, 'chant', 0.97 + Math.random() * 0.06);
    setHits((h) => h + 1); setToday(addCount('muyu')); setBeat(performance.now());
  };
  useEffect(() => {
    if (!auto) return;
    const id = setInterval(strike, auto === 1 ? 900 : 620);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); strike(); } if (e.code === 'Escape') close(); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const k = Math.max(0, 1 - (performance.now() - beat) / 180);
  return (
    <div className="closeup" onPointerDown={(e) => e.stopPropagation()}>
      <div className="cu-top">
        <div className="cu-count">{hits}</div>
        <div className="cu-sub">今日 {today} 下</div>
      </div>
      <button className={'muyu' + (k > 0 ? ' hit' : '')} key={beat} onPointerDown={(e) => { e.preventDefault(); strike(); }} aria-label="敲木鱼">
        <svg viewBox="0 0 240 200" width="100%" height="100%">
          <defs>
            <radialGradient id="wood" cx="38%" cy="32%" r="75%"><stop offset="0" stopColor="#d9864a" /><stop offset="0.55" stopColor="#a4502a" /><stop offset="1" stopColor="#5a2614" /></radialGradient>
          </defs>
          {/* 红色坐垫 */}
          <ellipse cx="120" cy="182" rx="104" ry="13" fill="#0004" />
          <path d="M22 170 Q120 150 218 170 Q222 182 120 186 Q18 182 22 170Z" fill="#a8452a" />
          <path d="M30 168 Q120 152 210 168" stroke="#e3b866" strokeWidth="2" fill="none" />
          {/* 木鱼本体：圆身，前面一道深长的口缝 */}
          <ellipse cx="120" cy="104" rx="98" ry="70" fill="url(#wood)" />
          <path d="M30 116 Q120 136 210 116 Q206 128 120 140 Q34 128 30 116Z" fill="#2a0f06" />
          <path d="M34 118 Q120 132 206 118" stroke="#5a2614" strokeWidth="2" fill="none" />
          {/* 鱼鳞刻纹 */}
          {[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => (
            <path key={r + '-' + c} d={`M${62 + c * 26 + (r % 2) * 13} ${62 + r * 14} q13 10 26 0`} stroke="#7a3a1a" strokeWidth="2.2" fill="none" opacity={0.7 - r * 0.15} />
          )))}
          {/* 高光 */}
          <path d="M60 64 Q84 42 118 44" stroke="#f0c08a66" strokeWidth="9" fill="none" strokeLinecap="round" />
        </svg>
        <span className="mallet" />
        {k > 0 && <span className="ripple" />}
      </button>
      <div className="cu-hint">点木鱼敲一下（空格键也可以）</div>
      <div className="cu-bottom">
        <div className="chips center">
          <button className={auto === 0 ? 'on' : ''} onClick={() => setAuto(0)}>自己敲</button>
          <button className={auto === 1 ? 'on' : ''} onClick={() => setAuto(1)}>自动 · 缓</button>
          <button className={auto === 2 ? 'on' : ''} onClick={() => setAuto(2)}>自动 · 中</button>
        </div>
        <button className="cu-close" onClick={close}>放下木鱼</button>
      </div>
    </div>
  );
}

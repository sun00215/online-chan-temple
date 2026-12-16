import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useRef, useState } from 'react';
import * as THREE from 'three';
import { useStore, type Anim, type AvatarConfig } from '../store';
import { Avatar, SKINS, HAIRS, HAIR_COLORS, KINDS, type Kind } from '../world/Avatar';
import { GRAD } from '../world/materials';
import { unlockAudio, playBells } from '../audio';
import { connect, serverUrl } from '../net';
import { ETIQUETTE } from '../texts';

function Turntable({ anim }: { anim: Anim }) {
  const g = useRef<THREE.Group>(null);
  const avatar = useStore((s) => s.avatar);
  const ph = useRef(0);
  const pr = useRef(0);
  useFrame((_, dt) => {
    g.current!.rotation.y += dt * (anim === 'libai' ? 0.15 : 0.45);
    ph.current += dt * 6;
    pr.current = (pr.current + dt / 13.5) % 1; // 礼佛三拜循环演示
  });
  return <group ref={g} position-y={-0.68}><Suspense fallback={null}><Avatar config={avatar} anim={anim} walkPhaseRef={ph} progressRef={pr} /></Suspense></group>;
}

function Chips<T extends string | number | boolean>({ value, options, onPick }: { value: T; options: [T, string, string?][]; onPick: (v: T) => void }) {
  return (
    <div className="chips">
      {options.map(([v, label, swatch]) => (
        <button key={String(v)} className={value === v ? 'on' : ''} onClick={() => onPick(v)}>
          {swatch && <span className="swatch" style={{ background: swatch }} />}{label}
        </button>
      ))}
    </div>
  );
}

export function Select() {
  const { name, avatar, set } = useStore();
  const [tab, setTab] = useState<'look' | 'dress'>('look');
  const [anim, setAnim] = useState<Anim>('idle');
  const upd = (p: Partial<AvatarConfig>) => {
    const next = { ...avatar, ...p };
    if (p.kind && p.kind !== avatar.kind) { next.color = 0; next.kasaya = p.kind === 'monk'; next.manyi = false; }
    set({ avatar: next });
  };
  const enter = () => {
    unlockAudio();
    playBells(1);
    const n = name.trim() || '居士';
    try { localStorage.setItem('chan.avatar', JSON.stringify(avatar)); localStorage.setItem('chan.name', n); } catch { /* 无痕模式下不保存 */ }
    set({ entered: true, name: n });
    if (!useStore.getState().soundSettings.on) setTimeout(() => useStore.getState().say('声音默认关闭，可点右上角“声音”打开，三路音量可分开调'), 1500);
    connect(n, avatar);
  };
  const outfitColors = KINDS[avatar.kind].colors.map(([l, c], i) => [i, l, c] as [number, string, string]);
  const monk = avatar.kind === 'monk';
  return (
    <div className="select">
      <div className="select-card">
        <h1>云上禅寺</h1>
        <p className="sub">线上禅修 · 禅宗版　首版预览</p>
        <div className="select-grid">
          <div>
            <div className="preview">
              <Canvas camera={{ position: [0, 0.05, 3.3], fov: 30 }} onCreated={({ gl }) => { gl.setClearColor('#e9dfc8'); }}>
                <hemisphereLight args={['#fff6e6', '#8a7a62', 1.6]} />
                <directionalLight position={[2, 3, 3]} intensity={1.6} />
                <Turntable anim={anim} />
                <mesh rotation-x={-Math.PI / 2} position-y={-0.68}><circleGeometry args={[0.9, 32]} /><meshToonMaterial color="#d8cbb0" gradientMap={GRAD} /></mesh>
              </Canvas>
            </div>
            <div className="chips center">
              {([['idle', '站'], ['walk', '走'], ['heshi', '合掌'], ['sit', '坐'], ['libai', '礼佛']] as [Anim, string][]).map(([a, l]) => (
                <button key={a} className={anim === a ? 'on' : ''} onClick={() => setAnim(a)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="field">称呼
              <input value={name} maxLength={12} placeholder="居士" onChange={(e) => set({ name: e.target.value })} />
            </label>
            <div className="opt-label">形象</div>
            <Chips value={avatar.kind} options={(Object.keys(KINDS) as Kind[]).map((k) => [k, KINDS[k].label] as [Kind, string])} onPick={(kind) => upd({ kind })} />
            <div className="tabs">
              {([['look', '样貌'], ['dress', '衣着与法物']] as const).map(([k, l]) => (
                <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
              ))}
            </div>
            {tab === 'look' && (
              <div className="opts">
                {!monk && <>
                  <div className="opt-label">男众 / 女众</div>
                  <Chips value={avatar.body} options={[['m', '男众'], ['f', '女众']]} onPick={(body) => upd({ body, hair: body === 'f' ? 'bun' : 'short' })} />
                </>}
                <div className="opt-label">肤色</div>
                <Chips value={avatar.skin} options={SKINS.map((c, i) => [i, ['浅', '自然', '小麦', '深'][i], c] as [number, string, string])} onPick={(skin) => upd({ skin })} />
                {!monk && <>
                  <div className="opt-label">发型</div>
                  <Chips value={avatar.hair} options={HAIRS.map((h) => [h.id, h.label] as [typeof h.id, string])} onPick={(hair) => upd({ hair })} />
                  <div className="opt-label">发色</div>
                  <Chips value={avatar.hairColor} options={HAIR_COLORS.map((c, i) => [i, ['黑', '深棕', '灰白', '银白'][i], c] as [number, string, string])} onPick={(hairColor) => upd({ hairColor })} />
                </>}
                {monk && <p className="muted small">出家众为落发相。请在家居士选“在家居士”，不要穿僧服。</p>}
              </div>
            )}
            {tab === 'dress' && (
              <div className="opts">
                <div className="opt-label">{monk ? '僧服颜色' : '海青颜色'}</div>
                <Chips value={avatar.color} options={outfitColors} onPick={(color) => upd({ color })} />
                {monk ? (
                  <>
                    <div className="opt-label">袈裟</div>
                    <Chips value={avatar.kasaya} options={[[false, '不搭'], [true, '搭袈裟（上殿时）']]} onPick={(kasaya) => upd({ kasaya })} />
                  </>
                ) : (
                  <>
                    <div className="opt-label">缦衣</div>
                    <Chips value={avatar.manyi} options={[[false, '不搭'], [true, '搭缦衣']]} onPick={(manyi) => upd({ manyi })} />
                    <p className="muted small">缦衣是受过五戒的居士在海青外搭的，未受戒请不要选。</p>
                  </>
                )}
                <div className="opt-label">念珠</div>
                <Chips value={avatar.mala} options={[['none', '不戴'], ['wrist', '手串'], ['neck', '挂珠']]} onPick={(mala) => upd({ mala })} />
              </div>
            )}
            <p className="muted small">{serverUrl() ? '将连接多人服务，与同修一起共修。' : '当前为独修预览：没有连接多人服务，寺里只有你一人。'}</p>
            <button className="primary wide" onClick={enter}>入寺</button>
          </div>
        </div>
        <details className="rules-mini">
          <summary>入寺须知</summary>
          <ul>{ETIQUETTE.map((r) => <li key={r}>{r}</li>)}</ul>
        </details>
      </div>
    </div>
  );
}

import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { useStore, type Anim, type AvatarConfig } from '../store';
import { Avatar, SKINS, HAIRS, HAIR_COLORS, OUTFITS } from '../world/Avatar';
import { GRAD } from '../world/materials';
import { unlockAudio, playBells } from '../audio';
import { connect, serverUrl } from '../net';
import { ETIQUETTE } from '../texts';

function Turntable({ anim }: { anim: Anim }) {
  const g = useRef<THREE.Group>(null);
  const avatar = useStore((s) => s.avatar);
  const ph = useRef(0);
  useFrame((_, dt) => { g.current!.rotation.y += dt * 0.45; ph.current += dt * 6; });
  return <group ref={g} position-y={-0.78}><Avatar config={avatar} anim={anim} walkPhaseRef={ph} /></group>;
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
  const [tab, setTab] = useState<'look' | 'dress' | 'acc'>('look');
  const [anim, setAnim] = useState<Anim>('idle');
  const upd = (p: Partial<AvatarConfig>) => {
    const next = { ...avatar, ...p };
    if (p.outfit && p.outfit !== avatar.outfit) next.color = 0;
    if (next.outfit !== 'haiqing') next.manyi = false;
    set({ avatar: next });
  };
  const enter = () => {
    unlockAudio();
    playBells(1);
    const n = name.trim() || '居士';
    try { localStorage.setItem('chan.avatar', JSON.stringify(avatar)); localStorage.setItem('chan.name', n); } catch { /* 无痕模式下不保存 */ }
    set({ entered: true, name: n });
    connect(n, avatar);
  };
  const outfitColors = OUTFITS[avatar.outfit].colors.map(([l, c], i) => [i, l, c] as [number, string, string]);
  return (
    <div className="select">
      <div className="select-card">
        <h1>云上禅寺</h1>
        <p className="sub">线上禅修 · 禅宗版　首版预览</p>
        <div className="select-grid">
          <div>
            <div className="preview">
              <Canvas camera={{ position: [0, 0.35, 3.1], fov: 32 }} onCreated={({ gl }) => { gl.setClearColor('#e9dfc8'); }}>
                <hemisphereLight args={['#fff6e6', '#8a7a62', 1.6]} />
                <directionalLight position={[2, 3, 3]} intensity={1.6} />
                <Turntable anim={anim} />
                <mesh rotation-x={-Math.PI / 2} position-y={-0.78}><circleGeometry args={[0.9, 32]} /><meshToonMaterial color="#d8cbb0" gradientMap={GRAD} /></mesh>
              </Canvas>
            </div>
            <div className="chips center">
              {([['idle', '站'], ['walk', '走'], ['heshi', '合掌'], ['sit', '坐']] as [Anim, string][]).map(([a, l]) => (
                <button key={a} className={anim === a ? 'on' : ''} onClick={() => setAnim(a)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="field">称呼
              <input value={name} maxLength={12} placeholder="居士" onChange={(e) => set({ name: e.target.value })} />
            </label>
            <div className="tabs">
              {([['look', '样貌'], ['dress', '服装'], ['acc', '配饰']] as const).map(([k, l]) => (
                <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
              ))}
            </div>
            {tab === 'look' && (
              <div className="opts">
                <div className="opt-label">体型</div>
                <Chips value={avatar.body} options={[['m', '男众'], ['f', '女众']]} onPick={(body) => upd({ body, hair: body === 'f' ? 'bun' : 'short' })} />
                <div className="opt-label">肤色</div>
                <Chips value={avatar.skin} options={SKINS.map((c, i) => [i, ['浅', '自然', '小麦', '深'][i], c] as [number, string, string])} onPick={(skin) => upd({ skin })} />
                <div className="opt-label">发型</div>
                <Chips value={avatar.hair} options={HAIRS.map((h) => [h.id, h.label] as [typeof h.id, string])} onPick={(hair) => upd({ hair })} />
                <div className="opt-label">发色</div>
                <Chips value={avatar.hairColor} options={HAIR_COLORS.map((c, i) => [i, ['黑', '深棕', '灰白', '银白'][i], c] as [number, string, string])} onPick={(hairColor) => upd({ hairColor })} />
              </div>
            )}
            {tab === 'dress' && (
              <div className="opts">
                <div className="opt-label">服装</div>
                <Chips value={avatar.outfit} options={[['haiqing', '海青（礼佛诵经时穿）'], ['jushi', '居士服']]} onPick={(outfit) => upd({ outfit })} />
                <div className="opt-label">颜色</div>
                <Chips value={avatar.color} options={outfitColors} onPick={(color) => upd({ color })} />
                {avatar.outfit === 'haiqing' && (
                  <>
                    <div className="opt-label">缦衣</div>
                    <Chips value={avatar.manyi} options={[[false, '不搭'], [true, '搭缦衣']]} onPick={(manyi) => upd({ manyi })} />
                    <p className="muted small">缦衣是受过五戒的居士在海青外搭的，未受戒请不要选。</p>
                  </>
                )}
              </div>
            )}
            {tab === 'acc' && (
              <div className="opts">
                <div className="opt-label">念珠</div>
                <Chips value={avatar.mala} options={[['none', '不戴'], ['wrist', '手串'], ['neck', '挂珠']]} onPick={(mala) => upd({ mala })} />
                <div className="opt-label">挎包</div>
                <Chips value={avatar.bag} options={[[false, '不背'], [true, '布挎包']]} onPick={(bag) => upd({ bag })} />
                <div className="opt-label">眼镜</div>
                <Chips value={avatar.glasses} options={[[false, '不戴'], [true, '戴眼镜']]} onPick={(glasses) => upd({ glasses })} />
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

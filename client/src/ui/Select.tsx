import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../store';
import { Avatar, AVATARS } from '../world/Avatar';
import { unlockAudio, playBells } from '../audio';
import { connect, serverUrl } from '../net';
import { ETIQUETTE } from '../texts';

function Turntable() {
  const g = useRef<THREE.Group>(null);
  const avatar = useStore((s) => s.avatar);
  useFrame((_, dt) => { g.current!.rotation.y += dt * 0.5; });
  return <group ref={g} position-y={-1}><Avatar avatar={avatar} anim="heshi" /></group>;
}

export function Select() {
  const { name, avatar, set } = useStore();
  const enter = () => {
    unlockAudio();
    playBells(1);
    set({ entered: true, name: name.trim() || '居士' });
    connect(name.trim() || '居士', avatar);
  };
  return (
    <div className="select">
      <div className="select-card">
        <h1>云上禅寺</h1>
        <p className="sub">线上禅修 · 禅宗版　首版预览</p>
        <div className="select-grid">
          <div className="preview">
            <Canvas camera={{ position: [0, 0.3, 3], fov: 35 }}>
              <hemisphereLight args={['#fff3e0', '#3a3228', 1.2]} />
              <directionalLight position={[2, 3, 3]} intensity={1.2} />
              <Turntable />
            </Canvas>
          </div>
          <div>
            <label className="field">称呼
              <input value={name} maxLength={12} placeholder="居士" onChange={(e) => set({ name: e.target.value })} />
            </label>
            <div className="avatars">
              {AVATARS.map((a) => (
                <button key={a.id} className={avatar === a.id ? 'on' : ''} onClick={() => set({ avatar: a.id })}>
                  <span className="swatch" style={{ background: a.robe }} />{a.label}
                </button>
              ))}
            </div>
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

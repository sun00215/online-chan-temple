// 开发用：形象与动作预览页（npm run dev 后打开 /viewer.html）。
// 参数：?anim=libai&p=0.4（进度 0..1）&cam=side|front|top
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { Avatar, type Anim, type AvatarConfig, DEFAULT_AVATAR } from './world/Avatar';

const q = new URLSearchParams(location.search);
const anims = (q.get('anim') ?? 'idle,walk,heshi,wenxun,sit,step,libai').split(',') as Anim[];
const p = Number(q.get('p') ?? 0.5);
const cam = q.get('cam') ?? 'front';
const looks: AvatarConfig[] = [
  { ...DEFAULT_AVATAR },
  { ...DEFAULT_AVATAR, body: 'f', hair: 'bun', color: 1, manyi: true, skin: 0, mala: 'neck' },
  { ...DEFAULT_AVATAR, kind: 'monk', color: 0, kasaya: true, skin: 2 },
  { ...DEFAULT_AVATAR, kind: 'monk', color: 1, kasaya: false, mala: 'neck' },
  { ...DEFAULT_AVATAR, hair: 'pony', body: 'f', color: 2, skin: 1, hairColor: 1 },
];
const which = q.get('look') ? q.get('look')!.split(',').map(Number) : [0, 1, 2, 3, 4];
const camPos: [number, number, number] = cam === 'side' ? [6, 1.2, 0] : cam === 'sideR' ? [-6, 1.2, 0] : cam === 'top' ? [0, 6, 2] : cam === 'back' ? [0, 1.2, -6] : cam === 'q' ? [4, 2.4, 4.5] : [0, 1.0, 6];
const ph = { current: p * Math.PI * 2 };
const pr = { current: p };

function App() {
  const cols = anims.length > 1 ? anims.length : which.length;
  return (
    <Canvas camera={{ position: camPos, fov: 30 }} onCreated={({ camera }) => camera.lookAt(0, 0.6, 0)}>
      <hemisphereLight args={['#fff6e6', '#8a7a62', 1.5]} />
      <directionalLight position={[2, 4, 3]} intensity={1.6} />
      <Suspense fallback={null}>
        {(anims.length > 1 ? anims : which).map((x, i) => {
          const a = anims.length > 1 ? (x as Anim) : anims[0];
          const look = looks[anims.length > 1 ? which[0] : (x as number)];
          const off = (i - (cols - 1) / 2) * 1.0;
          const pos: [number, number, number] = cam === 'side' || cam === 'sideR' ? [0, 0, -off] : [off, 0, 0];
          return <group key={i} position={pos}><Avatar config={look} anim={a} walkPhaseRef={ph} progressRef={pr} /></group>;
        })}
      </Suspense>
      <mesh rotation-x={-Math.PI / 2}><planeGeometry args={[20, 20]} /><meshStandardMaterial color="#cbbd9f" /></mesh>
    </Canvas>
  );
}
createRoot(document.getElementById('root')!).render(<App />);

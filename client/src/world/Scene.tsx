import { useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Temple } from './Temple';
import { Player } from './Player';
import { Others } from './Others';
import { isTouch, isPhone, useStore } from '../store';

/** 按用户本地时间算天色：早课前天未亮，傍晚暮色 */
const hourOverride = Number(new URLSearchParams(location.search).get('hour') ?? NaN);
export function dayLight(date = new Date()) {
  // 网址加 ?hour=9 可以指定时辰，方便预览
  const h = isFinite(hourOverride) ? hourOverride : date.getHours() + date.getMinutes() / 60;
  // 日出约 6 点，日落约 18 点
  const sun = Math.sin(((h - 6) / 12) * Math.PI); // -1..1，正为白天
  const day = THREE.MathUtils.clamp(sun * 1.6 + 0.15, 0, 1);
  const warm = THREE.MathUtils.clamp(1 - Math.abs(sun) * 3, 0, 1); // 晨昏的暖色
  const sky = new THREE.Color('#0d1424').lerp(new THREE.Color('#a9bccb'), day).lerp(new THREE.Color('#d59a6a'), warm * 0.45);
  return { h, day, warm, sky, sunAngle: ((h - 6) / 12) * Math.PI };
}

function Lights() {
  const { scene } = useThree();
  const L = useMemo(() => dayLight(), []);
  const sunDir = useMemo(() => new THREE.Vector3(Math.cos(L.sunAngle) * 60, Math.max(8, Math.sin(L.sunAngle) * 80), 30), [L]);
  useMemo(() => {
    scene.background = L.sky.clone();
    scene.fog = new THREE.Fog(L.sky.clone(), 60, 220);
  }, [scene, L]);
  // 每分钟刷新一次天色
  useFrame(({ clock }) => {
    if (Math.floor(clock.elapsedTime) % 60 !== 0) return;
    const l = dayLight();
    (scene.background as THREE.Color).copy(l.sky);
    scene.fog!.color.copy(l.sky);
  });
  const shadows = !isTouch;
  return (
    <>
      <hemisphereLight args={[new THREE.Color('#8a9ab8').lerp(L.sky, L.day), '#3a3228', 0.55 + L.day * 0.35]} />
      <directionalLight position={sunDir} intensity={0.25 + L.day * 1.6} color={new THREE.Color('#fff1dc').lerp(new THREE.Color('#ffb070'), L.warm)}
        castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-camera-left={-60} shadow-camera-right={60} shadow-camera-top={60} shadow-camera-bottom={-60} shadow-camera-far={250} shadow-bias={-0.0005} />
      <ambientLight intensity={0.15 + (1 - L.day) * 0.35} color="#8fa0c0" />
      {L.day < 0.5 && <pointLight position={[0, 9, 10]} intensity={60} distance={60} decay={1.2} color="#ffc890" />}
    </>
  );
}

export function Scene() {
  const minimal = useStore((s) => s.minimal);
  return (
    <Canvas
      shadows={!isTouch}
      dpr={[1, isPhone ? 1.5 : 2]}
      frameloop={minimal ? 'demand' : 'always'}
      camera={{ fov: window.innerWidth < window.innerHeight ? 68 : 55, near: 0.1, far: 500, position: [0, 6, 60] }}
      gl={{ antialias: !isPhone, powerPreference: isPhone ? 'low-power' : 'high-performance' }}
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
    >
      <Lights />
      <Temple lowDetail={isPhone} />
      <Player />
      <Others />
    </Canvas>
  );
}

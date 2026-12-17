import { useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Temple } from './Temple';
import { Player } from './Player';
import { Others } from './Others';
import { Crowd } from './Crowd';
import { InteractMarker } from './InteractMarker';
import { Cats } from './Cats';
import { isTouch, isPhone, useStore } from '../store';

/** 按用户本地时间算天色：早课前天未亮，傍晚暮色 */
const hourOverride = Number(new URLSearchParams(location.search).get('hour') ?? NaN);
const SKY_HOUR = { day: 10.5, dusk: 17.4, night: 22 } as const;
/** sky=true 时按“天色”设置（白天 / 黄昏 / 夜晚）取时辰，只影响画面，不影响常驻同修和功课 */
export function dayLight(date = new Date(), sky = false) {
  // 网址加 ?hour=9 可以指定时辰，方便预览
  const mode = sky ? useStore.getState().skyMode : 'auto';
  const h = isFinite(hourOverride) ? hourOverride : mode !== 'auto' ? SKY_HOUR[mode] : date.getHours() + date.getMinutes() / 60;
  const sun = Math.sin(((h - 6) / 12) * Math.PI); // -1..1，正为白天
  const day = THREE.MathUtils.clamp(sun * 1.6 + 0.15, 0, 1);
  const warm = THREE.MathUtils.clamp(1 - Math.abs(sun) * 3, 0, 1); // 晨昏的暖色
  const top = new THREE.Color('#16223f').lerp(new THREE.Color('#5f9fd6'), day).lerp(new THREE.Color('#e3a27a'), warm * 0.35);
  const bottom = new THREE.Color('#3b3f5c').lerp(new THREE.Color('#e9eee6'), day).lerp(new THREE.Color('#f3b98a'), warm * 0.5);
  return { h, day, warm, top, bottom, sunAngle: ((h - 6) / 12) * Math.PI };
}

function Lights() {
  const { scene } = useThree();
  const skyMode = useStore((s) => s.skyMode);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const L = useMemo(() => dayLight(undefined, true), [skyMode]);
  const sunDir = useMemo(() => new THREE.Vector3(Math.cos(L.sunAngle) * 60, Math.max(14, Math.sin(L.sunAngle) * 80), 40), [L]);
  useMemo(() => {
    scene.background = L.bottom.clone();
    scene.fog = new THREE.Fog(L.bottom.clone(), 110, 380);
    scene.userData.sky = { top: L.top.clone(), bottom: L.bottom.clone(), day: L.day };
  }, [scene, L]);
  useFrame(({ clock }) => {
    if (Math.floor(clock.elapsedTime) % 60 !== 0) return;
    const l = dayLight(undefined, true);
    scene.userData.sky.top.copy(l.top); scene.userData.sky.bottom.copy(l.bottom); scene.userData.sky.day = l.day;
    scene.fog!.color.copy(l.bottom);
  });
  const shadows = !isTouch;
  return (
    <>
      <hemisphereLight args={[new THREE.Color('#b9c8e0').lerp(L.top, 0.3), '#8a7a62', 0.6 + L.day * 0.3]} />
      <directionalLight position={sunDir} intensity={0.4 + L.day * 1.8} color={new THREE.Color('#fff4e2').lerp(new THREE.Color('#ffb784'), L.warm)}
        castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-camera-left={-60} shadow-camera-right={60} shadow-camera-top={60} shadow-camera-bottom={-60} shadow-camera-far={250} shadow-bias={-0.0005} />
      <ambientLight intensity={0.25 + (1 - L.day) * 0.4} color="#a8b4d0" />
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
      camera={{ fov: window.innerWidth < window.innerHeight ? 68 : 55, near: 0.1, far: 900, position: [0, 6, 60] }}
      gl={{ antialias: !isPhone, powerPreference: isPhone ? 'low-power' : 'high-performance' }}
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
    >
      <Lights />
      <Temple lowDetail={isPhone} />
      <Player />
      <Others />
      <Crowd />
      <InteractMarker />
      <Cats />
    </Canvas>
  );
}

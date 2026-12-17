// 大雄宝殿佛前供桌：按汉传寺院常见的陈设做——
// 朱漆翘头供案 + 黄缎桌围；案上前排“五供”（居中三足香鼎，两侧烛台，最外一对花觚插莲花），
// 后层台上供果（高足盘叠果塔）、三杯净水、居中一盏长明灯。
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { toon, M } from './materials';

const LACQUER = '#a8342a';
const LACQUER_DARK = '#7a2420';
const BRONZE = '#9a7448';
const BRONZE_DARK = '#6e5234';

const lathe = (pts: [number, number][], seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** 桌围：黄缎底、红色垂帘（荷叶边）、中间莲花、四周回纹 */
function useApronTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#e8b83e'; g.fillRect(0, 0, 512, 256);
    // 上面的红色桌帷，下缘做成一串半圆
    g.fillStyle = '#b8352c'; g.fillRect(0, 0, 512, 46);
    for (let x = 0; x < 512; x += 32) { g.beginPath(); g.arc(x + 16, 46, 16, 0, Math.PI); g.fill(); }
    g.strokeStyle = '#f3d27a'; g.lineWidth = 3;
    for (let x = 0; x < 512; x += 32) { g.beginPath(); g.arc(x + 16, 46, 12, 0, Math.PI); g.stroke(); }
    g.fillStyle = '#f3d27a'; g.fillRect(0, 10, 512, 4);
    // 回纹边
    g.strokeStyle = '#b8352c'; g.lineWidth = 5; g.strokeRect(14, 74, 484, 168);
    g.lineWidth = 2; g.strokeRect(24, 84, 464, 148);
    // 中间莲花
    const cx = 256, cy = 172;
    g.fillStyle = '#c8473a';
    for (let i = -3; i <= 3; i++) {
      g.save(); g.translate(cx, cy + 30); g.rotate(i * 0.36);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-20, -40, 0, -78 + Math.abs(i) * 8); g.quadraticCurveTo(20, -40, 0, 0); g.fill();
      g.restore();
    }
    g.fillStyle = '#4f8a5a';
    g.beginPath(); g.ellipse(cx, cy + 40, 86, 14, 0, 0, Math.PI * 2); g.fill();
    // 两侧祥云
    g.strokeStyle = '#c8473a'; g.lineWidth = 4;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(cx + s * (120 + k * 26), cy + 8 - (k % 2) * 10, 14, 0, Math.PI * 1.6); g.stroke(); }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
}

/** 火苗：拉长的水滴形 */
const FLAME_GEO = new THREE.SphereGeometry(0.022, 8, 6).scale(1, 2.4, 1).translate(0, 0.02, 0);

function Flame({ y, size = 1, seed = 0 }: { y: number; size?: number; seed?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (ref.current) { const t = clock.elapsedTime; ref.current.scale.set(1, 1 + Math.sin(t * 13 + seed) * 0.14, 1); ref.current.rotation.z = Math.sin(t * 5 + seed) * 0.08; } });
  return (
    <mesh ref={ref} position-y={y} scale={size}>
      <primitive object={FLAME_GEO} attach="geometry" />
      <meshBasicMaterial color="#ffd26a" toneMapped={false} />
    </mesh>
  );
}

/** 三足香鼎：圆腹、双立耳、三兽足，炉里插三炷香 */
function Ding() {
  const belly = useMemo(() => lathe([[0, 0], [0.2, 0.01], [0.27, 0.07], [0.28, 0.15], [0.25, 0.22], [0.27, 0.24], [0.26, 0.26], [0.22, 0.25]]), []);
  const bronze = toon(BRONZE, { side: THREE.DoubleSide, key: 'altar-bronze-ds' });
  return (
    <group>
      {[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + Math.PI / 2; return (
        <group key={i} position={[Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17]}>
          <mesh position-y={0.06} material={toon(BRONZE_DARK)}><cylinderGeometry args={[0.03, 0.045, 0.12, 8]} /></mesh>
          <mesh position-y={0.01} material={toon(BRONZE_DARK)}><sphereGeometry args={[0.045, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        </group>
      ); })}
      <mesh geometry={belly} position-y={0.1} material={bronze} castShadow />
      {/* 腹部一圈纹带 */}
      <mesh rotation-x={Math.PI / 2} position-y={0.25} material={toon(BRONZE_DARK)}><torusGeometry args={[0.278, 0.012, 6, 28]} /></mesh>
      {/* 立耳：两侧竖起的方环 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.2, 0.42, 0]} rotation-y={Math.PI / 2} material={bronze}><torusGeometry args={[0.07, 0.016, 6, 4, Math.PI]} /></mesh>
      ))}
      {[-1, 1].map((s) => <mesh key={'p' + s} position={[s * 0.2, 0.38, 0]} material={bronze}><boxGeometry args={[0.03, 0.06, 0.15]} /></mesh>)}
      <mesh position-y={0.33} rotation-x={-Math.PI / 2} material={toon('#cfc6b4')}><circleGeometry args={[0.22, 20]} /></mesh>
      {[-0.06, 0, 0.06].map((dx, i) => (
        <group key={i} position={[dx, 0.33, 0]}>
          <mesh position-y={0.17} material={toon('#c9603a')}><cylinderGeometry args={[0.006, 0.006, 0.34, 4]} /></mesh>
          <mesh position-y={0.345}><sphereGeometry args={[0.011, 6, 4]} /><meshBasicMaterial color="#ff7a3a" toneMapped={false} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** 烛台：莲瓣底座、竹节杆、承盘，上插红烛 */
function Candlestick({ seed }: { seed: number }) {
  const base = useMemo(() => lathe([[0, 0], [0.13, 0], [0.14, 0.02], [0.1, 0.06], [0.06, 0.1], [0.04, 0.12], [0, 0.12]]), []);
  const pan = useMemo(() => lathe([[0, 0], [0.04, 0], [0.11, 0.03], [0.12, 0.05], [0.1, 0.045], [0, 0.04]]), []);
  const b = toon(BRONZE);
  return (
    <group>
      <mesh geometry={base} material={b} castShadow />
      <mesh position-y={0.32} material={b}><cylinderGeometry args={[0.022, 0.03, 0.42, 8]} /></mesh>
      {[0.2, 0.34, 0.48].map((y) => <mesh key={y} position-y={y} material={toon(BRONZE_DARK)}><sphereGeometry args={[0.038, 10, 6]} /></mesh>)}
      <mesh geometry={pan} position-y={0.52} material={b} />
      {/* 红烛，烛身描金一道 */}
      <mesh position-y={0.73} material={toon('#c9302a')} castShadow><cylinderGeometry args={[0.04, 0.042, 0.38, 12]} /></mesh>
      <mesh position-y={0.8} material={M.gold()}><cylinderGeometry args={[0.043, 0.043, 0.05, 12]} /></mesh>
      <mesh position-y={0.93} material={toon('#2a2018')}><cylinderGeometry args={[0.004, 0.004, 0.03, 4]} /></mesh>
      <Flame y={0.97} size={1.3} seed={seed} />
    </group>
  );
}

/** 花觚：喇叭口、鼓腹、圈足的铜瓶，插莲花、莲蓬与荷叶 */
function Gu({ mirror }: { mirror: number }) {
  const body = useMemo(() => lathe([[0, 0], [0.085, 0], [0.09, 0.04], [0.06, 0.1], [0.075, 0.17], [0.075, 0.22], [0.045, 0.28], [0.05, 0.36], [0.11, 0.5], [0.1, 0.5]]), []);
  const petal = useMemo(() => { const g = new THREE.SphereGeometry(0.055, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(0.55, 1.6, 0.3); g.translate(0, 0, 0.02); return g; }, []);
  const pink = toon('#f2a6b6'), pinkDeep = toon('#e0798f'), leaf = toon('#5d9a5a', { side: THREE.DoubleSide, key: 'lotus-leaf' }), stem = toon('#5d8a4a');
  const flower = (x: number, y: number, z: number, open: number, key: string) => (
    <group key={key} position={[x, y, z]}>
      {Array.from({ length: 8 }).map((_, i) => (
        <mesh key={i} geometry={petal} rotation={[0, (i / 8) * Math.PI * 2, open]} material={i % 2 ? pink : pinkDeep} />
      ))}
      <mesh position-y={0.03} material={toon('#e8c85a')}><cylinderGeometry args={[0.025, 0.02, 0.03, 10]} /></mesh>
    </group>
  );
  return (
    <group>
      <mesh geometry={body} material={toon(BRONZE, { side: THREE.DoubleSide, key: 'altar-bronze-ds' })} castShadow />
      <mesh rotation-x={Math.PI / 2} position-y={0.2} material={toon(BRONZE_DARK)}><torusGeometry args={[0.076, 0.01, 6, 20]} /></mesh>
      {/* 花枝 */}
      {([[0, 0.92, 0, 0.45], [mirror * 0.13, 0.78, 0.04, 0.75], [-mirror * 0.1, 0.72, -0.05, 0.1]] as const).map(([x, y, z, open], i) => (
        <group key={i}>
          <mesh position={[x / 2, (y + 0.45) / 2, z / 2]} rotation-z={-Math.atan2(x, y - 0.45)} material={stem}><cylinderGeometry args={[0.006, 0.008, Math.hypot(x, y - 0.45), 4]} /></mesh>
          {flower(x, y, z, open, 'f' + i)}
        </group>
      ))}
      {/* 莲蓬 */}
      <mesh position={[-mirror * 0.16, 0.66, 0.05]} material={toon('#9fb35a')}><cylinderGeometry args={[0.04, 0.02, 0.035, 10]} /></mesh>
      <mesh position={[-mirror * 0.08, 0.56, 0.025]} rotation-z={mirror * 0.6} material={stem}><cylinderGeometry args={[0.005, 0.006, 0.22, 4]} /></mesh>
      {/* 荷叶两片，微微下垂 */}
      {[[mirror * 0.2, 0.62, -0.05, mirror * 0.5], [-mirror * 0.05, 0.6, 0.12, -0.4]].map(([x, y, z, tilt], i) => (
        <mesh key={'l' + i} position={[x, y, z]} rotation={[tilt * 0.6, 0, tilt]} material={leaf}>
          <sphereGeometry args={[0.13, 14, 4, 0, Math.PI * 2, 0, 0.6]} />
        </mesh>
      ))}
    </group>
  );
}

/** 高足果盘：盘里叠果塔 */
function FruitPlate({ fruit, x, z }: { fruit: 'apple' | 'orange' | 'peach' | 'pomelo'; x: number; z: number }) {
  const foot = useMemo(() => lathe([[0, 0], [0.1, 0], [0.1, 0.015], [0.04, 0.05], [0.035, 0.13], [0.14, 0.16], [0.15, 0.175], [0, 0.17]]), []);
  const color = { apple: '#c8322c', orange: '#f08a2a', peach: '#f3a0a0', pomelo: '#d9cf62' }[fruit];
  const r = fruit === 'pomelo' ? 0.08 : 0.052;
  const mat = toon(color);
  const balls: [number, number, number][] = [];
  if (fruit === 'pomelo') {
    balls.push([0, 0.17 + r * 0.9, 0]);
  } else {
    // 三层果塔：底 6、中 3、顶 1
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; balls.push([Math.cos(a) * 0.095, 0.17 + r, Math.sin(a) * 0.095]); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; balls.push([Math.cos(a) * 0.05, 0.17 + r * 2.5, Math.sin(a) * 0.05]); }
    balls.push([0, 0.17 + r * 3.9, 0]);
  }
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={foot} material={toon('#e9e3d2')} castShadow />
      <mesh rotation-x={Math.PI / 2} position-y={0.17} material={toon('#3a6ea8')}><torusGeometry args={[0.14, 0.008, 4, 20]} /></mesh>
      {balls.map((p, i) => (
        <group key={i} position={p}>
          <mesh material={mat} scale={fruit === 'peach' ? [1, 1.1, 1] : fruit === 'apple' ? [1, 0.9, 1] : 1}><sphereGeometry args={[r, 12, 8]} /></mesh>
          {fruit === 'peach' && <mesh position={[0, r * 0.7, 0]} rotation-z={0.3} material={toon('#5d9a5a')}><sphereGeometry args={[0.025, 6, 4]} /></mesh>}
          {fruit === 'apple' && <mesh position-y={r * 0.9} material={toon('#5a3a28')}><cylinderGeometry args={[0.004, 0.004, 0.03, 4]} /></mesh>}
        </group>
      ))}
      {fruit === 'pomelo' && <mesh position={[0.03, 0.17 + r * 1.8, 0]} rotation-z={-0.8} material={toon('#5d9a5a', { side: THREE.DoubleSide, key: 'lotus-leaf' })}><sphereGeometry args={[0.04, 8, 4, 0, Math.PI * 2, 0, 0.8]} /></mesh>}
    </group>
  );
}

/** 净水杯：白瓷高足杯，盛清水 */
function WaterCup({ x, z }: { x: number; z: number }) {
  const cup = useMemo(() => lathe([[0, 0], [0.035, 0], [0.012, 0.03], [0.012, 0.05], [0.045, 0.07], [0.05, 0.12], [0.046, 0.12], [0.04, 0.075], [0, 0.07]]), []);
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={cup} material={toon('#f3f0e6', { side: THREE.DoubleSide, key: 'cup-ds' })} />
      <mesh position-y={0.11} rotation-x={-Math.PI / 2} material={toon('#9fd3e6', { emissive: '#18323a' })}><circleGeometry args={[0.046, 14]} /></mesh>
    </group>
  );
}

/** 长明灯：铜莲花灯座，油盏里一朵常燃的小火 */
function EverLamp() {
  const stand = useMemo(() => lathe([[0, 0], [0.09, 0], [0.05, 0.04], [0.025, 0.06], [0.025, 0.2], [0, 0.2]]), []);
  const petal = useMemo(() => { const g = new THREE.SphereGeometry(0.05, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(0.6, 1.3, 0.3); g.translate(0, 0, 0.045); return g; }, []);
  return (
    <group>
      <mesh geometry={stand} material={toon(BRONZE)} />
      {Array.from({ length: 10 }).map((_, i) => (
        <mesh key={i} geometry={petal} position-y={0.2} rotation={[0, (i / 10) * Math.PI * 2, 0.75]} material={M.gold()} />
      ))}
      <mesh position-y={0.22} material={toon('#e9c46a', { emissive: '#3a2400' })}><cylinderGeometry args={[0.04, 0.03, 0.03, 12]} /></mesh>
      <Flame y={0.27} size={1.1} seed={3.3} />
      <pointLight position-y={0.35} intensity={1.6} distance={2.2} decay={2} color="#ffc070" />
    </group>
  );
}

/** 供案本体：翘头案面、牙板、四腿，前面垂黄缎桌围，后面加一层供台 */
function Table({ w, d, h }: { w: number; d: number; h: number }) {
  const apron = useApronTexture();
  const lac = toon(LACQUER), dark = toon(LACQUER_DARK);
  const topT = 0.07;
  return (
    <group>
      {/* 案面与两头上翘的翘头 */}
      <mesh position-y={h - topT / 2} material={lac} castShadow receiveShadow><boxGeometry args={[w, topT, d]} /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2 - 0.09), h + 0.05, 0]} rotation-z={s * -0.35} material={lac}><boxGeometry args={[0.24, 0.05, d]} /></mesh>
      ))}
      {/* 牙板：案面下一圈，描金线 */}
      <mesh position-y={h - topT - 0.07} material={dark}><boxGeometry args={[w - 0.3, 0.14, d - 0.12]} /></mesh>
      <mesh position={[0, h - topT - 0.1, d / 2 - 0.055]} material={M.gold()}><boxGeometry args={[w - 0.4, 0.015, 0.01]} /></mesh>
      {/* 四腿与托泥 */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (w / 2 - 0.22), (h - topT) / 2, sz * (d / 2 - 0.1)]} material={lac}><boxGeometry args={[0.1, h - topT, 0.1]} /></mesh>
      ))}
      {[-1, 1].map((sx) => <mesh key={'t' + sx} position={[sx * (w / 2 - 0.22), 0.05, 0]} material={dark}><boxGeometry args={[0.14, 0.1, d - 0.1]} /></mesh>)}
      {/* 黄缎桌围：从案沿垂到地面，正面与两侧 */}
      <mesh position={[0, (h - topT) / 2, d / 2 + 0.012]} material={toon('#ffffff', { map: apron, key: 'apron' })}><planeGeometry args={[w - 0.1, h - topT]} /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={'sd' + s} position={[s * (w / 2 - 0.04), (h - topT) / 2, 0.05]} rotation-y={s * Math.PI / 2} material={toon('#e8b83e')}><planeGeometry args={[d - 0.1, h - topT]} /></mesh>
      ))}
      {/* 后层供台：比案面高一级，放供果、净水和长明灯 */}
      <mesh position={[0, h + 0.11, -d / 2 + 0.2]} material={lac} castShadow><boxGeometry args={[w - 0.6, 0.22, 0.36]} /></mesh>
      <mesh position={[0, h + 0.11, -d / 2 + 0.38 + 0.002]} material={M.gold()}><planeGeometry args={[w - 0.8, 0.06]} /></mesh>
    </group>
  );
}

/** 整张供桌。x/z 为桌心，y 为殿内地面高。桌宽 4.6、深 1.0、高 1.0（碰撞见 plan.ts） */
export function Altar({ x, y, z }: { x: number; y: number; z: number }) {
  const W = 4.6, D = 1.0, H = 1.0;
  const front = 0.15, rearZ = -D / 2 + 0.2, rearY = H + 0.22;
  return (
    <group position={[x, y, z]}>
      <Table w={W} d={D} h={H} />
      {/* 前排五供：香鼎居中，烛台两侧，花觚最外 */}
      <group position={[0, H, front]}><Ding /></group>
      {[-1, 1].map((s) => <group key={'c' + s} position={[s * 0.85, H, front]}><Candlestick seed={s * 2} /></group>)}
      {[-1, 1].map((s) => <group key={'g' + s} position={[s * 1.75, H, front - 0.05]}><Gu mirror={s} /></group>)}
      {/* 后层：长明灯居中，三杯净水，两侧四盘供果 */}
      <group position={[0, rearY, rearZ]}>
        <group position-z={-0.07}><EverLamp /></group>
        {[-0.3, 0, 0.3].map((dx) => <WaterCup key={dx} x={dx} z={dx === 0 ? 0.11 : 0.06} />)}
        <FruitPlate fruit="apple" x={-0.85} z={0} />
        <FruitPlate fruit="orange" x={0.85} z={0} />
        <FruitPlate fruit="peach" x={-1.45} z={0} />
        <FruitPlate fruit="pomelo" x={1.45} z={0} />
      </group>
    </group>
  );
}

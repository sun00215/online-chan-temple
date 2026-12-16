import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDINGS, wallPieces, doorBox, HALL, CHANTANG, COURTYARD, DECOR, type BuildingSpec, type Door, type TreeKind } from './plan';
import { Autumn, Mural } from './Autumn';
import { LAYOUT } from '../../../shared/layout';
import { hipRoof, tileTexture, latticeTexture, stoneTexture, seatedFigureGeometry } from './geom';
import { toon, PAL, M, GRAD } from './materials';
import { Buddha, SumeruPedestal, StandingMonk } from './Buddha';
import { requestCushion, markPick } from './Player';
import { useStore } from '../store';

export function Temple({ lowDetail }: { lowDetail: boolean }) {
  return (
    <group>
      <Sky />
      <Ground />
      <PerimeterWall />
      {BUILDINGS.map((b) => <Building key={b.id} b={b} />)}
      <HallInterior lowDetail={lowDetail} />
      <ChantangInterior />
      <TianwangInterior />
      <Courtyard lowDetail={lowDetail} />
      <BellDrumTower x={COURTYARD.bell.x} z={COURTYARD.bell.z} kind="bell" />
      <BellDrumTower x={COURTYARD.drum.x} z={COURTYARD.drum.z} kind="drum" />
      <Hills lowDetail={lowDetail} />
      {!lowDetail && <Clouds />}
    </group>
  );
}

/** 天空：地平线暖白渐变到天顶青色，颜色由 Scene 按时辰写进 scene.userData.sky */
function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#8fc3cf') }, bottom: { value: new THREE.Color('#f3e7cf') } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vp; void main(){ float h = clamp(vp.y*1.6+0.08,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, h),1.0); }',
  }), []);
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ scene, camera }) => {
    const bg = scene.userData.sky as { top: THREE.Color; bottom: THREE.Color } | undefined;
    if (bg) { mat.uniforms.top.value.copy(bg.top); mat.uniforms.bottom.value.copy(bg.bottom); }
    ref.current?.position.copy(camera.position);
  });
  return <mesh ref={ref} material={mat} renderOrder={-1}><sphereGeometry args={[420, 24, 12]} /></mesh>;
}

function Ground() {
  const stone = useMemo(() => { const t = stoneTexture(); t.repeat.set(26, 32); return t; }, []);
  const w = LAYOUT.wall;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow material={toon(PAL.grass)}>
        <circleGeometry args={[320, 48]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(w.x0 + w.x1) / 2, 0, (w.z0 + w.z1) / 2]} receiveShadow material={toon('#d9cfbb', { map: stone })}>
        <planeGeometry args={[w.x1 - w.x0, w.z1 - w.z0]} />
      </mesh>
      {/* 中轴甬道、通往禅堂的小径、山门外的山道 */}
      {[[0, 0.01, 6, 4.2, 80], [11, 0.012, -6, 22, 2.6], [0, 0.01, 56, 5, 16]].map(([x, y, z, a, b], i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[x, y, z]} receiveShadow material={toon(i === 2 ? '#cbbb98' : '#e3d8c0')}>
          <planeGeometry args={[a, b]} />
        </mesh>
      ))}
    </group>
  );
}

function PerimeterWall() {
  const w = LAYOUT.wall, sm = LAYOUT.shanmen, H = 3.2;
  const segs: [number, number, number, number][] = [
    [w.x0, w.z1, sm.cx - sm.w / 2, w.z1], [sm.cx + sm.w / 2, w.z1, w.x1, w.z1],
    [w.x0, w.z0, w.x1, w.z0], [w.x0, w.z0, w.x0, w.z1], [w.x1, w.z0, w.x1, w.z1],
  ];
  return (
    <group>
      {segs.map(([x0, z0, x1, z1], i) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const rot = Math.atan2(x1 - x0, z1 - z0);
        return (
          <group key={i} position={[(x0 + x1) / 2, 0, (z0 + z1) / 2]} rotation-y={rot}>
            <mesh position-y={0.2} material={M.stoneDark()}><boxGeometry args={[0.8, 0.4, len]} /></mesh>
            <mesh position-y={H / 2} castShadow receiveShadow material={toon(PAL.wallYellow)}><boxGeometry args={[0.6, H, len]} /></mesh>
            <mesh position-y={H + 0.05} material={toon('#c99a45')}><boxGeometry args={[0.7, 0.1, len]} /></mesh>
            <mesh position-y={H + 0.25} rotation-z={Math.PI / 4} material={toon(PAL.roofGrey)}><boxGeometry args={[0.6, 0.6, len + 0.4]} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

function Plaque({ text, position, rotationY = 0, scale = 1 }: { text: string; position: [number, number, number]; rotationY?: number; scale?: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 128 * Math.max(2, text.length); c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#26406a'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#e9b949'; g.lineWidth = 10; g.strokeRect(7, 7, c.width - 14, c.height - 14);
    g.fillStyle = '#f2cf6c';
    g.font = 'bold 78px "Noto Serif SC","Songti SC","STSong","SimSun",serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2 + 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, [text]);
  const w = 0.9 * Math.max(2, text.length) * scale;
  return (
    <mesh position={position} rotation-y={rotationY}>
      <planeGeometry args={[w, 0.9 * scale]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

function Building({ b }: { b: BuildingSpec }) {
  const roofMat = useMemo(() => toon('#ffffff', { map: tileTexture(b.roofColor), side: THREE.DoubleSide, key: 'roof-' + b.id }), [b.roofColor, b.id]);
  const wallMat = toon(b.wallColor);
  const lattice = useMemo(() => latticeTexture(b.id === 'chantang' ? '#9a6c44' : '#b23d31'), [b.id]);
  const closedTex = useMemo(() => latticeTexture(b.id === 'chantang' ? '#9a6c44' : '#a8392e'), [b.id]);
  const pieces = useMemo(() => wallPieces(b), [b]);
  const top = b.platformH + b.wallH;
  const doorSides = new Set(b.doors.map((d) => d.side));
  const main = b.doors[0]?.side ?? 's';

  const columns = useMemo(() => {
    const cols: [number, number][] = [];
    for (const side of doorSides) {
      const horizontal = side === 'n' || side === 's';
      const len = horizontal ? b.w : b.d;
      let n = Math.max(3, Math.round(len / 3.2));
      if (n % 2 === 0) n += 1; // 开间取单数，正中是门不是柱
      const gaps = b.doors.filter((d) => d.side === side).map((d) => [d.offset - d.width / 2 - 0.3, d.offset + d.width / 2 + 0.3]);
      for (let i = 0; i <= n; i++) {
        const t = -len / 2 + (i * len) / n;
        if (gaps.some(([a, c]) => t > a && t < c)) continue;
        if (horizontal) cols.push([b.cx + t, b.cz + (side === 's' ? b.d / 2 + 0.7 : -b.d / 2 - 0.7)]);
        else cols.push([b.cx + (side === 'e' ? b.w / 2 + 0.7 : -b.w / 2 - 0.7), b.cz + t]);
      }
    }
    return cols;
  }, [b]);

  const plaquePos = ((): { p: [number, number, number]; r: number } => {
    const y = b.platformH + Math.min(b.wallH - 0.9, 3.9);
    if (main === 's') return { p: [b.cx, y, b.cz + b.d / 2 + 0.25], r: 0 };
    if (main === 'n') return { p: [b.cx, y, b.cz - b.d / 2 - 0.25], r: Math.PI };
    if (main === 'w') return { p: [b.cx - b.w / 2 - 0.25, y, b.cz - 2], r: -Math.PI / 2 };
    return { p: [b.cx + b.w / 2 + 0.25, y, b.cz], r: Math.PI / 2 };
  })();

  return (
    <group>
      {/* 台基：石色，压一道深色边 */}
      <mesh position={[b.cx, b.platformH / 2, b.cz]} receiveShadow castShadow material={M.stone()}>
        <boxGeometry args={[b.w + 2.4, b.platformH, b.d + 2.4]} />
      </mesh>
      <mesh position={[b.cx, b.platformH - 0.04, b.cz]} material={M.stoneDark()}>
        <boxGeometry args={[b.w + 2.5, 0.08, b.d + 2.5]} />
      </mesh>
      {b.interior && (
        <mesh rotation-x={-Math.PI / 2} position={[b.cx, b.platformH + 0.01, b.cz]} receiveShadow material={toon(b.id === 'chantang' ? '#a67b55' : '#9a6a4a')}>
          <planeGeometry args={[b.w, b.d]} />
        </mesh>
      )}
      {b.interior ? pieces.map((p, i) => {
        const w = p.box.x1 - p.box.x0, d = p.box.z1 - p.box.z0;
        const facade = doorSides.has(p.side);
        let mat: THREE.Material = wallMat;
        if (facade) {
          const t = lattice.clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(w, d) / 1.3, 1); t.needsUpdate = true;
          mat = new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD });
        }
        return (
          <mesh key={i} position={[(p.box.x0 + p.box.x1) / 2, b.platformH + b.wallH / 2, (p.box.z0 + p.box.z1) / 2]} castShadow receiveShadow material={mat}>
            <boxGeometry args={[w, b.wallH, d]} />
          </mesh>
        );
      }) : (
        <mesh position={[b.cx, b.platformH + b.wallH / 2, b.cz]} castShadow receiveShadow material={wallMat}>
          <boxGeometry args={[b.w, b.wallH, b.d]} />
        </mesh>
      )}
      {b.doors.map((d, i) => {
        const db = doorBox(b, d);
        const cx = (db.x0 + db.x1) / 2, cz = (db.z0 + db.z1) / 2;
        const horizontal = d.side === 'n' || d.side === 's';
        const doorH = Math.min(3.2, b.wallH - 0.6);
        const ry = horizontal ? (db.nz > 0 ? 0 : Math.PI) : (db.nx > 0 ? Math.PI / 2 : -Math.PI / 2);
        if (d.closed) {
          return (
            <group key={i}>
              <mesh position={[cx + (horizontal ? 0 : db.nx * 0.22), b.platformH + doorH / 2, cz + (horizontal ? db.nz * 0.22 : 0)]} rotation-y={ry}>
                <planeGeometry args={[d.width, doorH]} />
                <meshToonMaterial map={closedTex} gradientMap={GRAD} />
              </mesh>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[cx + (horizontal ? s * 0.18 : db.nx * 0.25), b.platformH + doorH * 0.45, cz + (horizontal ? db.nz * 0.25 : s * 0.18)]} rotation-y={ry} material={M.gold()}>
                  <torusGeometry args={[0.07, 0.015, 6, 14]} />
                </mesh>
              ))}
            </group>
          );
        }
        const lw = horizontal ? d.width : 0.42, ld = horizontal ? 0.42 : d.width;
        return (
          <group key={i}>
            <mesh position={[cx, b.platformH + doorH + (b.wallH - doorH) / 2, cz]} material={wallMat}>
              <boxGeometry args={[lw, b.wallH - doorH, ld]} />
            </mesh>
            <mesh position={[cx, b.platformH + doorH - 0.08, cz]} material={M.woodDark()}><boxGeometry args={[lw + 0.1, 0.16, ld + 0.1]} /></mesh>
            {/* 门槛：较高的木槛，人物需要抬腿跨过 */}
            <mesh position={[cx, b.platformH + 0.14, cz]} material={M.woodDark()} castShadow>
              <boxGeometry args={[horizontal ? lw : 0.3, 0.28, horizontal ? 0.3 : ld]} />
            </mesh>
            <Steps b={b} d={d} />
          </group>
        );
      })}
      {columns.map(([x, z], i) => (
        <group key={i} position={[x, b.platformH, z]}>
          <mesh position-y={0.1} material={M.stoneDark()}><cylinderGeometry args={[0.32, 0.36, 0.2, 12]} /></mesh>
          <mesh position-y={b.wallH / 2} material={M.column()} castShadow><cylinderGeometry args={[0.21, 0.23, b.wallH, 12]} /></mesh>
        </group>
      ))}
      {b.painted && (
        <group>
          <mesh position={[b.cx, top - 0.35, b.cz]} material={M.teal()}><boxGeometry args={[b.w + 1.8, 0.7, b.d + 1.8]} /></mesh>
          <mesh position={[b.cx, top - 0.68, b.cz]} material={M.gold()}><boxGeometry args={[b.w + 1.85, 0.06, b.d + 1.85]} /></mesh>
          <mesh position={[b.cx, top - 0.02, b.cz]} material={toon('#b8432f')}><boxGeometry args={[b.w + 1.85, 0.06, b.d + 1.85]} /></mesh>
        </group>
      )}
      {b.interior && (
        <mesh rotation-x={Math.PI / 2} position={[b.cx, top - 0.05, b.cz]} material={toon(b.id === 'chantang' ? '#7d5c40' : '#3f6f6a')}>
          <planeGeometry args={[b.w, b.d]} />
        </mesh>
      )}
      <Roof b={b} top={top} mat={roofMat} />
      {b.interior && <Plaque text={b.name === '山门' ? '云上禅寺' : b.name} position={plaquePos.p} rotationY={plaquePos.r} scale={b.id === 'hall' ? 1.3 : 1} />}
    </group>
  );
}

/** 门前台阶：每一级从地面垒起，一级比一级矮、一级比一级靠外 */
function Steps({ b, d }: { b: BuildingSpec; d: Door }) {
  const n = Math.max(2, Math.round(b.platformH / 0.2));
  const h = b.platformH / n;
  const items: JSX.Element[] = [];
  for (let i = 0; i < n; i++) {
    const height = h * (n - i);       // 第 i 级（由内向外）的高度
    const out = 1.2 + i * 0.36 + 0.18;
    let x = b.cx, z = b.cz, w = d.width + 0.8, dd = 0.36;
    if (d.side === 's') { x += d.offset; z += b.d / 2 + out; }
    else if (d.side === 'n') { x += d.offset; z -= b.d / 2 + out; }
    else if (d.side === 'e') { z += d.offset; x += b.w / 2 + out; [w, dd] = [dd, w]; }
    else { z += d.offset; x -= b.w / 2 + out; [w, dd] = [dd, w]; }
    items.push(<mesh key={i} position={[x, height / 2, z]} material={i % 2 ? M.stone() : M.stoneDark()} receiveShadow><boxGeometry args={[w, height, dd]} /></mesh>);
  }
  return <group>{items}</group>;
}

function Roof({ b, top, mat }: { b: BuildingSpec; top: number; mat: THREE.Material }) {
  const geos = useMemo(() => {
    if (b.roof === 'double') {
      return {
        lower: hipRoof(b.w + 3.4, b.d + 3.4, b.d * 0.2, 0.9),
        upper: hipRoof(b.w - 1, b.d - 1, (b.d - 4) * 0.42, 1.0),
        upperBox: [b.w - 4, 2.4, b.d - 4] as [number, number, number],
      };
    }
    return { lower: hipRoof(b.w + 2.8, b.d + 2.8, b.d * 0.36, 0.8) };
  }, [b]);
  const ridgeLen = Math.max(0.5, b.w - b.d);
  if (geos.upper) {
    const upperBase = top + 2.2;
    const h = (b.d - 4) * 0.42;
    return (
      <group>
        <mesh geometry={geos.lower} position={[b.cx, top, b.cz]} material={mat} castShadow />
        <mesh position={[b.cx, top + 1.1, b.cz]} material={toon(b.wallColor)}><boxGeometry args={geos.upperBox} /></mesh>
        <mesh position={[b.cx, top + 1.75, b.cz]} material={M.teal()}><boxGeometry args={[geos.upperBox[0] + 0.3, 0.6, geos.upperBox[2] + 0.3]} /></mesh>
        <mesh geometry={geos.upper} position={[b.cx, upperBase, b.cz]} material={mat} castShadow />
        <Ridge x={b.cx} y={upperBase + h} z={b.cz} len={Math.max(0.5, b.w - b.d) + 1} />
      </group>
    );
  }
  return (
    <group>
      <mesh geometry={geos.lower} position={[b.cx, top, b.cz]} material={mat} castShadow />
      <Ridge x={b.cx} y={top + b.d * 0.36} z={b.cz} len={ridgeLen} />
    </group>
  );
}

function Ridge({ x, y, z, len }: { x: number; y: number; z: number; len: number }) {
  return (
    <group position={[x, y, z]}>
      <mesh rotation-z={Math.PI / 2} material={M.ridge()}><capsuleGeometry args={[0.22, len + 0.2, 4, 8]} /></mesh>
      {/* 正吻：屋脊两端向内卷起 */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (len / 2 + 0.35), 0.35, 0]}>
          <mesh rotation-z={s * 0.3} material={M.ridge()}><capsuleGeometry args={[0.2, 0.6, 4, 8]} /></mesh>
          <mesh position={[s * -0.15, 0.5, 0]} material={M.ridge()}><torusGeometry args={[0.18, 0.08, 6, 12, Math.PI * 1.3]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** 简化坐像（罗汉、圣僧等配像用；主尊见 Buddha.tsx） */
export function SeatedFigure({ scale = 1, material = M.gold(), position = [0, 0, 0] as [number, number, number], rotationY = 0, monk = false }:
  { scale?: number; material?: THREE.Material; position?: [number, number, number]; rotationY?: number; monk?: boolean }) {
  const body = useMemo(() => seatedFigureGeometry(), []);
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      <mesh position={[0, 0.2, 0.12]} scale={[1, 0.36, 0.72]} material={material} castShadow><sphereGeometry args={[0.85, 20, 12]} /></mesh>
      <mesh geometry={body} position-y={0.25} material={material} castShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.5, 0.82, 0.1]} rotation={[0.35, 0, s * 0.22]} material={material}><capsuleGeometry args={[0.12, 0.5, 6, 12]} /></mesh>
      ))}
      <mesh position={[0, 0.5, 0.45]} scale={[1, 0.5, 0.7]} material={material}><sphereGeometry args={[0.24, 16, 10]} /></mesh>
      <mesh position={[0, 1.62, 0.02]} material={material}><sphereGeometry args={[0.3, 20, 16]} /></mesh>
      {!monk && <mesh position={[0, 1.9, 0.0]} material={material}><sphereGeometry args={[0.13, 12, 10]} /></mesh>}
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.09, 1.64, 0.28]} rotation-z={Math.PI} material={toon('#4a3218')}><torusGeometry args={[0.04, 0.01, 4, 10, Math.PI]} /></mesh>)}
    </group>
  );
}

function Candle({ x, y, z }: { x: number; y: number; z: number }) {
  const flame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (flame.current) flame.current.scale.y = 1 + Math.sin(clock.elapsedTime * 13 + x * 7) * 0.12; });
  return (
    <group position={[x, y, z]}>
      <mesh position-y={0.04} material={M.gold()}><cylinderGeometry args={[0.1, 0.12, 0.08, 10]} /></mesh>
      <mesh position-y={0.24} material={toon('#d4443a')}><cylinderGeometry args={[0.05, 0.05, 0.36, 10]} /></mesh>
      <mesh ref={flame} position-y={0.48}><coneGeometry args={[0.04, 0.13, 8]} /><meshBasicMaterial color="#ffd06a" toneMapped={false} /></mesh>
    </group>
  );
}

/** 蒲团：圆鼓鼓的草编坐垫，高约 0.2 米 */
export const CUSHION_H = 0.2;
const cushionGeo = new THREE.LatheGeometry([[0, 0], [0.36, 0], [0.42, 0.06], [0.42, 0.13], [0.36, 0.19], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
function Cushion({ x, y, z, mat, scale = 1, onPick }: { x: number; y: number; z: number; mat: THREE.Material; scale?: number; onPick?: () => void }) {
  return (
    <mesh position={[x, y, z]} scale={scale} geometry={cushionGeo} material={mat} receiveShadow castShadow
      onClick={onPick ? (e: ThreeEvent<MouseEvent>) => { if (e.delta < 8) { e.stopPropagation(); markPick(); onPick(); } } : undefined}
      onPointerOver={onPick ? () => { document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={onPick ? () => { document.body.style.cursor = ''; } : undefined} />
  );
}

function Banner({ x, z, top, color }: { x: number; z: number; top: number; color: string }) {
  return (
    <group position={[x, top, z]}>
      <mesh position-y={-0.3} material={M.gold()}><cylinderGeometry args={[0.32, 0.32, 0.12, 12]} /></mesh>
      <mesh position-y={-1.4} material={toon(color, { side: THREE.DoubleSide })}><cylinderGeometry args={[0.28, 0.3, 2.1, 12, 1, true]} /></mesh>
      <mesh position-y={-2.5} material={M.gold()}><cylinderGeometry args={[0.31, 0.31, 0.08, 12]} /></mesh>
    </group>
  );
}

function HallInterior({ lowDetail }: { lowDetail: boolean }) {
  const H = LAYOUT.hall; const y = 1.0;
  const top = y + 7.5;
  return (
    <group>
      <Lining cx={H.cx} cz={H.cz} w={H.w} d={H.d} y={y} h={7.4} color="#d9a476" sides={['n', 'e', 'w']} />
      <Mural x={H.cx} y={y} z={H.cz - H.d / 2 + 0.3} w={H.w - 5} h={7} />
      <SumeruPedestal position={[HALL.buddha.x, y, HALL.buddha.z]} w={4.4} d={3.4} h={1.3} />
      <Buddha position={[HALL.buddha.x, y + 1.3 + 0.75, HALL.buddha.z]} scale={1.15} />
      {/* 两侧侍立：迦叶尊者（东）、阿难尊者（西） */}
      {[-1, 1].map((s) => (
        <group key={s} position={[HALL.buddha.x + s * 3.4, y, HALL.buddha.z + 0.6]}>
          <mesh position-y={0.3} material={toon('#b8432f')}><cylinderGeometry args={[0.6, 0.7, 0.6, 12]} /></mesh>
          <mesh position-y={0.62} material={M.gold()}><cylinderGeometry args={[0.62, 0.62, 0.06, 12]} /></mesh>
          <StandingMonk position={[0, 0.65, 0]} elder={s < 0} />
        </group>
      ))}
      {/* 供桌：烛台、香炉、供花、供果 */}
      <mesh position={[HALL.altar.x, y + 0.5, HALL.altar.z]} material={toon('#b8432f')} castShadow><boxGeometry args={[4.6, 1, 1]} /></mesh>
      <mesh position={[HALL.altar.x, y + 1.02, HALL.altar.z]} material={toon('#f0d98a')}><boxGeometry args={[4.8, 0.05, 1.12]} /></mesh>
      <mesh position={[HALL.altar.x, y + 0.5, HALL.altar.z + 0.51]} material={M.gold()}><planeGeometry args={[3.6, 0.6]} /></mesh>
      <Candle x={HALL.altar.x - 1.9} y={y + 1.04} z={HALL.altar.z} />
      <Candle x={HALL.altar.x + 1.9} y={y + 1.04} z={HALL.altar.z} />
      <mesh position={[HALL.altar.x, y + 1.2, HALL.altar.z]} material={M.bronze()}><cylinderGeometry args={[0.3, 0.22, 0.32, 16]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[HALL.altar.x + s * 1.1, y + 1.04, HALL.altar.z]}>
          <mesh position-y={0.2} material={toon('#5f9ea0')}><cylinderGeometry args={[0.08, 0.12, 0.4, 12]} /></mesh>
          <mesh position-y={0.5} material={toon('#f2a7b5')}><sphereGeometry args={[0.13, 10, 8]} /></mesh>
          <mesh position={[0.12, 0.4, 0]} rotation-z={-0.6} material={toon('#6aa057')}><sphereGeometry args={[0.1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        </group>
      ))}
      {[-0.55, 0.55].map((dx) => (
        <group key={dx} position={[HALL.altar.x + dx, y + 1.04, HALL.altar.z + 0.15]}>
          <mesh position-y={0.04} material={M.gold()}><cylinderGeometry args={[0.16, 0.1, 0.08, 12]} /></mesh>
          {[0, 1, 2].map((i) => <mesh key={i} position={[Math.cos(i * 2.1) * 0.06, 0.13, Math.sin(i * 2.1) * 0.06]} material={toon(dx < 0 ? '#f08a3a' : '#e94f3a')}><sphereGeometry args={[0.07, 8, 6]} /></mesh>)}
        </group>
      ))}
      <pointLight position={[HALL.altar.x, y + 3, HALL.altar.z + 2]} intensity={30} distance={16} decay={1.3} color="#ffd8a0" />
      <pointLight position={[H.cx, y + 5.5, H.cz + 4]} intensity={22} distance={24} decay={1.2} color="#fff0d8" />
      {[[-4.5, -3], [4.5, -3], [-4.5, 3], [4.5, 3]].map(([dx, dz], i) => (
        <Banner key={i} x={H.cx + dx} z={H.cz + dz} top={top - 0.1} color={i % 2 ? '#e3a83c' : '#c7503f'} />
      ))}
      {/* 主拜垫（住持）与信众蒲团（可点击坐下） */}
      <Cushion x={HALL.mainCushion.x} y={y} z={HALL.mainCushion.z} mat={toon('#b8432f')} scale={1.25} />
      {HALL.cushions.map((c, i) => <Cushion key={i} x={c.x} y={y} z={c.z} mat={toon(PAL.cushion)} onPick={() => requestCushion(i)} />)}
      {!lowDetail && HALL.arhats.map((a, i) => (
        <group key={i}>
          <mesh position={[a.x, y + 0.4, a.z]} material={M.woodDark()}><boxGeometry args={[1.2, 0.8, 1.2]} /></mesh>
          <SeatedFigure scale={0.5} material={toon(['#b07a4a', '#8c6a45', '#9b5a3a'][i % 3])} position={[a.x, y + 0.8, a.z]} rotationY={a.ry} monk />
        </group>
      ))}
      <mesh position={[H.cx - 3.2, y + 0.45, HALL.altar.z + 0.6]} material={M.woodDark()}><cylinderGeometry args={[0.3, 0.3, 0.9, 12]} /></mesh>
      <mesh position={[H.cx - 3.2, y + 1.05, HALL.altar.z + 0.6]} material={M.bronze()}><sphereGeometry args={[0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <mesh position={[H.cx + 3.2, y + 0.45, HALL.altar.z + 0.6]} material={M.woodDark()}><cylinderGeometry args={[0.3, 0.3, 0.9, 12]} /></mesh>
      <mesh position={[H.cx + 3.2, y + 1.05, HALL.altar.z + 0.6]} scale={[1, 0.8, 1.1]} material={toon('#a8452a')}><sphereGeometry args={[0.35, 16, 12]} /></mesh>
    </group>
  );
}

function ChantangInterior() {
  const C = LAYOUT.chantang; const y = 0.5;
  return (
    <group>
      {/* 内墙灰白（只朝内渲染，不影响外观） */}
      <Lining cx={C.cx} cz={C.cz} w={C.w} d={C.d} y={y} h={5.4} color="#ece6da" sides={['n', 's', 'e']} />
      {CHANTANG.benches.map((b, i) => (
        <group key={i}>
          <mesh position={[(b.x0 + b.x1) / 2, y + b.h / 2, (b.z0 + b.z1) / 2]} material={M.wood()} receiveShadow castShadow>
            <boxGeometry args={[b.x1 - b.x0, b.h, b.z1 - b.z0]} />
          </mesh>
          <mesh position={[(b.x0 + b.x1) / 2, y + b.h + 0.02, (b.z0 + b.z1) / 2]} material={toon('#d9cdb5')}>
            <boxGeometry args={[b.x1 - b.x0 - 0.1, 0.04, b.z1 - b.z0 - 0.1]} />
          </mesh>
        </group>
      ))}
      {CHANTANG.seats.map(([x, z], i) => <Cushion key={i} x={x} y={y + 0.49} z={z} mat={toon(PAL.cushionDark)} scale={0.9} />)}
      <mesh position={[CHANTANG.shrine.x + 0.1, y + 1.5, CHANTANG.shrine.z]} material={M.woodDark()}><boxGeometry args={[1.0, 3, 2.4]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 0.41, y + 1.6, CHANTANG.shrine.z]} rotation-y={-Math.PI / 2} material={toon('#3d2f25')}><planeGeometry args={[1.8, 2.2]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 0.5, y + 0.45, CHANTANG.shrine.z]} material={M.wood()}><boxGeometry args={[0.8, 0.9, 1.6]} /></mesh>
      <SeatedFigure scale={0.55} material={toon('#c9a46a')} position={[CHANTANG.shrine.x - 0.5, y + 0.9, CHANTANG.shrine.z]} rotationY={-Math.PI / 2} monk />
      <mesh position={[CHANTANG.shrine.x - 1.3, y + 0.4, CHANTANG.shrine.z]} material={M.wood()}><boxGeometry args={[0.5, 0.8, 1]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 1.3, y + 0.9, CHANTANG.shrine.z]} material={M.bronze()}><cylinderGeometry args={[0.15, 0.11, 0.18, 12]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 1.3, y + 1.15, CHANTANG.shrine.z]}><cylinderGeometry args={[0.01, 0.01, 0.32, 4]} /><meshBasicMaterial color="#e2583a" /></mesh>
      <mesh position={[CHANTANG.shrine.x - 0.5, y + 1.0, CHANTANG.shrine.z + 1.6]} rotation-z={0.15} material={M.wood()}><boxGeometry args={[0.08, 1.6, 0.14]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 0.5, y + 1.0, CHANTANG.shrine.z - 1.6]} material={M.bronze()}><cylinderGeometry args={[0.08, 0.06, 0.12, 12]} /></mesh>
      <pointLight position={[C.cx - 1, y + 4, C.cz]} intensity={14} distance={20} decay={1.1} color="#fff1dc" />
      <pointLight position={[CHANTANG.shrine.x - 1.5, y + 2, CHANTANG.shrine.z]} intensity={5} distance={7} decay={1.3} color="#ffc890" />
    </group>
  );
}

function TianwangInterior() {
  const T = LAYOUT.tianwang; const y = 0.6;
  return (
    <group>
      <mesh position={[T.cx, y + 0.5, T.cz]} material={toon('#b8432f')}><boxGeometry args={[3, 1, 2]} /></mesh>
      <mesh position={[T.cx, y + 1.02, T.cz]} material={M.gold()}><boxGeometry args={[3.1, 0.05, 2.1]} /></mesh>
      {/* 弥勒（布袋相，简化） */}
      <group position={[T.cx, y + 1.05, T.cz]}>
        <mesh position-y={0.55} scale={[1, 0.9, 0.9]} material={M.gold()}><sphereGeometry args={[0.7, 24, 16]} /></mesh>
        <mesh position-y={1.45} material={M.gold()}><sphereGeometry args={[0.36, 20, 16]} /></mesh>
        <mesh position={[0, 1.38, 0.33]} rotation-z={Math.PI} material={toon('#5a3a12')}><torusGeometry args={[0.1, 0.018, 4, 12, Math.PI]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.12, 1.52, 0.32]} material={toon('#5a3a12')}><torusGeometry args={[0.04, 0.01, 4, 10, Math.PI]} /></mesh>)}
      </group>
      <pointLight position={[T.cx, y + 3, T.cz + 2]} intensity={14} distance={12} decay={1.3} color="#ffe2b8" />
    </group>
  );
}

function Tree({ x, z, kind }: { x: number; z: number; kind: TreeKind }) {
  const seed = Math.abs(Math.sin(x * 12.9898 + z * 78.233));
  const h = kind === 'bai' ? 7 + seed * 2.5 : kind === 'feng' ? 4.6 + seed * 1.4 : 6 + seed * 2;
  const c1 = kind === 'bai' ? PAL.leafBai : kind === 'feng' ? PAL.leafFeng : PAL.leafYin;
  const c2 = kind === 'bai' ? '#3f6643' : kind === 'feng' ? PAL.leafFeng2 : PAL.leafYin2;
  const leaf = toon(c1), leaf2 = toon(c2);
  const blobs: [number, number, number, THREE.Material][] = kind === 'bai'
    ? [[0, 0.5, 1.7, leaf], [0, 0.7, 1.35, leaf2], [0, 0.88, 0.95, leaf]]
    : kind === 'feng'
      ? [[0, 0.78, 1.5, leaf], [0.9, 0.66, 1.0, leaf2], [-0.8, 0.7, 1.05, leaf2], [0.1, 0.95, 0.8, leaf2]]
      : [[0, 0.72, 2.0, leaf], [1.1, 0.62, 1.2, leaf2], [-1.0, 0.66, 1.3, leaf2], [0.2, 0.92, 1.1, leaf2]];
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={h * 0.3} material={toon(PAL.trunk)} castShadow><cylinderGeometry args={[kind === 'feng' ? 0.14 : 0.2, kind === 'feng' ? 0.24 : 0.36, h * 0.6, 8]} /></mesh>
      {blobs.map(([dx, fy, r, m], i) => (
        <mesh key={i} position={[dx, h * fy, i % 2 ? 0.3 : -0.2]} material={m} castShadow><icosahedronGeometry args={[r, 1]} /></mesh>
      ))}
    </group>
  );
}

export function StoneLantern({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.15} material={M.stoneDark()}><boxGeometry args={[0.7, 0.3, 0.7]} /></mesh>
      <mesh position-y={0.75} material={M.stone()}><cylinderGeometry args={[0.12, 0.15, 0.9, 8]} /></mesh>
      <mesh position-y={1.35} material={M.stone()}><boxGeometry args={[0.55, 0.4, 0.55]} /></mesh>
      <mesh position-y={1.35}><boxGeometry args={[0.3, 0.22, 0.58]} /><meshBasicMaterial color="#ffd890" toneMapped={false} /></mesh>
      <mesh position-y={1.7} rotation-y={Math.PI / 4} material={M.stoneDark()}><coneGeometry args={[0.5, 0.35, 4]} /></mesh>
      <mesh position-y={1.93} material={M.stone()}><sphereGeometry args={[0.1, 8, 6]} /></mesh>
    </group>
  );
}

function Courtyard({ lowDetail }: { lowDetail: boolean }) {
  const smokeGeo = useMemo(() => {
    const n = 40; const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 0.3; p[i * 3 + 1] = Math.random() * 3; p[i * 3 + 2] = (Math.random() - 0.5) * 0.3; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return g;
  }, []);
  const puff = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d')!; const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }, []);
  const smokeMat = useRef<THREE.PointsMaterial>(null);
  useFrame((_, dt) => {
    // 刚上过香时烟浓一些
    const lit = Date.now() - useStore.getState().incenseAt < INCENSE_MS;
    if (smokeMat.current) smokeMat.current.opacity += ((lit ? 0.45 : 0.22) - smokeMat.current.opacity) * Math.min(1, dt);
    const a = smokeGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) + dt * 0.35; let x = a.getX(i) + Math.sin(y * 2 + i) * dt * 0.08;
      if (y > 3.2) { y = 0; x = (Math.random() - 0.5) * 0.2; }
      a.setXYZ(i, x, y, a.getZ(i));
    }
    a.needsUpdate = true;
  });
  const B = COURTYARD.burner;
  const pond = COURTYARD.pond;
  return (
    <group>
      <group position={[B.x, 0, B.z]}>
        <mesh position-y={0.25} material={M.stoneDark()}><boxGeometry args={[2.2, 0.5, 2.2]} /></mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[Math.cos((i * 2 * Math.PI) / 3) * 0.55, 0.75, Math.sin((i * 2 * Math.PI) / 3) * 0.55]} material={M.bronze()}><cylinderGeometry args={[0.08, 0.1, 0.5, 8]} /></mesh>
        ))}
        <mesh position-y={1.6} material={M.bronze()}><sphereGeometry args={[0.8, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /></mesh>
        <mesh position-y={1.6} rotation-x={Math.PI / 2} material={M.bronze()}><torusGeometry args={[0.8, 0.07, 6, 24]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.78, 1.8, 0]} rotation-y={Math.PI / 2} material={M.bronze()}><torusGeometry args={[0.16, 0.04, 6, 12, Math.PI]} /></mesh>)}
        <points geometry={smokeGeo} position-y={1.7}>
          <pointsMaterial ref={smokeMat} map={puff} color="#f1eee8" size={0.6} transparent opacity={0.25} depthWrite={false} />
        </points>
        <IncenseSticks />
      </group>
      {COURTYARD.trees.slice(0, lowDetail ? 8 : undefined).map((t, i) => <Tree key={i} {...t} />)}
      {DECOR.lanterns.map(([x, z], i) => <StoneLantern key={i} x={x} z={z} />)}
      <Autumn lowDetail={lowDetail} />
      <mesh position={[(pond.x0 + pond.x1) / 2, 0.15, (pond.z0 + pond.z1) / 2]} material={M.stoneDark()}><boxGeometry args={[pond.x1 - pond.x0 + 0.6, 0.3, pond.z1 - pond.z0 + 0.6]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(pond.x0 + pond.x1) / 2, 0.31, (pond.z0 + pond.z1) / 2]} material={toon(PAL.water)}>
        <planeGeometry args={[pond.x1 - pond.x0, pond.z1 - pond.z0]} />
      </mesh>
      {[[-2.5, 0.4], [-1, -0.8], [1.5, 0.6], [2.8, -0.5], [0.2, 0.9]].map(([dx, dz], i) => (
        <group key={i} position={[dx, 0.33, 38 + dz]}>
          <mesh rotation-x={-Math.PI / 2} material={toon('#5f9a4a')}><circleGeometry args={[0.38, 14]} /></mesh>
          {i % 2 === 0 && <mesh position-y={0.02} material={toon('#f4b6c2')}><sphereGeometry args={[0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>}
        </group>
      ))}
      {[[-30, 40], [36, 42], [-30, -38], [36, -38], [-12, 42], [12, 42]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.4, z]} scale={[1.4, 0.8, 1]} rotation-y={i} material={toon('#b3ad9d')}><dodecahedronGeometry args={[0.8, 0]} /></mesh>
      ))}
    </group>
  );
}

const INCENSE_MS = 3 * 60_000;
/** 上香后香炉里插着的三支香，约三分钟后燃尽 */
function IncenseSticks() {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const el = Date.now() - useStore.getState().incenseAt;
    if (!g.current) return;
    g.current.visible = el < INCENSE_MS;
    if (g.current.visible) g.current.scale.y = 1 - (el / INCENSE_MS) * 0.7;
  });
  return (
    <group ref={g} position-y={1.62} visible={false}>
      {[-0.09, 0, 0.09].map((dx) => (
        <group key={dx} position={[dx, 0, 0.05]}>
          <mesh position-y={0.25} material={toon('#a8452a')}><cylinderGeometry args={[0.012, 0.012, 0.5, 4]} /></mesh>
          <mesh position-y={0.5}><sphereGeometry args={[0.018, 6, 4]} /><meshBasicMaterial color="#ff6a2a" toneMapped={false} /></mesh>
        </group>
      ))}
    </group>
  );
}

function BellDrumTower({ x, z, kind }: { x: number; z: number; kind: 'bell' | 'drum' }) {
  const roof = useMemo(() => hipRoof(7.4, 7.4, 2.4, 0.8), []);
  const roofMat = useMemo(() => toon('#ffffff', { map: tileTexture(PAL.roofGrey), side: THREE.DoubleSide, key: 'roof-tower' }), []);
  const bell = useMemo(() => new THREE.LatheGeometry([[0, 1.3], [0.35, 1.25], [0.5, 0.9], [0.55, 0.3], [0.7, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 20), []);
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={1.6} material={toon(PAL.wallYellow)} castShadow><boxGeometry args={[6, 3.2, 6]} /></mesh>
      <mesh position={[0, 1.2, 3.01]} material={toon('#6b4a35')}><planeGeometry args={[1.4, 2.4]} /></mesh>
      <mesh position-y={3.3} material={M.stone()}><boxGeometry args={[6.4, 0.2, 6.4]} /></mesh>
      {[[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]].map(([dx, dz], i) => (
        <mesh key={i} position={[dx, 4.9, dz]} material={M.column()}><cylinderGeometry args={[0.16, 0.18, 3.2, 10]} /></mesh>
      ))}
      <mesh position-y={6.3} material={M.teal()}><boxGeometry args={[5.6, 0.4, 5.6]} /></mesh>
      {kind === 'bell'
        ? <mesh geometry={bell} position-y={4.2} material={M.bronze()} />
        : <mesh position-y={4.8} rotation-z={Math.PI / 2} material={toon('#b8432f')}><cylinderGeometry args={[0.8, 0.8, 0.9, 20]} /></mesh>}
      <mesh geometry={roof} position-y={6.5} material={roofMat} castShadow />
      <Plaque text={kind === 'bell' ? '钟楼' : '鼓楼'} position={[0, 2.8, 3.02]} scale={0.7} />
    </group>
  );
}

/** 远山：三层由近到远、颜色由深到浅的圆润山丘 */
function Hills({ lowDetail }: { lowDetail: boolean }) {
  const hills = useMemo(() => {
    const out: { x: number; z: number; r: number; h: number; c: string }[] = [];
    // 深秋的山：近处黄绿、赭红相间，远处淡青
    const layers = [{ r: 120, c: ['#a3a05e', '#b98a4c', '#8e9a5c', '#a86f45'], n: 12 }, { r: 175, c: ['#a8ad8c', '#b3a383'], n: 14 }, { r: 240, c: ['#bcc7bd'], n: 16 }];
    layers.forEach((L, li) => {
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * Math.PI * 2 + li * 0.7;
        const k = Math.abs(Math.sin(i * 12.7 + li * 3.1));
        out.push({ x: Math.sin(a) * L.r, z: Math.cos(a) * L.r - 10, r: 35 + k * 30 + li * 10, h: 22 + k * 28 + li * 14, c: L.c[i % L.c.length] });
      }
    });
    return lowDetail ? out.filter((_, i) => i % 2 === 0) : out;
  }, [lowDetail]);
  return (
    <group>
      {hills.map((m, i) => (
        <mesh key={i} position={[m.x, -2, m.z]} scale={[m.r, m.h, m.r]} material={toon(m.c)}>
          <sphereGeometry args={[1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
    </group>
  );
}

function Clouds() {
  const g = useRef<THREE.Group>(null);
  const clouds = useMemo(() => Array.from({ length: 8 }, (_, i) => ({ a: (i / 8) * Math.PI * 2, r: 140 + (i % 3) * 30, y: 45 + (i % 4) * 8, s: 6 + (i % 3) * 3 })), []);
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * 0.004; });
  const mat = toon('#ffffff', { emissive: '#3a3a3a' });
  return (
    <group ref={g}>
      {clouds.map((c, i) => (
        <group key={i} position={[Math.sin(c.a) * c.r, c.y, Math.cos(c.a) * c.r]} scale={c.s}>
          {[[0, 0, 0, 1.4], [1.5, -0.2, 0.2, 1.0], [-1.4, -0.3, -0.1, 1.1], [0.5, 0.6, 0, 0.9]].map(([x, y, z, r], j) => (
            <mesh key={j} position={[x, y, z]} material={mat}><sphereGeometry args={[r, 12, 8]} /></mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** 室内墙面（只铺没有门的几面，朝内） */
function Lining({ cx, cz, w, d, y, h, color, sides }: { cx: number; cz: number; w: number; d: number; y: number; h: number; color: string; sides: ('n' | 's' | 'e' | 'w')[] }) {
  const m = toon(color);
  const o = 0.23;
  const spec = { n: [cx, cz - d / 2 + o, 0, w], s: [cx, cz + d / 2 - o, Math.PI, w], e: [cx + w / 2 - o, cz, -Math.PI / 2, d], w: [cx - w / 2 + o, cz, Math.PI / 2, d] } as const;
  return (
    <group>
      {sides.map((k) => { const [x, z, ry, len] = spec[k]; return (
        <mesh key={k} position={[x, y + h / 2, z]} rotation-y={ry} material={m}><planeGeometry args={[len - 0.5, h]} /></mesh>
      ); })}
    </group>
  );
}

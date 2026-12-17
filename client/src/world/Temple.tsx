import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { Altar } from './Altar';
import { BUILDINGS, wallPieces, doorBox, stepBoxes, HALL, CHANTANG, COURTYARD, DECOR, type BuildingSpec, type Door, type TreeKind, TIANWANG_KINGS, TOWERS, TOWER_H, MAIN_CUSHION, type Tower } from './plan';
import { Autumn, Mural } from './Autumn';
import { LAYOUT } from '../../../shared/layout';
import { hipRoof, tileTexture, latticeTexture, stoneTexture, seatedFigureGeometry } from './geom';
import { toon, PAL, M, GRAD } from './materials';
import { Buddha, SumeruPedestal, StandingMonk } from './Buddha';
import { ArhatRow, ARHATS } from './Arhats';
import { TianwangStatues, HeavenlyKing, ShengSeng, Niche } from './Statues';
import { requestCushion, markPick } from './Player';
import { useStore } from '../store';
import { strike } from './towers';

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
      {TOWERS.map((t) => <BellDrumTower key={t.kind} t={t} />)}
      <Hills lowDetail={lowDetail} />
      <Clouds />
      <Stars />
      <Moon />
    </group>
  );
}

/** 天空：地平线暖白渐变到天顶青色，颜色由 Scene 按时辰写进 scene.userData.sky */
function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#8fc3cf') }, bottom: { value: new THREE.Color('#f3e7cf') } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vp; void main(){ float h = clamp(vp.y*1.3+0.04,0.0,1.0); h = pow(h, 0.6); gl_FragColor = vec4(mix(bottom, top, h),1.0); }',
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
      {[[0, 0.01, 6, 4.2, 80], [-9.5, 0.012, -6, 17, 2.6], [0, 0.01, 56, 5, 16]].map(([x, y, z, a, b], i) => (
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
      <mesh position={[b.cx, b.platformH - 0.08, b.cz]} material={M.stoneDark()}>
        <boxGeometry args={[b.w + 2.5, 0.08, b.d + 2.5]} />
      </mesh>
      {b.interior && (
        <mesh rotation-x={-Math.PI / 2} position={[b.cx, b.platformH + 0.02, b.cz]} receiveShadow material={toon(b.id === 'chantang' ? '#a67b55' : '#9a6a4a')}>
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

/** 门前台阶：每一级从地面垒起，一级比一级矮、一级比一级靠外（尺寸见 plan.ts 的 stepBoxes） */
function Steps({ b, d }: { b: BuildingSpec; d: Door }) {
  return <group>{stepBoxes(b, d).map((st, i) => (
    <mesh key={i} position={[st.x, st.h / 2, st.z]} material={i % 2 ? M.stone() : M.stoneDark()} receiveShadow><boxGeometry args={[st.w, st.h, st.d]} /></mesh>
  ))}</group>;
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
/** 大殿拜垫：长圆形，跪拜时膝、手、额都落在垫上（人物朝北，垫子往前伸） */
export const PAD = { w: 0.82, l: 1.25, t: 0.16, fwd: 0.32 };
const padGeo = (() => {
  const { w, l } = PAD, r = 0.3;
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2 + r, -l / 2); sh.lineTo(w / 2 - r, -l / 2); sh.quadraticCurveTo(w / 2, -l / 2, w / 2, -l / 2 + r);
  sh.lineTo(w / 2, l / 2 - r); sh.quadraticCurveTo(w / 2, l / 2, w / 2 - r, l / 2); sh.lineTo(-w / 2 + r, l / 2);
  sh.quadraticCurveTo(-w / 2, l / 2, -w / 2, l / 2 - r); sh.lineTo(-w / 2, -l / 2 + r); sh.quadraticCurveTo(-w / 2, -l / 2, -w / 2 + r, -l / 2);
  const g = new THREE.ExtrudeGeometry(sh, { depth: PAD.t - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 3, curveSegments: 8 });
  g.rotateX(-Math.PI / 2); g.translate(0, 0.03, 0);
  return g;
})();
function HallPad({ x, y, z, mat, scale = 1, onPick }: { x: number; y: number; z: number; mat: THREE.Material; scale?: number; onPick?: () => void }) {
  return (
    <mesh position={[x, y, z - PAD.fwd * scale]} scale={[scale, 1, scale]} geometry={padGeo} material={mat} receiveShadow castShadow
      onClick={onPick ? (e: ThreeEvent<MouseEvent>) => { if (e.delta < 8) { e.stopPropagation(); markPick(); onPick(); } } : undefined}
      onPointerOver={onPick ? () => { document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={onPick ? () => { document.body.style.cursor = ''; } : undefined} />
  );
}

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
          <StandingMonk position={[0, 0.65, 0]} elder={s > 0} />
        </group>
      ))}
      {/* 佛前供桌：五供、供果、净水、长明灯（见 Altar.tsx） */}
      <Altar x={HALL.altar.x} y={y} z={HALL.altar.z} />
      <pointLight position={[HALL.altar.x, y + 3, HALL.altar.z + 2]} intensity={30} distance={16} decay={1.3} color="#ffd8a0" />
      <pointLight position={[H.cx, y + 5.5, H.cz + 4]} intensity={22} distance={24} decay={1.2} color="#fff0d8" />
      {[[-4.5, -3], [4.5, -3], [-4.5, 3], [4.5, 3]].map(([dx, dz], i) => (
        <Banner key={i} x={H.cx + dx} z={H.cz + dz} top={top - 0.1} color={i % 2 ? '#e3a83c' : '#c7503f'} />
      ))}
      {/* 正中主拜垫与两序蒲团，都可点击走过去跪拜 */}
      {HALL.cushions.map((c, i) => i === MAIN_CUSHION
        ? <HallPad key={i} x={c.x} y={y} z={c.z} mat={toon('#b8432f')} scale={1.15} onPick={() => requestCushion(i)} />
        : <HallPad key={i} x={c.x} y={y} z={c.z} mat={toon(PAL.cushion)} onPick={() => requestCushion(i)} />)}
      {/* 十八罗汉：东西两壁各九尊 */}
      <ArhatRow side={-1} x={H.cx - H.w / 2 + 1.05} z0={H.cz - H.d / 2 + 1.3} z1={H.cz - H.d / 2 + 14.3} y={y} specs={ARHATS.slice(0, 9)} lowDetail={lowDetail} />
      <ArhatRow side={1} x={H.cx + H.w / 2 - 1.05} z0={H.cz - H.d / 2 + 1.3} z1={H.cz - H.d / 2 + 14.3} y={y} specs={ARHATS.slice(9)} lowDetail={lowDetail} />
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
      <Lining cx={C.cx} cz={C.cz} w={C.w} d={C.d} y={y} h={5.4} color="#ece6da" sides={['n', 's', 'w']} />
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
      {/* 圣僧龛：靠西墙，面朝东（禅堂门） */}
      <Niche position={[CHANTANG.shrine.x - 0.05, y, CHANTANG.shrine.z]} rotationY={Math.PI / 2} />
      <mesh position={[CHANTANG.shrine.x + 0.15, y + 0.45, CHANTANG.shrine.z]} material={M.wood()}><boxGeometry args={[0.9, 0.9, 1.7]} /></mesh>
      <ShengSeng position={[CHANTANG.shrine.x + 0.1, y + 1.02, CHANTANG.shrine.z]} rotationY={Math.PI / 2} scale={0.62} />
      <mesh position={[CHANTANG.shrine.x + 1.2, y + 0.4, CHANTANG.shrine.z]} material={M.wood()}><boxGeometry args={[0.5, 0.8, 1]} /></mesh>
      <mesh position={[CHANTANG.shrine.x + 1.2, y + 0.9, CHANTANG.shrine.z]} material={M.bronze()}><cylinderGeometry args={[0.15, 0.11, 0.18, 12]} /></mesh>
      <mesh position={[CHANTANG.shrine.x + 1.2, y + 1.15, CHANTANG.shrine.z]}><cylinderGeometry args={[0.01, 0.01, 0.32, 4]} /><meshBasicMaterial color="#e2583a" /></mesh>
      <mesh position={[CHANTANG.shrine.x + 0.4, y + 1.0, CHANTANG.shrine.z + 1.6]} rotation-z={-0.15} material={M.wood()}><boxGeometry args={[0.08, 1.6, 0.14]} /></mesh>
      <mesh position={[CHANTANG.shrine.x + 0.4, y + 1.0, CHANTANG.shrine.z - 1.6]} material={M.bronze()}><cylinderGeometry args={[0.08, 0.06, 0.12, 12]} /></mesh>
      <pointLight position={[C.cx - 1, y + 4, C.cz]} intensity={14} distance={20} decay={1.1} color="#fff1dc" />
      <pointLight position={[CHANTANG.shrine.x + 1.6, y + 2.2, CHANTANG.shrine.z]} intensity={5} distance={7} decay={1.3} color="#ffc890" />
    </group>
  );
}

function TianwangInterior() {
  const T = LAYOUT.tianwang; const y = 0.6;
  return (
    <group>
      <TianwangStatues cx={T.cx} cz={T.cz} y={y} />
      {/* 四大天王：东侧持国、增长，西侧广目、多闻，面朝殿中 */}
      {TIANWANG_KINGS.map((k) => (
        <group key={k.kind}>
          <mesh position={[k.x + Math.sign(k.x) * 0.15, y + 0.15, k.z]} material={M.woodDark()}><boxGeometry args={[2.0, 0.3, 2.0]} /></mesh>
          <HeavenlyKing kind={k.kind} position={[k.x, y + 0.3, k.z]} rotationY={k.x > 0 ? -Math.PI / 2 : Math.PI / 2} scale={1.2} />
        </group>
      ))}
      <pointLight position={[T.cx, y + 3, T.cz + 3]} intensity={14} distance={12} decay={1.3} color="#ffe2b8" />
      <pointLight position={[T.cx, y + 3, T.cz - 3]} intensity={10} distance={10} decay={1.3} color="#ffe2b8" />
      {[-1, 1].map((s) => <pointLight key={s} position={[T.cx + s * 4.6, y + 3.4, T.cz]} intensity={10} distance={9} decay={1.3} color="#ffe2b8" />)}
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
        <Censer />
        <points geometry={smokeGeo} position-y={1.7}>
          <pointsMaterial ref={smokeMat} map={puff} color="#f1eee8" size={0.6} transparent opacity={0.25} depthWrite={false} />
        </points>
        <IncenseSticks />
      </group>
      {/* 烛台：上香前在这里点香 */}
      <group position={[B.x + CANDLE_STAND.dx, 0, B.z + CANDLE_STAND.dz]}>
        <mesh position-y={0.45} material={M.stoneDark()}><boxGeometry args={[0.9, 0.9, 0.6]} /></mesh>
        <mesh position-y={0.92} material={M.stone()}><boxGeometry args={[1.0, 0.06, 0.7]} /></mesh>
        <mesh position-y={1.25} material={toon('#d9cfa8', { transparent: true, opacity: 0.55 })}><boxGeometry args={[0.8, 0.6, 0.5]} /></mesh>
        <mesh position-y={1.6} material={M.bronze()}><coneGeometry args={[0.6, 0.22, 4]} /></mesh>
        <Candle x={-0.2} y={0.95} z={0} />
        <Candle x={0.2} y={0.95} z={0} />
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
/** 烛台相对香炉的位置（香炉东南，人站在香炉南边） */
export const CANDLE_STAND = { dx: 2.4, dz: 0 };
/** 上香时插的三支香：先中、次右、后左（以上香的人面朝大殿为准） */
export const STICK_X = [0, 0.16, -0.16];

/** 庭院宝鼎香炉：八角石座、三足、鼓腹、两立耳，炉里有香灰和残香 */
function Censer() {
  const bronze = useMemo(() => toon(PAL.bronze, { side: THREE.DoubleSide }), []);
  const dark = useMemo(() => toon('#5e4630'), []);
  const belly = useMemo(() => new THREE.LatheGeometry([[0.05, 0.62], [0.5, 0.64], [0.82, 0.82], [0.95, 1.1], [0.92, 1.38], [0.8, 1.52], [0.86, 1.6], [0.94, 1.64]].map(([x, y]) => new THREE.Vector2(x, y)), 32), []);
  const stubs = useMemo(() => Array.from({ length: 26 }, (_, i) => {
    const a = i * 2.4, r = 0.15 + ((i * 37) % 60) / 100;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 0.04 + ((i * 13) % 10) / 70, t: ((i * 7) % 5) / 30 };
  }), []);
  return (
    <group>
      <mesh position-y={0.22} rotation-y={Math.PI / 8} material={M.stoneDark()} castShadow><cylinderGeometry args={[1.25, 1.32, 0.44, 8]} /></mesh>
      <mesh position-y={0.5} rotation-y={Math.PI / 8} material={M.stone()}><cylinderGeometry args={[1.08, 1.12, 0.12, 8]} /></mesh>
      {/* 三足：上端兽首 */}
      {[0, 1, 2].map((i) => {
        const a = (i * 2 * Math.PI) / 3 + Math.PI / 2;
        return (
          <group key={i} position={[Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56]}>
            <mesh position-y={0.62} material={bronze}><cylinderGeometry args={[0.09, 0.13, 0.28, 10]} /></mesh>
            <mesh position-y={0.82} material={dark}><sphereGeometry args={[0.13, 12, 10]} /></mesh>
          </group>
        );
      })}
      <mesh geometry={belly} material={bronze} castShadow />
      {/* 腹部纹带与兽面 */}
      <mesh position-y={1.12} rotation-x={Math.PI / 2} material={dark}><torusGeometry args={[0.955, 0.035, 6, 40]} /></mesh>
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        return <mesh key={i} position={[Math.cos(a) * 0.94, 1.12, Math.sin(a) * 0.94]} rotation-y={-a + Math.PI / 2} material={dark}><circleGeometry args={[0.11, 16]} /></mesh>;
      })}
      <mesh position-y={1.64} rotation-x={Math.PI / 2} material={bronze}><torusGeometry args={[0.93, 0.05, 8, 40]} /></mesh>
      {/* 两立耳 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.72, 1.9, 0]} rotation-y={Math.PI / 2} scale={[1, 1.3, 1]} material={bronze}><torusGeometry args={[0.2, 0.05, 6, 16, Math.PI]} /></mesh>
      ))}
      {[-1, 1].map((s) => [-1, 1].map((t) => <mesh key={s + '' + t} position={[s * 0.72, 1.75, t * 0.2]} material={bronze}><cylinderGeometry args={[0.05, 0.05, 0.25, 8]} /></mesh>))}
      {/* 香灰与残香 */}
      <mesh position-y={1.5} rotation-x={-Math.PI / 2} material={toon('#cfc3a3')}><circleGeometry args={[0.84, 32]} /></mesh>
      {stubs.map((b, i) => (
        <mesh key={i} position={[b.x, 1.5 + b.h / 2, b.z]} rotation={[b.t, 0, -b.t]} material={toon(i % 3 ? '#8a3a28' : '#5a3a2a')}><cylinderGeometry args={[0.01, 0.01, b.h, 4]} /></mesh>
      ))}
    </group>
  );
}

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
    <group ref={g} position-y={1.5} visible={false}>
      {STICK_X.map((dx) => (
        <group key={dx} position={[dx, 0, 0.1]}>
          <mesh position-y={0.3} material={toon('#a8452a')}><cylinderGeometry args={[0.014, 0.014, 0.6, 5]} /></mesh>
          <mesh position-y={0.6}><sphereGeometry args={[0.022, 6, 4]} /><meshBasicMaterial color="#ff6a2a" toneMapped={false} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** 钟楼、鼓楼：红墙砖台、石阶登楼，台上木构楼阁四面栏杆；楼上悬大钟（撞木）或架大鼓 */
function BellDrumTower({ t }: { t: Tower }) {
  const roof = useMemo(() => hipRoof(7.4, 7.4, 2.4, 0.8), []);
  const roofMat = useMemo(() => toon('#ffffff', { map: tileTexture(PAL.roofGrey), side: THREE.DoubleSide, key: 'roof-tower' }), []);
  const bellGeo = useMemo(() => new THREE.LatheGeometry([[0, 1.35], [0.3, 1.33], [0.45, 1.2], [0.5, 0.9], [0.53, 0.4], [0.6, 0.12], [0.68, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 28), []);
  const ram = useRef<THREE.Group>(null), bell = useRef<THREE.Group>(null), sticks = useRef<THREE.Group[]>([]);
  const H = TOWER_H, isBell = t.kind === 'bell';
  const wood = M.column(), rail = toon('#8e2a22'), stoneM = M.stone();
  useFrame(() => {
    const now = performance.now();
    if (isBell && ram.current && bell.current) {
      const e = (now - strike.bellAt) / 1000;
      // 0~0.6 秒往后拉，0.6 秒撞上，之后回弹、钟身微晃
      const back = e < 0.6 ? Math.sin((e / 0.6) * Math.PI / 2) * 0.45 : e < 0.75 ? 0.45 * (1 - (e - 0.6) / 0.15) - 0.05 : Math.max(0, 0.12 * Math.exp(-(e - 0.75) * 2) * Math.sin((e - 0.75) * 6));
      ram.current.position.z = back;
      bell.current.rotation.x = e > 0.6 && e < 6 ? -Math.exp(-(e - 0.6) * 0.9) * 0.05 * Math.sin((e - 0.6) * 5) : 0;
    }
    if (!isBell) {
      const e = (now - strike.drumAt) / 1000;
      sticks.current.forEach((g, i) => {
        if (!g) return;
        const active = i === strike.drumHand && e < 0.25;
        g.rotation.x = active ? -0.9 + Math.min(1, e / 0.08) * 0.9 : -0.6;
      });
    }
  });
  const sx = t.side < 0 ? -3 : 3; // 石阶所在一侧（相对楼中心）
  return (
    <group>
      <group position={[t.x, 0, t.z]}>
        {/* 砖台：红墙、石基、檐口，正面画拱门 */}
        <mesh position-y={0.2} material={stoneM}><boxGeometry args={[6.4, 0.4, 6.4]} /></mesh>
        <mesh position-y={(H - 0.12) / 2} material={toon(PAL.wallRed)} castShadow receiveShadow><boxGeometry args={[6, H - 0.12, 6]} /></mesh>
        <mesh position-y={H - 0.05} material={stoneM} receiveShadow><boxGeometry args={[6.3, 0.1, 6.3]} /></mesh>
        <mesh position={[0, 1.35, 3.01]} material={toon('#5a3a28')}><planeGeometry args={[1.4, 2.0]} /></mesh>
        <mesh position={[0, 2.35, 3.01]} material={toon('#5a3a28')}><circleGeometry args={[0.7, 20, 0, Math.PI]} /></mesh>
        <Plaque text={isBell ? '钟楼' : '鼓楼'} position={[0, 2.95, 3.03]} scale={0.6} />
        {/* 楼阁：柱、额枋、栏杆 */}
        {[[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]].map(([dx, dz], i) => (
          <mesh key={i} position={[dx, H + 1.55, dz]} material={wood} castShadow><cylinderGeometry args={[0.16, 0.18, 3.1, 10]} /></mesh>
        ))}
        <mesh position-y={H + 3.05} material={M.teal()}><boxGeometry args={[5.6, 0.4, 5.6]} /></mesh>
        {/* 四面栏杆，靠石阶一侧在北端留口 */}
        {([['n', 0, -2.9, 5.8], ['s', 0, 2.9, 5.8]] as const).map(([k, dx, dz, len]) => (
          <group key={k} position={[dx, H, dz]}>
            <mesh position-y={0.75} material={rail}><boxGeometry args={[len, 0.08, 0.1]} /></mesh>
            {Array.from({ length: 12 }).map((_, i) => <mesh key={i} position={[-len / 2 + 0.25 + i * ((len - 0.5) / 11), 0.38, 0]} material={rail}><boxGeometry args={[0.06, 0.75, 0.06]} /></mesh>)}
          </group>
        ))}
        {[-sx, sx].map((x) => {
          const open = x === sx; // 石阶这一侧留出入口
          const z0 = open ? -1.0 + 0.1 : -2.9, z1 = 2.9, len = z1 - z0;
          return (
            <group key={x} position={[x * 0.967, H, (z0 + z1) / 2]}>
              <mesh position-y={0.75} material={rail}><boxGeometry args={[0.1, 0.08, len]} /></mesh>
              {Array.from({ length: open ? 8 : 12 }).map((_, i, arr) => <mesh key={i} position={[0, 0.38, -len / 2 + 0.2 + i * ((len - 0.4) / (arr.length - 1))]} material={rail}><boxGeometry args={[0.06, 0.75, 0.06]} /></mesh>)}
            </group>
          );
        })}
        {isBell ? (
          <>
            {/* 钟架 */}
            {[-1, 1].map((s) => <mesh key={s} position={[s * 1.1, H + 1.4, 0]} material={M.woodDark()}><boxGeometry args={[0.18, 2.8, 0.18]} /></mesh>)}
            <mesh position={[0, H + 2.75, 0]} material={M.woodDark()}><boxGeometry args={[2.5, 0.2, 0.22]} /></mesh>
            <group ref={bell} position={[0, H + 2.65, 0]}>
              <mesh position-y={-0.1} material={M.bronze()}><torusGeometry args={[0.14, 0.05, 6, 12]} /></mesh>
              <group position-y={-1.75}>
                <mesh geometry={bellGeo} material={M.bronze()} castShadow />
                {[0.35, 0.75, 1.1].map((y) => <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={toon('#6e5236')}><torusGeometry args={[0.53 - (y > 1 ? 0.06 : 0), 0.02, 4, 28]} /></mesh>)}
                {/* 撞座（莲花形） */}
                <mesh position={[0, 0.5, 0.55]} rotation-x={Math.PI / 2} material={toon('#6e5236')}><cylinderGeometry args={[0.13, 0.13, 0.04, 12]} /></mesh>
              </group>
            </group>
            {/* 撞木：两根绳吊着，朝钟的撞座 */}
            <group ref={ram} position={[0, H + 0.9, 0]}>
              <mesh position={[0, 0, 1.35]} rotation-x={Math.PI / 2} material={M.wood()} castShadow><cylinderGeometry args={[0.13, 0.13, 1.0, 12]} /></mesh>
              {[1.05, 1.65].map((z) => <mesh key={z} position={[0, 0.98, z]} material={toon('#d9c9a0')}><cylinderGeometry args={[0.012, 0.012, 1.95, 4]} /></mesh>)}
              <mesh position={[0, 0, 1.88]} material={toon('#d9c9a0')}><cylinderGeometry args={[0.012, 0.012, 0.5, 4]} /></mesh>
            </group>
            <mesh position={[0, H + 1.95, 1.35]} material={M.woodDark()}><boxGeometry args={[0.16, 0.12, 1.2]} /></mesh>
          </>
        ) : (
          <>
            {/* 鼓架与大鼓：鼓面朝南，人站在南边击鼓 */}
            {[-1, 1].map((s) => <mesh key={s} position={[s * 0.95, H + 0.65, 0]} material={M.woodDark()}><boxGeometry args={[0.14, 1.3, 0.9]} /></mesh>)}
            <mesh position={[0, H + 1.35, 0]} rotation-x={Math.PI / 2} material={toon('#b8432f')} castShadow><cylinderGeometry args={[0.82, 0.82, 0.9, 28]} /></mesh>
            {[-1, 1].map((s) => (
              <group key={s}>
                <mesh position={[0, H + 1.35, s * 0.452]} rotation-x={s > 0 ? 0 : Math.PI} material={toon('#efdcb0')}><circleGeometry args={[0.78, 28]} /></mesh>
                <mesh position={[0, H + 1.35, s * 0.44]} material={toon('#3a2a20')}><torusGeometry args={[0.8, 0.035, 6, 28]} /></mesh>
              </group>
            ))}
            {Array.from({ length: 16 }).map((_, i) => { const a = (i / 16) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 0.8, H + 1.35 + Math.sin(a) * 0.8, 0.44]} material={M.gold()}><sphereGeometry args={[0.03, 6, 4]} /></mesh>; })}
            {/* 鼓槌 */}
            {[-1, 1].map((s, i) => (
              <group key={s} ref={(g) => { if (g) sticks.current[i] = g; }} position={[s * 0.25, H + 0.95, 1.05]}>
                <mesh position={[0, 0.25, -0.2]} rotation-x={-1.1} material={M.wood()}><cylinderGeometry args={[0.025, 0.03, 0.6, 6]} /></mesh>
                <mesh position={[0, 0.38, -0.47]} material={toon('#8e2a22')}><sphereGeometry args={[0.05, 8, 6]} /></mesh>
              </group>
            ))}
          </>
        )}
        <mesh geometry={roof} position-y={H + 3.25} material={roofMat} castShadow />
      </group>
      {/* 石阶与平台 */}
      <mesh position={[(t.stairX0 + t.stairX1) / 2, (H - 0.12) / 2, (t.landingZ0 + t.landingZ1) / 2]} material={toon(PAL.wallRed)} castShadow><boxGeometry args={[t.stairX1 - t.stairX0 - 0.02, H - 0.12, t.landingZ1 - t.landingZ0 - 0.02]} /></mesh>
      {/* 平台石板：内侧让开楼台石板 0.16，免得两块同高石板重叠闪烁 */}
      <mesh position={[(t.stairX0 + t.stairX1) / 2 + (t.side < 0 ? -0.08 : 0.08), H - 0.05, (t.landingZ0 + t.landingZ1) / 2]} material={stoneM} receiveShadow><boxGeometry args={[t.stairX1 - t.stairX0 - 0.16, 0.1, t.landingZ1 - t.landingZ0]} /></mesh>
      {t.steps.map((st, i) => (
        <mesh key={i} position={[(t.stairX0 + t.stairX1) / 2, st.h / 2, (st.z0 + st.z1) / 2]} material={i % 2 ? M.stone() : M.stoneDark()} castShadow receiveShadow>
          <boxGeometry args={[t.stairX1 - t.stairX0, st.h, st.z1 - st.z0]} />
        </mesh>
      ))}
      {/* 外侧护墙：随石阶一级级降下 */}
      {t.steps.map((st, i) => (
        <mesh key={'w' + i} position={[t.side < 0 ? t.stairX0 + 0.1 : t.stairX1 - 0.1, st.h + 0.3, (st.z0 + st.z1) / 2]} material={toon(PAL.wallRed)}>
          <boxGeometry args={[0.2, 0.6, st.z1 - st.z0 + 0.01]} />
        </mesh>
      ))}
      <mesh position={[t.side < 0 ? t.stairX0 + 0.1 : t.stairX1 - 0.1, H + 0.3, (t.landingZ0 + t.landingZ1) / 2]} material={toon(PAL.wallRed)}><boxGeometry args={[0.2, 0.6, t.landingZ1 - t.landingZ0]} /></mesh>
      <mesh position={[(t.stairX0 + t.stairX1) / 2, H + 0.3, t.landingZ0 + 0.1]} material={toon(PAL.wallRed)}><boxGeometry args={[t.stairX1 - t.stairX0, 0.6, 0.2]} /></mesh>
    </group>
  );
}

/**
 * 远山：三道低矮的山脊线，越远越淡，融进天色（参考 Sansa：天空占画面大半，山只是地平线上一抹）。
 * 每道山是一圈带起伏顶边的环带，颜色每分钟按天色重算，夜里自然变暗。
 */
const RIDGES = [
  { r: 230, h: [10, 26], base: '#8c9a6a', mix: 0.35, seed: 1 },
  { r: 290, h: [16, 36], base: '#93a58e', mix: 0.55, seed: 2 },
  { r: 360, h: [22, 48], base: '#a9bcb8', mix: 0.72, seed: 3 },
];
function ridgeGeometry(r: number, h0: number, h1: number, seed: number, seg: number) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    // 几层正弦叠加成山脊，首尾相接
    const n = 0.5 + 0.28 * Math.sin(a * 3 + seed) + 0.14 * Math.sin(a * 7 + seed * 2.3) + 0.08 * Math.sin(a * 17 + seed * 5.1);
    const top = h0 + (h1 - h0) * Math.max(0, Math.min(1, n));
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    pos.push(x, -4, z, x, top, z);
    if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
function Hills({ lowDetail }: { lowDetail: boolean }) {
  const layers = useMemo(() => RIDGES.map((L) => ({
    ...L,
    geo: ridgeGeometry(L.r, L.h[0], L.h[1], L.seed, lowDetail ? 90 : 180),
    mat: new THREE.MeshBasicMaterial({ color: L.base, side: THREE.DoubleSide, fog: false }),
  })), [lowDetail]);
  const tmp = useMemo(() => new THREE.Color(), []);
  const last = useRef(-1);
  useFrame(({ scene, clock }) => {
    const sky = scene.userData.sky as { top: THREE.Color; bottom: THREE.Color } | undefined;
    if (!sky || clock.elapsedTime - last.current < 2) return;
    last.current = clock.elapsedTime;
    const day = THREE.MathUtils.clamp((sky.bottom.r + sky.bottom.g + sky.bottom.b) / 2.6, 0.15, 1);
    for (const L of layers) {
      tmp.set(L.base).multiplyScalar(0.35 + 0.65 * day).lerp(sky.bottom, L.mix);
      L.mat.color.copy(tmp);
    }
  });
  return <group position-z={-10}>{layers.map((L, i) => <mesh key={i} geometry={L.geo} material={L.mat} renderOrder={-1} />)}</group>;
}

/** 夜里的星星：天黑才看得见 */
function Stars() {
  const geo = useMemo(() => {
    const n = 500, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, y = 0.12 + Math.random() * 0.88, r = Math.sqrt(1 - y * y);
      p[i * 3] = Math.cos(a) * r * 400; p[i * 3 + 1] = y * 400; p[i * 3 + 2] = Math.sin(a) * r * 400;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return g;
  }, []);
  const mat = useMemo(() => new THREE.PointsMaterial({ color: '#fff8e6', size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }), []);
  const ref = useRef<THREE.Points>(null);
  useFrame(({ scene, camera }) => {
    const sky = scene.userData.sky as { top: THREE.Color } | undefined;
    if (sky) mat.opacity = THREE.MathUtils.clamp(1 - (sky.top.r + sky.top.g + sky.top.b) * 1.6, 0, 0.9);
    ref.current?.position.copy(camera.position);
  });
  return <points ref={ref} geometry={geo} material={mat} renderOrder={-1} />;
}

/** 明月：天黑后挂在大殿东北方的天上，带一圈柔光；黄昏时淡淡一轮 */
function Moon() {
  const { disc, glow } = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(118, 112, 10, 128, 128, 120);
    gr.addColorStop(0, '#fffdf2'); gr.addColorStop(0.75, '#f6efd6'); gr.addColorStop(1, '#e9dfbf');
    x.fillStyle = gr; x.beginPath(); x.arc(128, 128, 120, 0, Math.PI * 2); x.fill();
    // 月面的淡色斑影
    x.fillStyle = 'rgba(190,180,150,0.28)';
    [[95, 90, 28], [150, 80, 18], [160, 140, 34], [100, 160, 22], [130, 120, 12], [190, 110, 14]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fill(); });
    const disc = new THREE.CanvasTexture(c); disc.colorSpace = THREE.SRGBColorSpace;
    const c2 = document.createElement('canvas'); c2.width = c2.height = 128; const y = c2.getContext('2d')!;
    const g2 = y.createRadialGradient(64, 64, 8, 64, 64, 64);
    g2.addColorStop(0, 'rgba(255,248,220,0.55)'); g2.addColorStop(0.35, 'rgba(255,244,210,0.18)'); g2.addColorStop(1, 'rgba(255,240,200,0)');
    y.fillStyle = g2; y.fillRect(0, 0, 128, 128);
    const glow = new THREE.CanvasTexture(c2); glow.colorSpace = THREE.SRGBColorSpace;
    return { disc, glow };
  }, []);
  const mDisc = useMemo(() => new THREE.SpriteMaterial({ map: disc, transparent: true, depthWrite: false, fog: false, toneMapped: false }), [disc]);
  const mGlow = useMemo(() => new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending }), [glow]);
  const g = useRef<THREE.Group>(null);
  useFrame(({ scene, camera }) => {
    const sky = scene.userData.sky as { day?: number } | undefined;
    const day = sky?.day ?? 1;
    const a = THREE.MathUtils.clamp(1 - day * 1.5, 0, 1);
    mDisc.opacity = a; mGlow.opacity = a;
    if (g.current) { g.current.visible = a > 0.01; g.current.position.copy(camera.position); }
  });
  // 方向：东北，仰角约 32°
  const dir = new THREE.Vector3(0.45, 0.53, -0.72).normalize().multiplyScalar(380);
  return (
    <group ref={g} renderOrder={-1}>
      <sprite material={mGlow} position={dir} scale={[120, 120, 1]} renderOrder={-1} />
      <sprite material={mDisc} position={dir} scale={[30, 30, 1]} renderOrder={-1} />
    </group>
  );
}

/** 云：柔和的白色云团贴图，慢慢飘；白天亮，夜里几乎看不见 */
function Clouds() {
  const g = useRef<THREE.Group>(null);
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d')!;
    const puff = (cx: number, cy: number, r: number, a: number) => { const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
    [[70, 76, 46, 0.9], [118, 60, 56, 0.95], [168, 72, 48, 0.9], [200, 84, 34, 0.8], [40, 86, 30, 0.7], [128, 88, 60, 0.6]].forEach(([a, b, r, o]) => puff(a, b, r, o));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const clouds = useMemo(() => Array.from({ length: 16 }, (_, i) => {
    const k = Math.abs(Math.sin(i * 91.7));
    return { a: (i / 16) * Math.PI * 2 + k, r: 150 + k * 140, y: 55 + (i % 5) * 12, s: 40 + k * 50 };
  }), []);
  const mats = useMemo(() => clouds.map(() => new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.9 })), [clouds, tex]);
  useFrame(({ scene }, dt) => {
    if (g.current) g.current.rotation.y += dt * 0.003;
    const sky = scene.userData.sky as { bottom: THREE.Color } | undefined;
    if (sky) { const day = THREE.MathUtils.clamp((sky.bottom.r + sky.bottom.g + sky.bottom.b) / 2.6, 0, 1); for (const m of mats) { m.opacity = 0.03 + 0.87 * day * day; m.color.setScalar(0.55 + 0.45 * day); } }
  });
  return (
    <group ref={g}>
      {clouds.map((c, i) => (
        <sprite key={i} material={mats[i]} position={[Math.sin(c.a) * c.r, c.y, Math.cos(c.a) * c.r]} scale={[c.s, c.s * 0.45, 1]} />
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

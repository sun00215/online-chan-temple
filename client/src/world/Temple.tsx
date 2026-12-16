import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BUILDINGS, wallPieces, doorBox, HALL, CHANTANG, COURTYARD, type BuildingSpec } from './plan';
import { LAYOUT } from '../../../shared/layout';
import { hipRoof, tileTexture, latticeTexture, stoneTexture, seatedFigureGeometry, lotusGeometry } from './geom';

const GOLD = new THREE.MeshStandardMaterial({ color: '#d4a640', metalness: 0.6, roughness: 0.35 });
const BRONZE = new THREE.MeshStandardMaterial({ color: '#6a5232', metalness: 0.5, roughness: 0.5 });
const RED = new THREE.MeshStandardMaterial({ color: '#9e2b22', roughness: 0.7 });
const WOOD = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.85 });
const DARKWOOD = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.85 });
const STONE = new THREE.MeshStandardMaterial({ color: '#9a9a94', roughness: 0.95 });
const TEAL = new THREE.MeshStandardMaterial({ color: '#2f6a66', roughness: 0.8 });
const CUSHION = new THREE.MeshStandardMaterial({ color: '#c08a2c', roughness: 0.9 });
const DARK_CUSHION = new THREE.MeshStandardMaterial({ color: '#2d2a28', roughness: 0.95 });

export function Temple({ lowDetail }: { lowDetail: boolean }) {
  return (
    <group>
      <Ground />
      <PerimeterWall />
      {BUILDINGS.map((b) => <Building key={b.id} b={b} />)}
      <HallInterior lowDetail={lowDetail} />
      <ChantangInterior />
      <TianwangInterior />
      <Courtyard lowDetail={lowDetail} />
      <BellDrumTower x={COURTYARD.bell.x} z={COURTYARD.bell.z} kind="bell" />
      <BellDrumTower x={COURTYARD.drum.x} z={COURTYARD.drum.z} kind="drum" />
      {!lowDetail && <Mountains />}
    </group>
  );
}

function Ground() {
  const stone = useMemo(() => { const t = stoneTexture(); t.repeat.set(30, 36); return t; }, []);
  const w = LAYOUT.wall;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color="#5d6b48" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(w.x0 + w.x1) / 2, 0, (w.z0 + w.z1) / 2]} receiveShadow>
        <planeGeometry args={[w.x1 - w.x0, w.z1 - w.z0]} />
        <meshStandardMaterial map={stone} roughness={0.95} />
      </mesh>
      {/* 中轴甬道 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 6]} receiveShadow>
        <planeGeometry args={[4, 80]} />
        <meshStandardMaterial color="#b3b1a8" roughness={0.9} />
      </mesh>
      {/* 通往禅堂的东侧小径 */}
      <mesh rotation-x={-Math.PI / 2} position={[11, 0.012, -6]} receiveShadow>
        <planeGeometry args={[22, 2.4]} />
        <meshStandardMaterial color="#b3b1a8" roughness={0.9} />
      </mesh>
      {/* 山门外的山道 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 56]} receiveShadow>
        <planeGeometry args={[6, 16]} />
        <meshStandardMaterial color="#8f8a7c" roughness={1} />
      </mesh>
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
            <mesh position-y={H / 2} castShadow receiveShadow>
              <boxGeometry args={[0.6, H, len]} />
              <meshStandardMaterial color="#d3a24a" roughness={0.9} />
            </mesh>
            <mesh position-y={H + 0.15}>
              <boxGeometry args={[1.1, 0.3, len + 0.4]} />
              <meshStandardMaterial color="#4a4f55" roughness={0.8} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Plaque({ text, position, rotationY = 0, scale = 1 }: { text: string; position: [number, number, number]; rotationY?: number; scale?: number }) {
  const tex = useMemo(() => {
    const vertical = false;
    const c = document.createElement('canvas');
    c.width = 256 * Math.max(2, text.length) / 2; c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#1e2a44'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#c9a04a'; g.lineWidth = 8; g.strokeRect(6, 6, c.width - 12, c.height - 12);
    g.fillStyle = '#e2bd5c';
    g.font = 'bold 76px "Noto Serif SC","Songti SC","STSong","SimSun",serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2 + 4);
    void vertical;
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
  const roofTex = useMemo(() => { const t = tileTexture(b.roofColor); return t; }, [b.roofColor]);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.7, side: THREE.DoubleSide, metalness: b.roof === 'double' ? 0.25 : 0 }), [roofTex, b.roof]);
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: b.wallColor, roughness: 0.85 }), [b.wallColor]);
  const lattice = useMemo(() => latticeTexture(b.id === 'chantang' ? '#5a412b' : '#7a2219'), [b.id]);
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
      {/* 台基 */}
      <mesh position={[b.cx, b.platformH / 2, b.cz]} receiveShadow castShadow material={STONE}>
        <boxGeometry args={[b.w + 2.4, b.platformH, b.d + 2.4]} />
      </mesh>
      {/* 室内地面 */}
      {b.interior && (
        <mesh rotation-x={-Math.PI / 2} position={[b.cx, b.platformH + 0.01, b.cz]} receiveShadow>
          <planeGeometry args={[b.w, b.d]} />
          <meshStandardMaterial color={b.id === 'chantang' ? '#6b5038' : '#5a4a3c'} roughness={0.9} />
        </mesh>
      )}
      {/* 墙身：有门的一面用格扇 */}
      {b.interior ? pieces.map((p, i) => {
        const w = p.box.x1 - p.box.x0, d = p.box.z1 - p.box.z0;
        const facade = doorSides.has(p.side);
        let mat: THREE.Material = wallMat;
        if (facade) { const t = lattice.clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(w, d) / 1.3, 1); t.needsUpdate = true;
          mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }); }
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
      {/* 门：开着的门洞上加门楣和门槛；关着的门画成格扇门 */}
      {b.doors.map((d, i) => {
        const db = doorBox(b, d);
        const cx = (db.x0 + db.x1) / 2, cz = (db.z0 + db.z1) / 2;
        const horizontal = d.side === 'n' || d.side === 's';
        const doorH = Math.min(3.2, b.wallH - 0.6);
        if (d.closed) {
          const t = latticeTexture(b.id === 'chantang' ? '#5a412b' : '#8a261c');
          const off = 0.22;
          return (
            <mesh key={i} position={[cx + (horizontal ? 0 : db.nx * off), b.platformH + doorH / 2, cz + (horizontal ? db.nz * off : 0)]}
              rotation-y={horizontal ? (db.nz > 0 ? 0 : Math.PI) : (db.nx > 0 ? Math.PI / 2 : -Math.PI / 2)}>
              <planeGeometry args={[d.width, doorH]} />
              <meshStandardMaterial map={t} roughness={0.8} />
            </mesh>
          );
        }
        const lw = horizontal ? d.width : 0.42, ld = horizontal ? 0.42 : d.width;
        return (
          <group key={i}>
            <mesh position={[cx, b.platformH + doorH + (b.wallH - doorH) / 2, cz]} material={wallMat}>
              <boxGeometry args={[lw, b.wallH - doorH, ld]} />
            </mesh>
            {/* 门槛：人物会自动跨过，不能站在上面 */}
            <mesh position={[cx, b.platformH + 0.09, cz]} material={DARKWOOD}>
              <boxGeometry args={[lw, 0.18, ld]} />
            </mesh>
          </group>
        );
      })}
      {/* 檐柱 */}
      {columns.map(([x, z], i) => (
        <mesh key={i} position={[x, b.platformH + b.wallH / 2, z]} material={RED} castShadow>
          <cylinderGeometry args={[0.2, 0.22, b.wallH, 10]} />
        </mesh>
      ))}
      {/* 檐下彩绘梁枋 */}
      {b.painted && (
        <mesh position={[b.cx, top - 0.35, b.cz]} material={TEAL}>
          <boxGeometry args={[b.w + 1.8, 0.7, b.d + 1.8]} />
        </mesh>
      )}
      {/* 天花，免得在殿内看到屋顶背面 */}
      {b.interior && (
        <mesh rotation-x={Math.PI / 2} position={[b.cx, top - 0.05, b.cz]}>
          <planeGeometry args={[b.w, b.d]} />
          <meshStandardMaterial color={b.id === 'chantang' ? '#3d2e22' : '#3b2a22'} />
        </mesh>
      )}
      <Roof b={b} top={top} mat={roofMat} />
      {b.interior && <Plaque text={b.name === '山门' ? '云上禅寺' : b.name} position={plaquePos.p} rotationY={plaquePos.r} scale={b.id === 'hall' ? 1.3 : 1} />}
    </group>
  );
}

function Roof({ b, top, mat }: { b: BuildingSpec; top: number; mat: THREE.Material }) {
  const geos = useMemo(() => {
    if (b.roof === 'double') {
      return {
        lower: hipRoof(b.w + 3.4, b.d + 3.4, b.d * 0.2, 0.7),
        upper: hipRoof(b.w - 1, b.d - 1, (b.d - 4) * 0.42, 0.8),
        upperBox: [b.w - 4, 2.4, b.d - 4] as [number, number, number],
      };
    }
    return { lower: hipRoof(b.w + 2.8, b.d + 2.8, b.d * 0.36, 0.6) };
  }, [b]);
  const ridgeLen = Math.max(0.5, b.w - b.d);
  if (geos.upper) {
    const upperBase = top + 2.2;
    const h = (b.d - 4) * 0.42;
    return (
      <group>
        <mesh geometry={geos.lower} position={[b.cx, top, b.cz]} material={mat} castShadow />
        <mesh position={[b.cx, top + 1.1, b.cz]}>
          <boxGeometry args={geos.upperBox} />
          <meshStandardMaterial color="#8e2a22" />
        </mesh>
        <mesh position={[b.cx, top + 1.6, b.cz]} material={TEAL}>
          <boxGeometry args={[geos.upperBox[0] + 0.3, 0.6, geos.upperBox[2] + 0.3]} />
        </mesh>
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
      <mesh><boxGeometry args={[len + 0.4, 0.4, 0.4]} /><meshStandardMaterial color="#35383c" /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (len / 2 + 0.3), 0.35, 0]}><boxGeometry args={[0.35, 1, 0.5]} /><meshStandardMaterial color="#35383c" /></mesh>
      ))}
    </group>
  );
}

/** 坐像（占位模型）。正式版需请美术按造像规范制作，并请法师审定。 */
export function SeatedFigure({ scale = 1, material = GOLD, halo = false, position = [0, 0, 0] as [number, number, number], rotationY = 0 }:
  { scale?: number; material?: THREE.Material; halo?: boolean; position?: [number, number, number]; rotationY?: number }) {
  const body = useMemo(() => seatedFigureGeometry(), []);
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      {/* 跏趺坐的双腿 */}
      <mesh position={[0, 0.2, 0.12]} scale={[1, 0.36, 0.72]} material={material} castShadow><sphereGeometry args={[0.85, 28, 16]} /></mesh>
      {/* 身躯 */}
      <mesh geometry={body} position-y={0.25} material={material} castShadow />
      {/* 双臂垂于身侧，双手结定印于腹前 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.5, 0.82, 0.1]} rotation={[0.35, 0, s * 0.22]} material={material}><capsuleGeometry args={[0.12, 0.5, 6, 12]} /></mesh>
      ))}
      <mesh position={[0, 0.5, 0.45]} scale={[1, 0.5, 0.7]} material={material}><sphereGeometry args={[0.24, 16, 10]} /></mesh>
      {/* 头、肉髻、双耳 */}
      <mesh position={[0, 1.62, 0.02]} material={material}><sphereGeometry args={[0.27, 28, 20]} /></mesh>
      <mesh position={[0, 1.9, 0.0]} material={material}><sphereGeometry args={[0.13, 16, 12]} /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.26, 1.55, 0]} scale={[0.35, 1, 0.6]} material={material}><sphereGeometry args={[0.12, 10, 8]} /></mesh>
      ))}
      {halo && (
        <mesh position={[0, 1.6, -0.4]}>
          <ringGeometry args={[0.45, 0.56, 48]} />
          <meshStandardMaterial color="#e0b850" metalness={0.6} roughness={0.3} side={THREE.DoubleSide} />
        </mesh>
      )}
      {halo && (
        <mesh position={[0, 1.15, -0.45]}>
          <circleGeometry args={[1.2, 48]} />
          <meshStandardMaterial color="#8a5a22" metalness={0.4} roughness={0.5} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

function Candle({ x, y, z }: { x: number; y: number; z: number }) {
  const flame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (flame.current) flame.current.scale.y = 1 + Math.sin(clock.elapsedTime * 13 + x * 7) * 0.12; });
  return (
    <group position={[x, y, z]}>
      <mesh position-y={0.2}><cylinderGeometry args={[0.05, 0.05, 0.4, 8]} /><meshStandardMaterial color="#c3332a" /></mesh>
      <mesh ref={flame} position-y={0.46}><coneGeometry args={[0.035, 0.12, 8]} /><meshBasicMaterial color="#ffcf6a" toneMapped={false} /></mesh>
    </group>
  );
}

function Cushion({ x, y, z, mat = CUSHION, r = 0.4 }: { x: number; y: number; z: number; mat?: THREE.Material; r?: number }) {
  return <mesh position={[x, y + 0.08, z]} material={mat} receiveShadow><cylinderGeometry args={[r, r, 0.16, 16]} /></mesh>;
}

function HallInterior({ lowDetail }: { lowDetail: boolean }) {
  const H = LAYOUT.hall; const y = 1.0;
  const lotus = useMemo(() => lotusGeometry(1.5), []);
  return (
    <group>
      {/* 须弥座 + 莲台 + 主尊（单尊释迦，占位） */}
      <mesh position={[HALL.buddha.x, y + 0.6, HALL.buddha.z]} material={RED}><boxGeometry args={[4.4, 1.2, 3.4]} /></mesh>
      <mesh geometry={lotus} position={[HALL.buddha.x, y + 1.2, HALL.buddha.z]} material={GOLD} />
      <SeatedFigure scale={2.1} halo position={[HALL.buddha.x, y + 1.8, HALL.buddha.z]} />
      {/* 供桌 */}
      <mesh position={[HALL.altar.x, y + 0.5, HALL.altar.z]} material={RED}><boxGeometry args={[4.6, 1, 1]} /></mesh>
      <mesh position={[HALL.altar.x, y + 1.01, HALL.altar.z]}><boxGeometry args={[4.8, 0.04, 1.1]} /><meshStandardMaterial color="#d8c07a" /></mesh>
      <Candle x={HALL.altar.x - 1.8} y={y + 1.03} z={HALL.altar.z} />
      <Candle x={HALL.altar.x + 1.8} y={y + 1.03} z={HALL.altar.z} />
      <mesh position={[HALL.altar.x, y + 1.2, HALL.altar.z]} material={BRONZE}><cylinderGeometry args={[0.28, 0.2, 0.35, 16]} /></mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[HALL.altar.x + s * 0.9, y + 1.15, HALL.altar.z]}><sphereGeometry args={[0.18, 12, 8]} /><meshStandardMaterial color={s < 0 ? '#e07b39' : '#d8a33a'} /></mesh>
      ))}
      <pointLight position={[HALL.altar.x, y + 2.5, HALL.altar.z + 1.5]} intensity={30} distance={16} decay={1.3} color="#ffc27a" />
      <pointLight position={[H.cx, y + 5.5, H.cz + 4]} intensity={25} distance={24} decay={1.2} color="#ffd9a8" />
      {/* 主拜垫（住持）与信众拜垫 */}
      <Cushion x={HALL.mainCushion.x} y={y} z={HALL.mainCushion.z} r={0.55} mat={new THREE.MeshStandardMaterial({ color: '#a8321f' })} />
      {HALL.cushions.map((c, i) => <Cushion key={i} x={c.x} y={y} z={c.z} />)}
      {/* 十八罗汉（占位） */}
      {!lowDetail && HALL.arhats.map((a, i) => (
        <group key={i}>
          <mesh position={[a.x, y + 0.4, a.z]} material={DARKWOOD}><boxGeometry args={[1.2, 0.8, 1.2]} /></mesh>
          <SeatedFigure scale={0.5} material={BRONZE} position={[a.x, y + 0.8, a.z]} rotationY={a.ry} />
        </group>
      ))}
      {/* 殿内法器：大磬、木鱼（不可交互） */}
      <mesh position={[H.cx - 3.2, y + 0.45, HALL.altar.z + 0.6]} material={DARKWOOD}><cylinderGeometry args={[0.3, 0.3, 0.9, 12]} /></mesh>
      <mesh position={[H.cx - 3.2, y + 1.05, HALL.altar.z + 0.6]} material={BRONZE}><sphereGeometry args={[0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <mesh position={[H.cx + 3.2, y + 0.45, HALL.altar.z + 0.6]} material={DARKWOOD}><cylinderGeometry args={[0.3, 0.3, 0.9, 12]} /></mesh>
      <mesh position={[H.cx + 3.2, y + 1.05, HALL.altar.z + 0.6]} scale={[1, 0.8, 1.1]}><sphereGeometry args={[0.35, 16, 12]} /><meshStandardMaterial color="#8a3a22" /></mesh>
    </group>
  );
}

function ChantangInterior() {
  const C = LAYOUT.chantang; const y = 0.5;
  return (
    <group>
      {/* 长单 */}
      {CHANTANG.benches.map((b, i) => (
        <mesh key={i} position={[(b.x0 + b.x1) / 2, y + b.h / 2, (b.z0 + b.z1) / 2]} material={WOOD} receiveShadow>
          <boxGeometry args={[b.x1 - b.x0, b.h, b.z1 - b.z0]} />
        </mesh>
      ))}
      {CHANTANG.seats.map(([x, z], i) => <Cushion key={i} x={x} y={y + 0.45} z={z} mat={DARK_CUSHION} r={0.36} />)}
      {/* 圣僧龛（占位）：东墙正中，面朝西 */}
      <mesh position={[CHANTANG.shrine.x, y + 0.5, CHANTANG.shrine.z]} material={DARKWOOD}><boxGeometry args={[1.2, 1, 2.2]} /></mesh>
      <SeatedFigure scale={0.62} material={new THREE.MeshStandardMaterial({ color: '#8c7650', metalness: 0.3, roughness: 0.6 })}
        position={[CHANTANG.shrine.x + 0.1, y + 1.0, CHANTANG.shrine.z]} rotationY={-Math.PI / 2} />
      <mesh position={[CHANTANG.shrine.x - 0.9, y + 0.45, CHANTANG.shrine.z]} material={DARKWOOD}><boxGeometry args={[0.6, 0.9, 1.2]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 0.9, y + 1.0, CHANTANG.shrine.z]} material={BRONZE}><cylinderGeometry args={[0.16, 0.12, 0.2, 12]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 0.9, y + 1.25, CHANTANG.shrine.z]}><cylinderGeometry args={[0.01, 0.01, 0.35, 4]} /><meshBasicMaterial color="#d24a2a" /></mesh>
      {/* 香板（只作声音信号，不做任何打人动画）与引磬 */}
      <mesh position={[CHANTANG.shrine.x - 0.4, y + 1.0, CHANTANG.shrine.z + 1.6]} rotation-z={0.15} material={WOOD}><boxGeometry args={[0.08, 1.6, 0.14]} /></mesh>
      <mesh position={[CHANTANG.shrine.x - 0.4, y + 1.0, CHANTANG.shrine.z - 1.6]} material={BRONZE}><cylinderGeometry args={[0.08, 0.06, 0.12, 12]} /></mesh>
      <pointLight position={[C.cx - 1, y + 4, C.cz]} intensity={16} distance={20} decay={1.1} color="#ffdcb0" />
      <pointLight position={[CHANTANG.shrine.x - 1.2, y + 2, CHANTANG.shrine.z]} intensity={6} distance={7} decay={1.3} color="#ffb070" />
    </group>
  );
}

function TianwangInterior() {
  const T = LAYOUT.tianwang; const y = 0.6;
  return (
    <group>
      <mesh position={[T.cx, y + 0.5, T.cz]} material={RED}><boxGeometry args={[3, 1, 2]} /></mesh>
      {/* 弥勒（占位），面朝山门 */}
      <SeatedFigure scale={1.1} position={[T.cx, y + 1, T.cz]} />
      <pointLight position={[T.cx, y + 3, T.cz + 2]} intensity={14} distance={12} decay={1.3} color="#ffd2a0" />
    </group>
  );
}

function Tree({ x, z, kind }: { x: number; z: number; kind: 'bai' | 'yinxing' }) {
  const seed = Math.abs(Math.sin(x * 12.9898 + z * 78.233)) ;
  const h = kind === 'bai' ? 7 + seed * 3 : 6 + seed * 2;
  const leaf = useMemo(() => new THREE.MeshStandardMaterial({ color: kind === 'bai' ? '#2f4a2e' : '#7f9a3a', roughness: 1, flatShading: true }), [kind]);
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={h * 0.3} castShadow><cylinderGeometry args={[0.22, 0.4, h * 0.6, 8]} /><meshStandardMaterial color="#4b3a2c" /></mesh>
      {(kind === 'bai' ? [[0, 0.55, 1.8], [0.4, 0.72, 1.5], [-0.3, 0.86, 1.2], [0, 1, 0.8]] : [[0, 0.65, 2.2], [0.8, 0.8, 1.5], [-0.7, 0.85, 1.4]]).map(([dx, fy, r], i) => (
        <mesh key={i} position={[dx, h * fy, (i % 2 ? 0.3 : -0.2)]} material={leaf} castShadow>
          <icosahedronGeometry args={[r, 0]} />
        </mesh>
      ))}
    </group>
  );
}

function Courtyard({ lowDetail }: { lowDetail: boolean }) {
  const smoke = useRef<THREE.Points>(null);
  const smokeGeo = useMemo(() => {
    const n = 40; const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 0.3; p[i * 3 + 1] = Math.random() * 3; p[i * 3 + 2] = (Math.random() - 0.5) * 0.3; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return g;
  }, []);
  useFrame((_, dt) => {
    const a = smokeGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) + dt * 0.35; let x = a.getX(i) + Math.sin(y * 2 + i) * dt * 0.08;
      if (y > 3.2) { y = 0; x = (Math.random() - 0.5) * 0.2; }
      a.setXYZ(i, x, y, a.getZ(i));
    }
    a.needsUpdate = true;
  });
  const puff = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d')!; const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }, []);
  const B = COURTYARD.burner;
  const pond = COURTYARD.pond;
  return (
    <group>
      {/* 香炉（鼎） */}
      <group position={[B.x, 0, B.z]}>
        <mesh position-y={0.25} material={STONE}><boxGeometry args={[2.2, 0.5, 2.2]} /></mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[Math.cos((i * 2 * Math.PI) / 3) * 0.55, 0.75, Math.sin((i * 2 * Math.PI) / 3) * 0.55]} material={BRONZE}><cylinderGeometry args={[0.08, 0.1, 0.5, 8]} /></mesh>
        ))}
        <mesh position-y={1.3} material={BRONZE}><cylinderGeometry args={[0.8, 0.65, 0.8, 20]} /></mesh>
        <mesh position-y={1.72} rotation-x={Math.PI / 2} material={BRONZE}><torusGeometry args={[0.8, 0.07, 6, 24]} /></mesh>
        <points ref={smoke} geometry={smokeGeo} position-y={1.75}>
          <pointsMaterial map={puff} color="#e0ddd6" size={0.6} transparent opacity={0.22} depthWrite={false} />
        </points>
      </group>
      {COURTYARD.trees.slice(0, lowDetail ? 8 : undefined).map((t, i) => <Tree key={i} {...t} />)}
      {/* 放生池 */}
      <mesh position={[(pond.x0 + pond.x1) / 2, 0.15, (pond.z0 + pond.z1) / 2]} material={STONE}><boxGeometry args={[pond.x1 - pond.x0 + 0.6, 0.3, pond.z1 - pond.z0 + 0.6]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(pond.x0 + pond.x1) / 2, 0.31, (pond.z0 + pond.z1) / 2]}>
        <planeGeometry args={[pond.x1 - pond.x0, pond.z1 - pond.z0]} />
        <meshStandardMaterial color="#2d4f4c" roughness={0.15} metalness={0.3} />
      </mesh>
      {[[-2.5, 0.4], [-1, -0.8], [1.5, 0.6], [2.8, -0.5], [0.2, 0.9]].map(([dx, dz], i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[dx, 0.33, 38 + dz]}><circleGeometry args={[0.35, 12]} /><meshStandardMaterial color="#4f7a3a" /></mesh>
      ))}
    </group>
  );
}

function BellDrumTower({ x, z, kind }: { x: number; z: number; kind: 'bell' | 'drum' }) {
  const roof = useMemo(() => hipRoof(7.4, 7.4, 2.4, 0.6), []);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ map: tileTexture('#4a4f55'), roughness: 0.7, side: THREE.DoubleSide }), []);
  const bell = useMemo(() => new THREE.LatheGeometry([[0, 1.3], [0.35, 1.25], [0.5, 0.9], [0.55, 0.3], [0.7, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 20), []);
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={1.6} material={new THREE.MeshStandardMaterial({ color: '#d3a24a', roughness: 0.9 })} castShadow><boxGeometry args={[6, 3.2, 6]} /></mesh>
      <mesh position-y={3.3} material={STONE}><boxGeometry args={[6.4, 0.2, 6.4]} /></mesh>
      {[[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]].map(([dx, dz], i) => (
        <mesh key={i} position={[dx, 4.9, dz]} material={RED}><cylinderGeometry args={[0.16, 0.18, 3.2, 8]} /></mesh>
      ))}
      {kind === 'bell'
        ? <mesh geometry={bell} position-y={4.2} material={BRONZE} />
        : <mesh position-y={4.8} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.8, 0.8, 0.9, 20]} /><meshStandardMaterial color="#8a2a20" /></mesh>}
      <mesh geometry={roof} position-y={6.5} material={roofMat} castShadow />
      <Plaque text={kind === 'bell' ? '钟楼' : '鼓楼'} position={[0, 2.4, 3.02]} scale={0.8} />
    </group>
  );
}

function Mountains() {
  const ms = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + 0.3;
    const r = 170 + (i % 3) * 30;
    return { x: Math.sin(a) * r, z: Math.cos(a) * r - 20, h: 40 + ((i * 37) % 50), w: 60 + ((i * 23) % 40) };
  }), []);
  return (
    <group>
      {ms.map((m, i) => (
        <mesh key={i} position={[m.x, m.h / 2 - 2, m.z]}>
          <coneGeometry args={[m.w, m.h, 6]} />
          <meshStandardMaterial color="#4c5a50" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

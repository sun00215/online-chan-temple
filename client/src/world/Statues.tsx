// 天王殿与禅堂的造像：卡通化，但按汉传寺院常见规制做出各自的标志特征。
// 天王殿：布袋弥勒（坐南朝山门，袒胸大肚、笑口、持布袋念珠）；韦驮（与弥勒背靠背，面朝大殿，
// 披甲戴盔、合掌、降魔杵横担在两臂上）；四大天王分坐东西两侧：
//   东：持国（白面、琵琶）、增长（青面、宝剑）；西：广目（红面、龙与宝珠）、多闻（绿面、宝伞）。
// 禅堂：圣僧（憍陈如尊者相），老比丘结跏趺坐、禅定印，披田相袈裟，长眉垂耳，坐于佛龛之中。
// 坐标约定：每尊像 y=0 为所立/所坐台面，正面朝 +z；由调用方旋转。
import { useMemo } from 'react';
import * as THREE from 'three';
import { toon, PAL } from './materials';
import { Limb, SumeruPedestal } from './Buddha';

type V3 = [number, number, number];
const GOLD = () => toon(PAL.gold, { emissive: '#3a2400' });
const GOLD_DEEP = () => toon(PAL.goldDeep, { emissive: '#2a1600' });
const INK = () => toon('#2a1c12');
const DS = THREE.DoubleSide;

function lathe(pts: number[][], seg = 28) {
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

/** 一段管子（飘带、龙身、念珠串） */
function Tube({ pts, r, material, closed = false }: { pts: V3[]; r: number; material: THREE.Material; closed?: boolean }) {
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), Math.max(16, pts.length * 8), r, 8, closed), [pts, r, closed]);
  return <mesh geometry={geo} material={material} castShadow />;
}

// ---------------------------------------------------------------- 布袋弥勒
export function Maitreya({ position, rotationY = 0, scale = 1 }: { position: V3; rotationY?: number; scale?: number }) {
  const skin = GOLD(), robe = toon('#c4552f'), robeIn = toon('#e08a3a'), edge = GOLD_DEEP(), ink = INK();
  const sack = toon('#eadcb8'), beads = toon('#6b3a22'), mouth = toon('#8a2a1e'), cheek = toon('#f0c060', { emissive: '#3a1a00' });
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      {/* 坐垫 */}
      <mesh position-y={0.08} material={toon('#b8432f')}><cylinderGeometry args={[0.95, 1.0, 0.16, 28]} /></mesh>
      {/* 下裙与双腿：左腿盘放，右膝竖起（游戏坐） */}
      <mesh position={[0, 0.3, 0.15]} scale={[1.15, 0.36, 0.85]} material={robeIn} castShadow><sphereGeometry args={[0.75, 24, 14]} /></mesh>
      <Limb a={[0.4, 0.32, 0.05]} b={[0.62, 0.3, 0.6]} r={0.2} material={robeIn} />
      <Limb a={[0.62, 0.3, 0.6]} b={[-0.15, 0.27, 0.72]} r={0.17} material={robeIn} />
      <Limb a={[-0.38, 0.38, 0.1]} b={[-0.55, 0.92, 0.55]} r={0.21} material={robeIn} />
      <Limb a={[-0.55, 0.92, 0.55]} b={[-0.5, 0.24, 0.78]} r={0.17} material={robeIn} />
      {/* 赤脚 */}
      <mesh position={[-0.48, 0.16, 0.9]} scale={[0.75, 0.5, 1.2]} material={skin}><sphereGeometry args={[0.14, 12, 8]} /></mesh>
      <mesh position={[-0.2, 0.26, 0.82]} rotation-y={-1.2} scale={[0.75, 0.5, 1.2]} material={skin}><sphereGeometry args={[0.13, 12, 8]} /></mesh>
      {/* 大肚与胸（袒露） */}
      <mesh position={[0, 0.82, 0.2]} scale={[1.05, 0.95, 1.0]} material={skin} castShadow><sphereGeometry args={[0.62, 32, 20]} /></mesh>
      <mesh position={[0, 0.82, 0.81]} rotation-x={0.15} material={ink}><torusGeometry args={[0.035, 0.012, 6, 12]} /></mesh>
      <mesh position={[0, 1.36, 0.02]} scale={[1.15, 0.85, 0.85]} material={skin}><sphereGeometry args={[0.48, 28, 18]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.22, 1.3, 0.36]} scale={[1, 0.8, 0.6]} material={skin}><sphereGeometry args={[0.17, 14, 10]} /></mesh>)}
      {/* 敞开的僧袍：从背后包到两侧，前襟大开 */}
      <mesh position={[0, 1.0, 0]} material={toon('#c4552f', { side: DS })}>
        <cylinderGeometry args={[0.6, 0.86, 1.15, 32, 1, true, 1.05, Math.PI * 2 - 2.1]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Limb a={[s * 0.34, 1.66, 0.22]} b={[s * 0.74, 0.62, 0.42]} r={0.07} material={edge} />
          <mesh position={[s * 0.5, 1.62, -0.02]} material={robe}><sphereGeometry args={[0.24, 16, 12]} /></mesh>
        </group>
      ))}
      {/* 右手：搭在竖起的右膝上，挂一串念珠 */}
      <Limb a={[-0.6, 1.55, 0]} b={[-0.82, 1.1, 0.3]} r={0.15} material={robe} />
      <Limb a={[-0.82, 1.1, 0.3]} b={[-0.6, 1.02, 0.66]} r={0.11} material={skin} />
      <mesh position={[-0.57, 1.0, 0.74]} scale={[1, 0.7, 1.2]} material={skin}><sphereGeometry args={[0.11, 12, 10]} /></mesh>
      <mesh position={[-0.57, 0.86, 0.8]} rotation={[0.2, 0, 0.1]} material={beads}><torusGeometry args={[0.15, 0.025, 6, 20]} /></mesh>
      {/* 左手：握住布袋口 */}
      <Limb a={[0.6, 1.55, 0]} b={[0.86, 1.08, 0.12]} r={0.15} material={robe} />
      <Limb a={[0.86, 1.08, 0.12]} b={[0.98, 0.82, 0.42]} r={0.11} material={skin} />
      <mesh position={[1.0, 0.78, 0.48]} material={skin}><sphereGeometry args={[0.11, 12, 10]} /></mesh>
      <mesh position={[1.08, 0.42, 0.42]} scale={[1, 0.95, 0.9]} material={sack} castShadow><sphereGeometry args={[0.42, 20, 14]} /></mesh>
      <mesh position={[1.02, 0.78, 0.47]} rotation-x={Math.PI / 2} material={toon('#a88a5a')}><torusGeometry args={[0.1, 0.03, 6, 14]} /></mesh>
      <mesh position={[1.0, 0.92, 0.47]} material={sack}><coneGeometry args={[0.13, 0.2, 10]} /></mesh>
      {/* 头：光头、双下巴、大耳垂肩、开口大笑 */}
      <mesh position={[0, 1.78, 0.05]} material={skin}><cylinderGeometry args={[0.2, 0.25, 0.16, 16]} /></mesh>
      <group position={[0, 2.07, 0.08]}>
        <mesh scale={[1.05, 1.0, 0.98]} material={skin} castShadow><sphereGeometry args={[0.34, 32, 24]} /></mesh>
        <mesh position={[0, -0.24, 0.12]} scale={[1.1, 0.5, 0.8]} material={skin}><sphereGeometry args={[0.22, 16, 10]} /></mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            {/* 笑眼（弯成 ∩）与弯眉 */}
            <mesh position={[s * 0.12, 0.05, 0.31]} material={ink}><torusGeometry args={[0.055, 0.013, 6, 12, Math.PI]} /></mesh>
            <mesh position={[s * 0.13, 0.15, 0.3]} rotation-z={s * 0.15} material={ink}><torusGeometry args={[0.07, 0.011, 6, 12, Math.PI]} /></mesh>
            {/* 笑得鼓起的脸颊 */}
            <mesh position={[s * 0.19, -0.07, 0.24]} material={cheek}><sphereGeometry args={[0.09, 12, 10]} /></mesh>
            {/* 垂肩大耳 */}
            <mesh position={[s * 0.35, -0.08, 0]} scale={[0.35, 1, 0.6]} material={skin}><capsuleGeometry args={[0.08, 0.3, 6, 10]} /></mesh>
          </group>
        ))}
        <mesh position={[0, -0.01, 0.34]} scale={[0.8, 0.8, 0.7]} material={skin}><sphereGeometry args={[0.055, 10, 8]} /></mesh>
        {/* 张口大笑：下半圆的口，上排牙 */}
        <mesh position={[0, -0.1, 0.322]}><circleGeometry args={[0.11, 24, Math.PI, Math.PI]} /><primitive object={mouth} attach="material" /></mesh>
        <mesh position={[0, -0.112, 0.326]} material={toon('#f6efe0')}><boxGeometry args={[0.16, 0.02, 0.005]} /></mesh>
        <mesh position={[0, -0.18, 0.31]} material={toon('#e06a5a')}><sphereGeometry args={[0.035, 8, 6]} /></mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- 甲胄（韦驮与天王共用）
function ArmorTorso({ plate, trim, under, hip = 0.95, chest = 1.85 }: { plate: THREE.Material; trim: THREE.Material; under: THREE.Material; hip?: number; chest?: number }) {
  const h = chest - hip;
  const torso = useMemo(() => lathe([[0, 0], [0.3, 0], [0.31, 0.2], [0.38, 0.55], [0.44, 0.82], [0.4, 0.95], [0.22, 1.0], [0, 1.0]]), []);
  return (
    <group>
      <mesh geometry={torso} position-y={hip} scale={[1, h, 0.82]} material={plate} castShadow />
      {/* 护心镜 */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.17, hip + h * 0.66, 0.31]} rotation-y={s * 0.25}>
          <mesh rotation-x={Math.PI / 2} material={trim}><cylinderGeometry args={[0.11, 0.11, 0.03, 20]} /></mesh>
          <mesh position-z={0.017} material={toon('#e9f0f2')}><circleGeometry args={[0.07, 16]} /></mesh>
        </group>
      ))}
      {/* 束甲带与腰带 */}
      <mesh position-y={hip + h * 0.4} rotation-x={Math.PI / 2} scale={[1, 0.82, 1]} material={trim}><torusGeometry args={[0.36, 0.035, 6, 24]} /></mesh>
      <mesh position-y={hip + 0.06} rotation-x={Math.PI / 2} scale={[1, 0.82, 1]} material={under}><torusGeometry args={[0.32, 0.06, 6, 24]} /></mesh>
      {/* 腹前兽面 */}
      <mesh position={[0, hip + h * 0.2, 0.27]} material={trim}><sphereGeometry args={[0.1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      {/* 领口 */}
      <mesh position-y={chest - 0.02} rotation-x={Math.PI / 2} material={under}><torusGeometry args={[0.16, 0.05, 6, 18]} /></mesh>
      {/* 披膊（肩甲，兽头吞口） */}
      {[-1, 1].map((s) => (
        <group key={'p' + s} position={[s * 0.42, chest - 0.12, 0]}>
          <mesh scale={[1, 0.8, 1]} material={plate}><sphereGeometry args={[0.17, 16, 12]} /></mesh>
          <mesh position={[s * 0.06, -0.06, 0.08]} material={trim}><sphereGeometry args={[0.07, 10, 8]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** 甲裙：分片下垂 */
function ArmorSkirt({ y, top, bottom, len, plate, trim }: { y: number; top: number; bottom: number; len: number; plate: THREE.Material; trim: THREE.Material }) {
  return (
    <group position-y={y}>
      <mesh position-y={-len / 2} material={toon((plate as THREE.MeshToonMaterial).color.getStyle(), { side: DS })}>
        <cylinderGeometry args={[top, bottom, len, 24, 1, true]} />
      </mesh>
      <mesh position-y={-len} rotation-x={Math.PI / 2} material={trim}><torusGeometry args={[bottom, 0.025, 6, 24]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.12, -len * 0.55, bottom * 0.95]} material={trim}><boxGeometry args={[0.05, len * 0.9, 0.02]} /></mesh>)}
    </group>
  );
}

/** 天衣飘带：从两肩绕到背后成弧，两端垂下 */
function Streamer({ y, r, color }: { y: number; r: number; color: string }) {
  const m = toon(color);
  return (
    <group>
      <Tube pts={[[-0.42, y, 0.05], [-r, y + 0.25, -0.25], [0, y + 0.55, -0.42], [r, y + 0.25, -0.25], [0.42, y, 0.05]]} r={0.035} material={m} />
      {[-1, 1].map((s) => <Tube key={s} pts={[[s * 0.45, y, 0.05], [s * 0.62, y - 0.5, 0.15], [s * 0.6, y - 1.0, 0.05], [s * 0.7, y - 1.4, 0.12]]} r={0.03} material={m} />)}
    </group>
  );
}

type Mood = 'calm' | 'fierce';
/** 护法面相：calm 为韦驮（少年将军相），fierce 为天王（怒目、横眉） */
function GuardianHead({ skin, mood, beard }: { skin: THREE.Material; mood: Mood; beard?: string }) {
  const ink = INK(), white = toon('#f6f1e6');
  const fierce = mood === 'fierce';
  return (
    <group>
      <mesh scale={[0.95, 1.05, 0.95]} material={skin} castShadow><sphereGeometry args={[0.24, 28, 20]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          {fierce ? (
            <>
              <mesh position={[s * 0.085, 0.03, 0.205]} material={white}><sphereGeometry args={[0.045, 12, 10]} /></mesh>
              <mesh position={[s * 0.085, 0.03, 0.245]} material={ink}><sphereGeometry args={[0.02, 8, 6]} /></mesh>
              <mesh position={[s * 0.09, 0.095, 0.215]} rotation-z={-s * 0.45} material={ink}><boxGeometry args={[0.11, 0.028, 0.03]} /></mesh>
            </>
          ) : (
            <>
              <mesh position={[s * 0.08, 0.02, 0.222]} rotation-z={Math.PI} material={ink}><torusGeometry args={[0.03, 0.008, 4, 10, Math.PI]} /></mesh>
              <mesh position={[s * 0.085, 0.075, 0.218]} rotation-z={-s * 0.12} material={ink}><boxGeometry args={[0.08, 0.012, 0.01]} /></mesh>
            </>
          )}
          <mesh position={[s * 0.235, 0, 0]} scale={[0.4, 1, 0.6]} material={skin}><sphereGeometry args={[0.06, 8, 6]} /></mesh>
        </group>
      ))}
      <mesh position={[0, -0.02, 0.235]} scale={[0.8, 1, 0.8]} material={skin}><sphereGeometry args={[0.035, 10, 8]} /></mesh>
      {fierce ? (
        <>
          <mesh position={[0, -0.1, 0.215]} material={toon('#7a1e16')}><boxGeometry args={[0.1, 0.045, 0.02]} /></mesh>
          <mesh position={[0, -0.085, 0.227]} material={white}><boxGeometry args={[0.09, 0.012, 0.005]} /></mesh>
        </>
      ) : (
        <mesh position={[0, -0.09, 0.218]} rotation-z={Math.PI} material={toon('#a04a3a')}><torusGeometry args={[0.03, 0.008, 4, 10, Math.PI]} /></mesh>
      )}
      {beard && (
        <>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.06, -0.06, 0.225]} rotation-z={s * 0.5} material={toon(beard)}><capsuleGeometry args={[0.014, 0.08, 4, 6]} /></mesh>)}
          <mesh position={[0, -0.2, 0.17]} rotation-x={0.3} material={toon(beard)}><coneGeometry args={[0.08, 0.2, 10]} /></mesh>
        </>
      )}
    </group>
  );
}

/** 天王宝冠：冠圈、冠叶、两侧冠缯 */
function Crown({ gold, gem }: { gold: THREE.Material; gem: THREE.Material }) {
  return (
    <group position-y={0.12}>
      <mesh rotation-x={Math.PI / 2} material={gold}><torusGeometry args={[0.22, 0.035, 6, 24]} /></mesh>
      {[-0.9, -0.45, 0, 0.45, 0.9].map((a, i) => (
        <group key={i} position={[Math.sin(a) * 0.22, 0.1, Math.cos(a) * 0.22]} rotation-y={a}>
          <mesh material={gold}><coneGeometry args={[0.06, i === 2 ? 0.26 : 0.18, 4]} /></mesh>
          <mesh position={[0, -0.03, 0.03]} material={gem}><sphereGeometry args={[0.025, 8, 6]} /></mesh>
        </group>
      ))}
      <mesh position-y={0.04} material={toon('#2a2a2a')}><sphereGeometry args={[0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.25, -0.05, -0.05]} rotation-z={s * 0.4} material={gem}><boxGeometry args={[0.04, 0.3, 0.02]} /></mesh>)}
    </group>
  );
}

// ---------------------------------------------------------------- 韦驮
export function Weituo({ position, rotationY = 0, scale = 1 }: { position: V3; rotationY?: number; scale?: number }) {
  const skin = toon('#f2d2a6'), plate = GOLD(), trim = toon('#2f7d74'), under = toon('#b8432f'), ink = INK();
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      <mesh position-y={0.06} material={toon('#5a4a3c')}><cylinderGeometry args={[0.55, 0.6, 0.12, 20]} /></mesh>
      {/* 战靴与腿 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Limb a={[s * 0.16, 1.0, 0]} b={[s * 0.2, 0.25, 0.02]} r={0.11} material={under} />
          <mesh position={[s * 0.2, 0.2, 0.06]} material={toon('#2a2a2a')}><boxGeometry args={[0.18, 0.2, 0.32]} /></mesh>
          <mesh position={[s * 0.2, 0.4, 0.06]} material={plate}><cylinderGeometry args={[0.11, 0.12, 0.16, 12]} /></mesh>
        </group>
      ))}
      <ArmorSkirt y={1.05} top={0.34} bottom={0.42} len={0.55} plate={plate} trim={trim} />
      <ArmorTorso plate={plate} trim={trim} under={under} hip={1.0} chest={1.85} />
      <Streamer y={1.75} r={0.75} color="#3a8f86" />
      {/* 合掌，降魔杵横担在两小臂上 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Limb a={[s * 0.44, 1.72, 0]} b={[s * 0.4, 1.3, 0.16]} r={0.09} material={under} />
          <mesh position={[s * 0.4, 1.3, 0.16]} material={plate}><sphereGeometry args={[0.1, 10, 8]} /></mesh>
          <Limb a={[s * 0.4, 1.3, 0.16]} b={[s * 0.04, 1.5, 0.38]} r={0.075} material={plate} />
        </group>
      ))}
      <mesh position={[0, 1.6, 0.4]} scale={[0.5, 1.3, 0.5]} material={skin}><sphereGeometry args={[0.075, 10, 8]} /></mesh>
      <group position={[0, 1.42, 0.3]} rotation-z={Math.PI / 2}>
        <mesh material={toon('#8a8f96')}><cylinderGeometry args={[0.03, 0.03, 1.3, 10]} /></mesh>
        {[-1, 1].map((s) => (
          <group key={s} position-y={s * 0.65}>
            <mesh material={plate}><sphereGeometry args={[0.06, 10, 8]} /></mesh>
            <mesh position-y={s * 0.13} rotation-x={s > 0 ? 0 : Math.PI} material={plate}><coneGeometry args={[0.05, 0.22, 6]} /></mesh>
            {[0, 1, 2].map((i) => <mesh key={i} position={[Math.cos(i * 2.1) * 0.05, s * 0.09, Math.sin(i * 2.1) * 0.05]} rotation-x={s > 0 ? 0 : Math.PI} material={plate}><coneGeometry args={[0.025, 0.16, 5]} /></mesh>)}
          </group>
        ))}
      </group>
      {/* 头：少年将军相，头盔有红缨，两侧凤翅 */}
      <mesh position-y={1.93} material={skin}><cylinderGeometry args={[0.08, 0.09, 0.14, 12]} /></mesh>
      <group position-y={2.15}>
        <GuardianHead skin={skin} mood="calm" />
        <mesh position-y={0.05} scale={[1.05, 1, 1.05]} material={plate}><sphereGeometry args={[0.26, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.1]} /></mesh>
        <mesh position-y={0.06} rotation-x={Math.PI / 2} material={trim}><torusGeometry args={[0.26, 0.03, 6, 24]} /></mesh>
        <mesh position={[0, 0.1, 0.25]} material={trim}><sphereGeometry args={[0.04, 8, 6]} /></mesh>
        <mesh position-y={0.36} material={plate}><cylinderGeometry args={[0.02, 0.03, 0.14, 8]} /></mesh>
        <mesh position-y={0.48} scale={[1, 1.3, 1]} material={toon('#d23a2a')}><sphereGeometry args={[0.09, 12, 10]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.27, 0.12, -0.02]} rotation={[0, 0, -s * 0.9]} scale={[0.35, 1, 0.12]} material={plate}><sphereGeometry args={[0.2, 10, 8]} /></mesh>)}
        <mesh position={[0, -0.02, -0.22]} material={ink}><sphereGeometry args={[0.08, 8, 6]} /></mesh>
      </group>
      {/* 头光 */}
      <mesh position={[0, 2.2, -0.32]} material={toon(PAL.gold, { emissive: '#3a2400', side: DS })}><ringGeometry args={[0.34, 0.4, 32]} /></mesh>
    </group>
  );
}

// ---------------------------------------------------------------- 四大天王
export type KingKind = 'chiguo' | 'zengzhang' | 'guangmu' | 'duowen';
const KINGS: Record<KingKind, { skin: string; plate: string; trim: string; robe: string; beard?: string }> = {
  chiguo: { skin: '#f1ece2', plate: '#3e6fa8', trim: PAL.gold, robe: '#c7503f' },      // 东方持国：白面，琵琶
  zengzhang: { skin: '#4f7fb5', plate: '#c7503f', trim: PAL.gold, robe: '#2f7d74', beard: '#1f1f1f' }, // 南方增长：青面，宝剑
  guangmu: { skin: '#cf4a36', plate: '#2f7d74', trim: PAL.gold, robe: '#e3a83c' },     // 西方广目：红面，龙与宝珠
  duowen: { skin: '#5d9a5a', plate: '#e3a83c', trim: '#b8432f', robe: '#3e6fa8', beard: '#1f1f1f' },   // 北方多闻：绿面，宝伞
};

export function HeavenlyKing({ kind, position, rotationY = 0, scale = 1 }: { kind: KingKind; position: V3; rotationY?: number; scale?: number }) {
  const k = KINGS[kind];
  const skin = toon(k.skin), plate = toon(k.plate), trim = toon(k.trim, { emissive: '#2a1600' }), robe = toon(k.robe);
  const gold = GOLD(), wood = toon('#7a3a2a');
  // 手位：rh/lh 为右/左手位置（人物自身的右在 -x）
  const pose: Record<KingKind, { rh: V3; re: V3; lh: V3; le: V3 }> = {
    chiguo: { re: [-0.6, 1.3, 0.25], rh: [-0.15, 1.3, 0.55], le: [0.62, 1.4, 0.2], lh: [0.45, 1.8, 0.45] },
    zengzhang: { re: [-0.62, 1.32, 0.2], rh: [-0.5, 1.35, 0.62], le: [0.6, 1.25, 0.25], lh: [0.42, 1.0, 0.62] },
    guangmu: { re: [-0.62, 1.32, 0.22], rh: [-0.5, 1.6, 0.6], le: [0.6, 1.25, 0.25], lh: [0.4, 1.2, 0.62] },
    duowen: { re: [-0.62, 1.4, 0.18], rh: [-0.55, 1.55, 0.5], le: [0.6, 1.25, 0.25], lh: [0.38, 1.05, 0.62] },
  };
  const p = pose[kind];
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      {/* 宝座与靠背 */}
      <mesh position={[0, 0.42, -0.1]} material={wood} castShadow><boxGeometry args={[1.5, 0.84, 1.2]} /></mesh>
      <mesh position={[0, 0.86, -0.1]} material={gold}><boxGeometry args={[1.56, 0.05, 1.26]} /></mesh>
      <mesh position={[0, 1.55, -0.66]} material={wood}><boxGeometry args={[1.4, 1.4, 0.14]} /></mesh>
      <mesh position={[0, 2.25, -0.66]} rotation-z={Math.PI / 4} material={gold}><boxGeometry args={[0.25, 0.25, 0.16]} /></mesh>
      {/* 双腿垂坐，战靴踏地 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Limb a={[s * 0.22, 1.0, -0.05]} b={[s * 0.3, 0.98, 0.6]} r={0.16} material={robe} />
          <Limb a={[s * 0.3, 0.98, 0.6]} b={[s * 0.34, 0.25, 0.72]} r={0.13} material={plate} />
          <mesh position={[s * 0.34, 0.12, 0.82]} material={toon('#2a2a2a')}><boxGeometry args={[0.22, 0.24, 0.42]} /></mesh>
          <mesh position={[s * 0.3, 0.98, 0.6]} material={trim}><sphereGeometry args={[0.13, 12, 10]} /></mesh>
        </group>
      ))}
      <ArmorSkirt y={1.05} top={0.36} bottom={0.5} len={0.32} plate={plate} trim={trim} />
      <mesh position={[0, 0.9, 0.42]} rotation-x={-0.25} material={robe}><boxGeometry args={[0.5, 0.05, 0.8]} /></mesh>
      <ArmorTorso plate={plate} trim={trim} under={robe} hip={0.95} chest={1.85} />
      <Streamer y={1.75} r={0.8} color={k.robe} />
      {/* 手臂 */}
      <Limb a={[-0.44, 1.72, 0]} b={p.re} r={0.1} material={robe} />
      <Limb a={p.re} b={p.rh} r={0.085} material={plate} />
      <mesh position={p.rh} material={skin}><sphereGeometry args={[0.09, 12, 10]} /></mesh>
      <Limb a={[0.44, 1.72, 0]} b={p.le} r={0.1} material={robe} />
      <Limb a={p.le} b={p.lh} r={0.085} material={plate} />
      <mesh position={p.lh} material={skin}><sphereGeometry args={[0.09, 12, 10]} /></mesh>
      <Attribute kind={kind} rh={p.rh} lh={p.lh} />
      {/* 头 */}
      <mesh position-y={1.93} material={skin}><cylinderGeometry args={[0.09, 0.1, 0.14, 12]} /></mesh>
      <group position-y={2.15}>
        <GuardianHead skin={skin} mood="fierce" beard={k.beard} />
        <Crown gold={gold} gem={toon('#d23a2a')} />
      </group>
    </group>
  );
}

function Attribute({ kind, rh, lh }: { kind: KingKind; rh: V3; lh: V3 }) {
  const gold = GOLD();
  if (kind === 'chiguo') {
    // 琵琶：梨形琴身斜抱胸前，左手按颈，右手拨弦
    return (
      <group position={[0.05, 1.42, 0.5]} rotation-z={-0.75}>
        <mesh scale={[0.75, 1, 0.22]} material={toon('#b86a2e')}><sphereGeometry args={[0.26, 20, 14]} /></mesh>
        <mesh position={[0, -0.05, 0.06]} material={toon('#e7c58a')}><circleGeometry args={[0.12, 16]} /></mesh>
        <mesh position-y={0.42} material={toon('#7a3a2a')}><boxGeometry args={[0.07, 0.5, 0.05]} /></mesh>
        <mesh position-y={0.7} rotation-x={-0.6} material={toon('#7a3a2a')}><boxGeometry args={[0.09, 0.14, 0.05]} /></mesh>
        {[-0.02, 0.02].map((x) => <mesh key={x} position={[x, 0.2, 0.06]} material={toon('#f2ead8')}><boxGeometry args={[0.004, 0.7, 0.004]} /></mesh>)}
      </group>
    );
  }
  if (kind === 'zengzhang') {
    // 宝剑：右手握剑，剑身斜指向上
    return (
      <group position={rh} rotation={[0.5, 0, 0.15]}>
        <mesh material={gold}><boxGeometry args={[0.34, 0.05, 0.08]} /></mesh>
        <mesh position-y={-0.14} material={toon('#5a2a1a')}><cylinderGeometry args={[0.03, 0.03, 0.22, 8]} /></mesh>
        <mesh position-y={0.62} material={toon('#d9dfe6')}><boxGeometry args={[0.08, 1.15, 0.02]} /></mesh>
        <mesh position-y={1.24} rotation-z={Math.PI / 4} material={toon('#d9dfe6')}><boxGeometry args={[0.057, 0.057, 0.02]} /></mesh>
      </group>
    );
  }
  if (kind === 'guangmu') {
    // 龙（蛇）缠右臂、昂首；左手托宝珠
    const pts: V3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, a = t * Math.PI * 3.2;
      pts.push([rh[0] + Math.cos(a) * 0.12 - 0.05 * t, rh[1] - 0.45 + t * 0.75, rh[2] - 0.25 + t * 0.25 + Math.sin(a) * 0.12]);
    }
    const head = pts[pts.length - 1];
    const dragon = toon('#3f8f5e');
    return (
      <group>
        <Tube pts={pts} r={0.04} material={dragon} />
        <mesh position={[head[0], head[1] + 0.05, head[2] + 0.04]} scale={[1, 0.8, 1.5]} material={dragon}><sphereGeometry args={[0.07, 12, 8]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[head[0] + s * 0.035, head[1] + 0.1, head[2] + 0.06]} material={gold}><sphereGeometry args={[0.015, 6, 4]} /></mesh>)}
        {[-1, 1].map((s) => <mesh key={'h' + s} position={[head[0] + s * 0.04, head[1] + 0.14, head[2] - 0.02]} rotation-x={-0.5} material={gold}><coneGeometry args={[0.012, 0.08, 4]} /></mesh>)}
        <mesh position={[lh[0], lh[1] + 0.12, lh[2]]}><sphereGeometry args={[0.1, 16, 12]} /><meshBasicMaterial color="#fff4cf" toneMapped={false} /></mesh>
      </group>
    );
  }
  // 多闻：宝伞（幢幡式），右手擎伞柄，伞盖高过头顶
  const canopy = toon('#b8432f', { side: DS });
  return (
    <group position={[rh[0], 0, rh[2]]}>
      <mesh position-y={1.95} material={gold}><cylinderGeometry args={[0.025, 0.025, 2.1, 8]} /></mesh>
      <mesh position-y={3.0} material={canopy}><coneGeometry args={[0.42, 0.28, 12, 1, true]} /></mesh>
      <mesh position-y={2.7} material={canopy}><cylinderGeometry args={[0.42, 0.42, 0.34, 12, 1, true]} /></mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => <mesh key={i} position={[Math.sin(i * 1.05) * 0.42, 2.45, Math.cos(i * 1.05) * 0.42]} material={gold}><coneGeometry args={[0.035, 0.14, 6]} /></mesh>)}
      <mesh position-y={3.2} material={gold}><sphereGeometry args={[0.06, 10, 8]} /></mesh>
    </group>
  );
}

// ---------------------------------------------------------------- 禅堂圣僧
export function ShengSeng({ position, rotationY = 0, scale = 1 }: { position: V3; rotationY?: number; scale?: number }) {
  const skin = toon('#e8c79a'), kasaya = toon('#a8452e'), under = toon('#d9a23e'), line = toon('#6e2a1a'), ink = INK(), brow = toon('#f2efe8');
  const torso = useMemo(() => lathe([[0, 0], [0.4, 0], [0.38, 0.2], [0.42, 0.5], [0.5, 0.76], [0.47, 0.9], [0.3, 0.98], [0.12, 1.02], [0, 1.03]], 28), []);
  const sh = 1.3;
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      {/* 仰莲座 */}
      <mesh position-y={-0.1} material={GOLD_DEEP()}><cylinderGeometry args={[0.85, 0.95, 0.2, 28]} /></mesh>
      {Array.from({ length: 14 }).map((_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return <mesh key={i} position={[Math.sin(a) * 0.8, -0.02, Math.cos(a) * 0.8]} rotation={[0, a, 0]} material={GOLD()}><sphereGeometry args={[0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>;
      })}
      {/* 结跏趺坐，袈裟覆膝 */}
      <mesh position={[0, 0.18, 0.15]} scale={[1.12, 0.32, 0.75]} material={kasaya} castShadow><sphereGeometry args={[0.72, 28, 14]} /></mesh>
      <Limb a={[-0.55, 0.26, 0.38]} b={[0.4, 0.3, 0.56]} r={0.13} material={kasaya} />
      <Limb a={[0.55, 0.3, 0.38]} b={[-0.38, 0.34, 0.6]} r={0.13} material={kasaya} />
      {/* 身：内着黄色僧衣，外披袈裟（通肩斜披，田相格） */}
      <mesh geometry={torso} position-y={0.28} material={under} castShadow />
      <mesh geometry={torso} position-y={0.28} scale={[1.05, 0.98, 1.05]} material={kasaya} />
      <mesh position={[0, 0.9, 0.02]} rotation={[0, 0, 0.5]} scale={[1, 1, 0.85]} material={under}><torusGeometry args={[0.44, 0.06, 8, 28, Math.PI]} /></mesh>
      {/* 田相：袈裟上的条与格 */}
      {[-0.22, 0, 0.22].map((x) => <mesh key={x} position={[x, 0.75, 0.47]} material={line}><boxGeometry args={[0.025, 0.7, 0.01]} /></mesh>)}
      {[0.55, 0.85].map((y) => <mesh key={y} position={[0, y, 0.47 - (y - 0.55) * 0.05]} material={line}><boxGeometry args={[0.7, 0.025, 0.01]} /></mesh>)}
      {/* 袈裟钩环 */}
      <mesh position={[0.28, 1.12, 0.36]} material={GOLD()}><torusGeometry args={[0.04, 0.012, 6, 12]} /></mesh>
      {/* 双手禅定印：两手相叠于腹前，掌心向上，拇指相接 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Limb a={[s * 0.5, sh - 0.05, 0]} b={[s * 0.56, 0.72, 0.15]} r={0.13} material={kasaya} />
          <Limb a={[s * 0.56, 0.72, 0.15]} b={[s * 0.14, 0.56, 0.48]} r={0.11} material={kasaya} />
        </group>
      ))}
      <mesh position={[0, 0.55, 0.52]} scale={[1.5, 0.35, 0.9]} material={skin}><sphereGeometry args={[0.12, 14, 10]} /></mesh>
      <mesh position={[0, 0.6, 0.58]} rotation-x={Math.PI / 2} scale={[1.6, 1, 1]} material={skin}><torusGeometry args={[0.05, 0.015, 6, 12, Math.PI]} /></mesh>
      {/* 颈与头：老比丘，剃发，长寿眉垂下，大耳，额有皱纹 */}
      <mesh position-y={sh + 0.02} material={skin}><cylinderGeometry args={[0.13, 0.15, 0.18, 14]} /></mesh>
      <group position={[0, sh + 0.36, 0.03]}>
        <mesh scale={[0.95, 1.08, 0.98]} material={skin} castShadow><sphereGeometry args={[0.27, 28, 20]} /></mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * 0.09, 0.0, 0.25]} rotation-z={Math.PI} material={ink}><torusGeometry args={[0.04, 0.009, 4, 10, Math.PI]} /></mesh>
            <Tube pts={[[s * 0.03, 0.07, 0.26], [s * 0.1, 0.085, 0.25], [s * 0.17, 0.05, 0.22], [s * 0.21, -0.06, 0.2], [s * 0.22, -0.16, 0.19]]} r={0.014} material={brow} />
            <mesh position={[s * 0.27, -0.06, 0]} scale={[0.32, 1, 0.55]} material={skin}><capsuleGeometry args={[0.065, 0.26, 6, 10]} /></mesh>
            <mesh position={[s * 0.16, -0.1, 0.2]} rotation-z={s * 0.6} material={toon('#c9a57a')}><boxGeometry args={[0.005, 0.08, 0.005]} /></mesh>
          </group>
        ))}
        {[0, 1, 2].map((i) => <mesh key={i} position={[0, 0.14 + i * 0.035, 0.24 - i * 0.01]} material={toon('#c9a57a')}><boxGeometry args={[0.12 - i * 0.02, 0.006, 0.005]} /></mesh>)}
        <mesh position={[0, -0.04, 0.27]} scale={[0.7, 1.1, 0.8]} material={skin}><sphereGeometry args={[0.035, 10, 8]} /></mesh>
        <mesh position={[0, -0.12, 0.25]} rotation-z={Math.PI} material={toon('#9a5a3a')}><torusGeometry args={[0.028, 0.007, 4, 10, Math.PI]} /></mesh>
      </group>
      {/* 头光 */}
      <group position={[0, sh + 0.4, -0.35]}>
        <mesh material={toon(PAL.teal, { side: DS })}><circleGeometry args={[0.5, 32]} /></mesh>
        <mesh position-z={0.01} material={toon(PAL.gold, { emissive: '#3a2400', side: DS })}><ringGeometry args={[0.38, 0.5, 32]} /></mesh>
      </group>
    </group>
  );
}

/** 禅堂佛龛：龛身、龛楣、两侧黄色帐幔 */
export function Niche({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const wood = toon('#5a3a28'), gold = GOLD_DEEP(), curtain = toon('#d9a23e', { side: DS });
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, 1.55, -0.45]} material={toon('#3d2f25')}><boxGeometry args={[2.2, 3.1, 0.1]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 1.05, 1.55, 0]} material={wood}><boxGeometry args={[0.14, 3.1, 1.0]} /></mesh>)}
      <mesh position={[0, 3.15, 0]} material={wood}><boxGeometry args={[2.4, 0.2, 1.1]} /></mesh>
      <mesh position={[0, 2.92, 0.5]} material={gold}><boxGeometry args={[2.0, 0.28, 0.06]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={'c' + s}>
          <mesh position={[s * 0.85, 2.0, 0.45]} rotation-z={s * 0.08} scale={[1, 1, 0.3]} material={curtain}><cylinderGeometry args={[0.16, 0.24, 1.8, 10, 1, true]} /></mesh>
          <mesh position={[s * 0.82, 1.32, 0.46]} rotation-x={Math.PI / 2} material={toon('#b8432f')}><torusGeometry args={[0.14, 0.025, 6, 12]} /></mesh>
        </group>
      ))}
      <mesh position={[0, 2.78, 0.47]} scale={[1, 0.35, 0.3]} material={curtain}><cylinderGeometry args={[1.0, 1.0, 0.5, 16, 1, true, -Math.PI / 2, Math.PI]} /></mesh>
    </group>
  );
}

/** 天王殿中央：弥勒与韦驮背靠背，中间隔一道背屏 */
export function TianwangStatues({ cx, cz, y }: { cx: number; cz: number; y: number }) {
  const T = { cx, cz };
  return (
    <group>
      {/* 背屏 */}
      <mesh position={[T.cx, y + 1.9, T.cz]} material={toon('#7a3a2a')} castShadow><boxGeometry args={[3.6, 3.8, 0.24]} /></mesh>
      <mesh position={[T.cx, y + 1.9, T.cz + 0.13]} material={toon('#2f6f69')}><planeGeometry args={[3.1, 3.3]} /></mesh>
      <mesh position={[T.cx, y + 1.9, T.cz - 0.13]} rotation-y={Math.PI} material={toon('#2f6f69')}><planeGeometry args={[3.1, 3.3]} /></mesh>
      <mesh position={[T.cx, y + 3.85, T.cz]} material={GOLD_DEEP()}><boxGeometry args={[3.8, 0.14, 0.34]} /></mesh>
      {/* 弥勒：朝南（山门） */}
      <SumeruPedestal position={[T.cx, y, T.cz + 1.05]} w={2.8} d={1.7} h={0.85} />
      <Maitreya position={[T.cx, y + 0.85, T.cz + 1.0]} scale={0.95} />
      <mesh position={[T.cx, y + 0.42, T.cz + 2.3]} material={toon('#b8432f')}><boxGeometry args={[1.6, 0.84, 0.55]} /></mesh>
      <mesh position={[T.cx, y + 0.86, T.cz + 2.3]} material={toon('#f0d98a')}><boxGeometry args={[1.7, 0.04, 0.62]} /></mesh>
      <mesh position={[T.cx, y + 1.0, T.cz + 2.3]} material={toon('#8c6a45')}><cylinderGeometry args={[0.17, 0.13, 0.22, 14]} /></mesh>
      {/* 韦驮：朝北（大殿） */}
      <mesh position={[T.cx, y + 0.3, T.cz - 0.85]} material={toon('#b8432f')}><boxGeometry args={[1.5, 0.6, 1.2]} /></mesh>
      <mesh position={[T.cx, y + 0.62, T.cz - 0.85]} material={GOLD()}><boxGeometry args={[1.56, 0.05, 1.26]} /></mesh>
      <Weituo position={[T.cx, y + 0.64, T.cz - 0.9]} rotationY={Math.PI} scale={0.95} />
    </group>
  );
}

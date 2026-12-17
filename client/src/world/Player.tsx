import { Suspense, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { local, useStore, now, mySession, others, type Perch } from '../store';
import { addCount } from './counts';
import { Avatar, type Anim } from './Avatar';
import { COLLIDERS, THRESHOLDS, OUTER, floorY, CHANTANG, BUILDINGS, COURTYARD, HALL, type Collider, type Threshold } from './plan';
import { LAYOUT, zoneAt, inBox } from '../../../shared/layout';
import { phaseAt } from '../../../shared/session';
import { sessionPose, walkPhase } from './choreo';
import { sendMove } from '../net';
import { findPath } from './nav';
import { updateAmbient } from '../audio';
import { npcOnCushion } from './Crowd';

let ambientAt = 0;
const POND_C = { x: (COURTYARD.pond.x0 + COURTYARD.pond.x1) / 2, z: (COURTYARD.pond.z0 + COURTYARD.pond.z1) / 2 };

/** 键盘与触控摇杆共用的输入 */
export const input = { fx: 0, fz: 0, keys: new Set<string>() };

const R = 0.32;
const SPEED = 2.4;      // 米/秒：寺院里缓步慢行
const STRIDE = 1.15;    // 每米走几步，让脚步和移动速度对上
const HALL_FLOOR = 1.0;
const CUSHION_TOP = HALL_FLOOR + 0.16; // 拜垫面
const LIBAI_Y = HALL_FLOOR + 0.15;     // 跪拜时略陷进软垫
export const LIBAI_MS = 13500; // 三拜
const HALL_DOOR_W = LAYOUT.hall.cx - 6.5, HALL_DOOR_E = LAYOUT.hall.cx + 6.5, HALL_DOOR_Z = LAYOUT.hall.cz + LAYOUT.hall.d / 2;

function hitBox(x: number, z: number, c: { x0: number; x1: number; z0: number; z1: number }) {
  return x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R;
}

function collide(x: number, z: number, extra: Collider[]): { x: number; z: number; hit?: Collider } {
  let hit: Collider | undefined;
  for (const c of [...COLLIDERS, ...extra]) {
    if (hitBox(x, z, c)) {
      const dl = x - (c.x0 - R), dr = c.x1 + R - x, dt = z - (c.z0 - R), db = c.z1 + R - z;
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) x = c.x0 - R; else if (m === dr) x = c.x1 + R; else if (m === dt) z = c.z0 - R; else z = c.z1 + R;
      hit = c;
    }
  }
  const w = LAYOUT.wall;
  const inside = x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1;
  if (!inside) { x = Math.min(OUTER.x1, Math.max(OUTER.x0, x)); z = Math.min(OUTER.z1, Math.max(OUTER.z0, z)); }
  return { x, z, hit };
}

/** 一支香止静后，非参与者不能进禅堂 */
function chantangBlocker(): Collider[] {
  const s = useStore.getState();
  const plan = s.groupPlan;
  if (!plan || mySession()) return [];
  const p = phaseAt(plan, now());
  if (p && (p.phase === 'zhijing' || p.phase === 'zuoxiang')) {
    return [{ ...CHANTANG.door, msg: '坐香中，请等下一支香' }, { x0: LAYOUT.chantang.cx + LAYOUT.chantang.w / 2 - 0.5, x1: LAYOUT.chantang.cx + LAYOUT.chantang.w / 2 + 0.5,
      z0: LAYOUT.chantang.cz + 4.8, z1: LAYOUT.chantang.cz + 6.4, msg: '坐香中，请等下一支香' }];
  }
  return [];
}

/** 正对门槛走过去时，返回要跨的门槛 */
function thresholdAhead(x: number, z: number, wx: number, wz: number): Threshold | null {
  for (const th of THRESHOLDS) {
    const lat0 = th.nx !== 0 ? th.z0 : th.x0, lat1 = th.nx !== 0 ? th.z1 : th.x1;
    const lat = th.nx !== 0 ? z : x;
    if (lat < lat0 + 0.15 || lat > lat1 - 0.15) continue;
    const cx = (th.x0 + th.x1) / 2, cz = (th.z0 + th.z1) / 2;
    const d = (x - cx) * th.nx + (z - cz) * th.nz;
    const v = wx * th.nx + wz * th.nz;
    if (Math.abs(d) < 0.8 && Math.sign(v) === -Math.sign(d) && Math.abs(v) > 0.35) return th;
  }
  return null;
}

function startStep(th: Threshold) {
  const cx = (th.x0 + th.x1) / 2, cz = (th.z0 + th.z1) / 2;
  const d = (local.x - cx) * th.nx + (local.z - cz) * th.nz;
  const s = Math.sign(d) || 1;
  const latX = th.nx !== 0 ? 0 : local.x - cx, latZ = th.nx !== 0 ? local.z - cz : 0;
  local.step = {
    fx: local.x, fz: local.z,
    tx: cx + latX - th.nx * s * 0.7, tz: cz + latZ - th.nz * s * 0.7,
    t0: performance.now(), dur: 1150,
  };
  local.ry = Math.atan2(-th.nx * s, -th.nz * s);
}

/** 最近一次点中了场景里的可点物件（蒲团等），用来区分“点地面行走” */
let lastPickAt = 0;
export function markPick() { lastPickAt = performance.now(); }
/** 点地面后地上出现的小圆圈 */
export const tapMarker = { x: 0, y: 0, z: 0, t: -1e9, set(x: number, y: number, z: number, t: number) { Object.assign(this, { x, y, z, t }); } };

export function cushionOccupied(i: number) {
  const c = HALL.cushions[i];
  if (npcOnCushion(i)) return true;
  return [...others.values()].some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.45);
}

/** 点击蒲团或按“坐上蒲团”：先走过去，到了再坐下 */
export function requestCushion(i: number, then?: () => void) {
  const st = useStore.getState();
  if (local.locked || local.cushion === i) return;
  if (cushionOccupied(i)) { st.say('这个蒲团已有同修，请另选一个'); return; }
  const c = HALL.cushions[i];
  standUp();
  goTo(c.x, c.z + 0.6, { label: zoneAt(local.x, local.z) === 'hall' ? '蒲团' : '大雄宝殿', onArrive: () => { sitOnCushion(i); then?.(); } });
}

/** 自动沿路走到某处；途中动摇杆、按方向键或点“停止”都会打断 */
export function goTo(x: number, z: number, opts: { label?: string; ry?: number; onArrive?: () => void } = {}) {
  const st = useStore.getState();
  if (local.locked) return false;
  if (isSeated()) standUp();
  const r = findPath(local.x, local.z, x, z);
  if (!r) { st.say('那里暂时走不过去'); return false; }
  const pnow = performance.now();
  local.route = { points: r.points, i: 0, label: opts.label ?? '', dest: { x, z, ry: opts.ry }, onArrive: opts.onArrive,
    checkAt: pnow + 2500, checkX: local.x, checkZ: local.z, replanned: false };
  local.animUntil = 0;
  st.set({ going: opts.label ?? '' });
  return true;
}

/** 按给定的点依次走（绕经幢、绕塔）；同样可以打断 */
export function followPoints(points: { x: number; z: number }[], opts: { label?: string; onArrive?: () => void } = {}) {
  if (local.locked || !points.length) return false;
  const last = points[points.length - 1];
  local.route = { points, i: 0, label: opts.label ?? '', dest: { x: last.x, z: last.z }, onArrive: opts.onArrive,
    checkAt: performance.now() + 2500, checkX: local.x, checkZ: local.z, replanned: true };
  useStore.getState().set({ going: opts.label ?? '' });
  return true;
}

export function cancelRoute(silent = false) {
  if (!local.route) return;
  local.route = null;
  useStore.getState().set({ going: null });
  if (!silent) useStore.getState().say('');
}

function arrive() {
  const r = local.route!;
  local.route = null;
  useStore.getState().set({ going: null });
  if (r.dest.ry !== undefined) local.ry = r.dest.ry;
  r.onArrive?.();
}

export function nearestFreeCushion(maxDist = 1.8) {
  let best = -1, bd = maxDist;
  // 在殿外时按离殿门的远近选，这样会先坐前排靠门的空位
  const inHall = zoneAt(local.x, local.z) === 'hall';
  const fx = inHall ? local.x : local.x < 0 ? HALL_DOOR_W : HALL_DOOR_E, fz = inHall ? local.z : HALL_DOOR_Z;
  HALL.cushions.forEach((c, i) => {
    const d = Math.hypot(c.x - fx, c.z - fz);
    if (d < bd && !cushionOccupied(i)) { bd = d; best = i; }
  });
  return best;
}

function sitOnCushion(i: number) {
  const c = HALL.cushions[i];
  local.x = c.x; local.z = c.z; local.ry = Math.PI; local.cushion = i; local.route = null;
  local.camYaw = 0;
  useStore.getState().set({ cushion: i, panel: 'cushion' });
}

/** 坐到禅堂坐单或石凳上 */
export function sitPerch(p: Perch) {
  local.perch = p; local.x = p.x; local.z = p.z; local.ry = p.ry; local.route = null;
  local.camYaw = p.ry + 0.5; // 镜头转到斜前方，看得见自己坐着
  useStore.getState().set({ perch: p.kind });
}

export function isSeated() { return local.cushion >= 0 || !!local.perch; }

export function standUp() {
  if (local.perch) {
    const p = local.perch; local.perch = null;
    local.x = p.exit.x; local.z = p.exit.z;
    const st = useStore.getState();
    st.set({ perch: null, selfSit: null, minimal: false, panel: st.panel === 'cushion' ? null : st.panel });
    return;
  }
  if (local.cushion < 0) return;
  const c = HALL.cushions[local.cushion];
  local.cushion = -1; local.libai = null;
  local.x = c.x; local.z = c.z + 0.55;
  const st = useStore.getState();
  st.set({ cushion: -1, selfSit: null, chanting: false, minimal: false, panel: st.panel === 'cushion' || st.panel === 'chant' ? null : st.panel });
}

export function startLibai() {
  if (local.cushion < 0) return;
  local.libai = { t0: performance.now(), dur: LIBAI_MS };
}

export function Player() {
  const group = useRef<THREE.Group>(null);
  const walkPh = useRef(0);
  const progress = useRef(0);
  const { camera, gl } = useThree();
  const avatar = useStore((s) => s.avatar);
  const [animState, setAnimState] = useState<Anim>(local.anim);
  const lastMsgAt = useRef(0);

  useEffect(() => {
    const el = gl.domElement;
    let drag: { id: number; x: number; y: number } | null = null;
    const pinch = new Map<number, { x: number; y: number }>();
    let pinchD = 0;
    let tap: { id: number; x: number; y: number; t: number } | null = null;
    const down = (e: PointerEvent) => {
      tap = pinch.size === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
      pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.size === 2) { const [a, b] = [...pinch.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y); drag = null; return; }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (pinch.has(e.pointerId)) pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.size === 2) {
        const [a, b] = [...pinch.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        local.camDist = THREE.MathUtils.clamp(local.camDist * (pinchD / d), 2.5, 14); pinchD = d; return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      local.camYaw -= (e.clientX - drag.x) * 0.006;
      local.camPitch = THREE.MathUtils.clamp(local.camPitch + (e.clientY - drag.y) * 0.004, 0.05, 1.2);
      drag.x = e.clientX; drag.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      pinch.delete(e.pointerId); if (drag?.id === e.pointerId) drag = null;
      // 轻点地面：沿路走过去（点到蒲团时由蒲团自己处理）
      if (tap && tap.id === e.pointerId && e.target === el && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8 && performance.now() - tap.t < 400) {
        const at = { x: e.clientX, y: e.clientY };
        setTimeout(() => { if (performance.now() - lastPickAt > 120) tapGround(at.x, at.y); }, 0);
      }
      tap = null;
    };
    const tapGround = (sx: number, sy: number) => {
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -local.y), hit)) return;
      if (hit.distanceTo(new THREE.Vector3(local.x, local.y, local.z)) > 40) return;
      if (mySession() || useStore.getState().chanting || useStore.getState().selfSit) return;
      if (goTo(hit.x, hit.z, { label: '' })) tapMarker.set(hit.x, local.y + 0.02, hit.z, performance.now());
    };
    const wheel = (e: WheelEvent) => { local.camDist = THREE.MathUtils.clamp(local.camDist * (1 + e.deltaY * 0.001), 2.5, 14); };
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: true });
    const kd = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === 'INPUT') return; input.keys.add(e.code); };
    const ku = (e: KeyboardEvent) => input.keys.delete(e.code);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    const blur = () => input.keys.clear(); window.addEventListener('blur', blur);
    return () => {
      el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
    };
  }, [gl, camera]);

  const camPos = useRef(new THREE.Vector3(0, 5, 60));
  const camLook = useRef(new THREE.Vector3());

  useFrame((_, dtRaw) => {
    const pn = performance.now();
    if (pn - ambientAt > 400) { ambientAt = pn; updateAmbient(POND_C); }
    const dt = Math.min(0.1, dtRaw);
    const st = useStore.getState();
    const g = group.current!;
    const t = now();
    const pnow = performance.now();

    if (local.teleport) {
      standUp();
      local.x = local.teleport.x; local.z = local.teleport.z; local.ry = local.teleport.ry;
      local.camYaw = local.ry + Math.PI; local.teleport = null; local.step = null; cancelRoute(true);
      camPos.current.set(local.x, 6, local.z + 6);
    }

    const sess = mySession();
    const pose = sess ? sessionPose(sess.plan, sess.seat, sess.seats, t) : null;
    let anim: Anim = local.anim;
    let targetY: number | null = null;

    let fx = input.fx, fz = input.fz;
    const k = input.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) fz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
    let len = Math.hypot(fx, fz);

    if (pose) {
      local.locked = true;
      local.x = pose.x; local.z = pose.z; local.ry = pose.ry; local.y = pose.y; anim = pose.anim;
      if (anim === 'walk') walkPh.current = walkPhase(sess!.plan, t);
    } else if (local.step) {
      // 跨门槛：位置沿直线推进，腿由动画抬起；先迈左脚
      local.locked = false;
      const s = local.step;
      const kp = Math.min(1, (pnow - s.t0) / s.dur);
      const ease = kp < 0.5 ? 2 * kp * kp : 1 - Math.pow(-2 * kp + 2, 2) / 2;
      local.x = s.fx + (s.tx - s.fx) * ease; local.z = s.fz + (s.tz - s.fz) * ease;
      progress.current = kp; anim = 'step';
      if (kp >= 1) { local.step = null; anim = 'idle'; }
    } else if (local.cushion >= 0) {
      const c = HALL.cushions[local.cushion];
      local.x = c.x; local.z = c.z; local.ry = Math.PI;
      if (local.libai) {
        const kp = (pnow - local.libai.t0) / local.libai.dur;
        progress.current = Math.min(0.999, kp); anim = 'libai';
        targetY = LIBAI_Y;
        if (kp >= 1) { local.libai = null; addCount('libai', 3); }
      } else {
        anim = 'sit'; targetY = CUSHION_TOP;
        // 动摇杆或方向键即起身（静坐、诵经中不响应，要按“起身”）
        if (len > 0.5 && !st.selfSit && !st.chanting) standUp();
      }
    } else if (local.perch) {
      const p = local.perch;
      local.x = p.x; local.z = p.z; local.ry = p.ry;
      anim = 'sit'; targetY = p.y;
      if (len > 0.5 && !st.selfSit) standUp();
    } else {
      if (local.locked) { local.locked = false; local.anim = 'idle'; local.y = floorY(local.x, local.z); }
      if (local.route && len < 0.1) {
        const r = local.route;
        let p = r.points[r.i];
        // 到了一个拐点就换下一个；最后一点要走准
        while (p && Math.hypot(p.x - local.x, p.z - local.z) < (r.i === r.points.length - 1 ? 0.12 : 0.35)) { r.i++; p = r.points[r.i]; }
        if (!p) arrive();
        else {
          const dx = p.x - local.x, dz = p.z - local.z, d = Math.hypot(dx, dz);
          // 把世界方向换回相对相机的输入，和手动走路走同一条路径（含碰撞、跨门槛）
          const yaw = local.camYaw, wx = dx / d, wz = dz / d;
          fx = wx * Math.cos(yaw) - wz * Math.sin(yaw);
          fz = wx * Math.sin(yaw) + wz * Math.cos(yaw);
          len = r.i === r.points.length - 1 ? Math.min(1, d * 2 + 0.25) : 1;
          fx *= len; fz *= len;
          // 镜头慢慢转到身后
          let dy = (local.ry + Math.PI) - local.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          local.camYaw += dy * Math.min(1, dt * 0.8);
          // 卡住了：重新找一次路，还不行就停下
          if (pnow > r.checkAt) {
            const moved = Math.hypot(local.x - r.checkX, local.z - r.checkZ);
            if (moved < 0.2 && !local.step) {
              const again = !r.replanned && findPath(local.x, local.z, r.dest.x, r.dest.z);
              if (again) { r.points = again.points; r.i = 0; r.replanned = true; }
              else { cancelRoute(true); st.say('前面过不去，请换个方向'); }
            }
            r.checkAt = pnow + 2500; r.checkX = local.x; r.checkZ = local.z;
          }
        }
      } else if (len > 0.1 && local.route) cancelRoute(true);

      const busy = pnow < local.animUntil;
      if (len > 0.1) {
        if (len > 1) { fx /= len; fz /= len; len = 1; }
        const yaw = local.camYaw;
        const wx = fx * Math.cos(yaw) + fz * Math.sin(yaw);
        const wz = -fx * Math.sin(yaw) + fz * Math.cos(yaw);
        const th = thresholdAhead(local.x, local.z, wx, wz);
        if (th) { startStep(th); anim = 'step'; progress.current = 0; }
        else {
          const sp = SPEED * Math.min(1, len);
          const res = collide(local.x + wx * sp * dt, local.z + wz * sp * dt, [...THRESHOLDS, ...chantangBlocker()]);
          if (res.hit?.msg && pnow - lastMsgAt.current > 4000) { st.say(res.hit.msg); lastMsgAt.current = pnow; }
          const moved = Math.hypot(res.x - local.x, res.z - local.z);
          local.x = res.x; local.z = res.z;
          const target = Math.atan2(wx, wz);
          let d = target - local.ry; d = Math.atan2(Math.sin(d), Math.cos(d));
          local.ry += d * Math.min(1, dt * 10);
          walkPh.current += moved * Math.PI * STRIDE;
          anim = moved > 0.002 ? 'walk' : 'idle';
        }
      } else if (busy) {
        anim = local.anim;
      } else {
        anim = 'idle';
      }
    }

    if (!pose) {
      let y = targetY ?? floorY(local.x, local.z);
      if (local.step) y += Math.sin(progress.current * Math.PI) * 0.08;
      local.y = THREE.MathUtils.lerp(local.y, y, Math.min(1, dt * 12));
    }

    local.anim = anim;
    local.progress = progress.current;
    if (animState !== anim) setAnimState(anim);

    g.position.set(local.x, local.y, local.z);
    g.rotation.y = local.ry;

    const zone = zoneAt(local.x, local.z);
    if (zone !== st.zone) st.set({ zone });

    const indoor = BUILDINGS.some((b) => b.interior && Math.abs(local.x - b.cx) < b.w / 2 && Math.abs(local.z - b.cz) < b.d / 2);
    const low = anim === 'sit' || anim === 'libai';
    const dist = Math.min(local.camDist, zone === 'hall' ? 5.5 : indoor ? 4.5 : 14);
    const pitch = zone === 'hall' ? Math.min(local.camPitch, 0.22) : indoor ? Math.min(local.camPitch, 0.55) : local.camPitch;
    const yaw = local.camYaw;
    const target = new THREE.Vector3(local.x, local.y + (low ? 0.8 : 1.3) + (zone === 'hall' ? 0.6 : 0), local.z);
    const desired = new THREE.Vector3(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    fitCamera(target, desired);
    const ov = (window as any).__camOverride as undefined | { p: [number, number, number]; l: [number, number, number] };
    if (ov) { camera.position.set(...ov.p); camera.lookAt(...ov.l); sendMove(); return; }
    camPos.current.lerp(desired, Math.min(1, dt * 6));
    camLook.current.lerp(target, Math.min(1, dt * 10));
    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);

    sendMove();
  });

  return (
    <>
    <TapRing />
    <group ref={group}>
      <Suspense fallback={null}><Avatar config={avatar} anim={animState} walkPhaseRef={walkPh} progressRef={progress} /></Suspense>
    </group>
    </>
  );
}

function TapRing() {
  const m = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const k = (performance.now() - tapMarker.t) / 900;
    const on = k < 1 && !!local.route;
    m.current!.visible = on;
    if (on) { m.current!.position.set(tapMarker.x, tapMarker.y, tapMarker.z); m.current!.scale.setScalar(0.6 + k * 0.6); (m.current!.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k); }
  });
  return (
    <mesh ref={m} rotation-x={-Math.PI / 2} visible={false}>
      <ringGeometry args={[0.32, 0.42, 32]} />
      <meshBasicMaterial color="#fff6dc" transparent depthWrite={false} />
    </mesh>
  );
}

/** 合掌、问讯 */
export function gesture(kind: 'heshi' | 'wenxun' | 'pet', ms?: number) {
  if (local.locked || local.step || isSeated()) return;
  local.anim = kind;
  local.animUntil = performance.now() + (ms ?? (kind === 'wenxun' ? 2400 : 3000));
}
/** 正在蹲着抚猫 */
export function isPetting() { return local.anim === 'pet' && performance.now() < local.animUntil; }
export function stopPetting() { if (local.anim === 'pet') local.animUntil = 0; }

export function teleportTo(x: number, z: number, ry: number) {
  if (local.locked) return;
  local.teleport = { x, z, ry };
}

export function inChantangDoorway(x: number, z: number) { return inBox(CHANTANG.door, x, z); }

/** 相机避让：室内不出墙，室外不穿进殿堂 */
function fitCamera(target: THREE.Vector3, desired: THREE.Vector3) {
  const inside = BUILDINGS.find((b) => b.interior && Math.abs(target.x - b.cx) < b.w / 2 && Math.abs(target.z - b.cz) < b.d / 2);
  if (inside) {
    const m = 0.5;
    desired.x = THREE.MathUtils.clamp(desired.x, inside.cx - inside.w / 2 + m, inside.cx + inside.w / 2 - m);
    desired.z = THREE.MathUtils.clamp(desired.z, inside.cz - inside.d / 2 + m, inside.cz + inside.d / 2 - m);
    desired.y = Math.min(desired.y, inside.platformH + inside.wallH - 0.4);
    return;
  }
  const solids = [
    ...BUILDINGS.map((b) => ({ x0: b.cx - b.w / 2 - 1.2, x1: b.cx + b.w / 2 + 1.2, z0: b.cz - b.d / 2 - 1.2, z1: b.cz + b.d / 2 + 1.2, top: b.platformH + b.wallH + b.d * 0.3 })),
    ...[COURTYARD.bell, COURTYARD.drum].map((t) => ({ x0: t.x - 3.6, x1: t.x + 3.6, z0: t.z - 3.6, z1: t.z + 3.6, top: 8 })),
  ];
  const dir = desired.clone().sub(target);
  const len = dir.length();
  const steps = Math.ceil(len / 0.25);
  for (let i = 1; i <= steps; i++) {
    const p = target.clone().addScaledVector(dir, i / steps);
    if (solids.some((b) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y < b.top)) {
      desired.copy(target).addScaledVector(dir, Math.max(0.15, (i - 1) / steps));
      return;
    }
  }
}

import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { local, useStore, now, mySession } from '../store';
import { Avatar } from './Avatar';
import { COLLIDERS, THRESHOLDS, OUTER, floorY, CHANTANG, BUILDINGS, COURTYARD, type Collider } from './plan';
import { LAYOUT, zoneAt, inBox } from '../../../shared/layout';
import { phaseAt } from '../../../shared/session';
import { sessionPose, walkPhase } from './choreo';
import { sendMove } from '../net';

/** 键盘与触控摇杆共用的输入 */
export const input = { fx: 0, fz: 0, keys: new Set<string>() };

const R = 0.35;
const SPEED = 2.6; // 米/秒：寺院里缓步慢行

function collide(x: number, z: number, extra: Collider[]): { x: number; z: number; hit?: Collider } {
  let hit: Collider | undefined;
  for (const c of [...COLLIDERS, ...extra]) {
    if (x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R) {
      const dl = x - (c.x0 - R), dr = c.x1 + R - x, dt = z - (c.z0 - R), db = c.z1 + R - z;
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) x = c.x0 - R; else if (m === dr) x = c.x1 + R; else if (m === dt) z = c.z0 - R; else z = c.z1 + R;
      hit = c;
    }
  }
  // 不走出寺院太远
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
    return [{ ...CHANTANG.door, msg: '坐香中，请等下一支香' }, { x0: LAYOUT.chantang.cx - LAYOUT.chantang.w / 2 - 0.5, x1: LAYOUT.chantang.cx - LAYOUT.chantang.w / 2 + 0.5,
      z0: LAYOUT.chantang.cz + 4.8, z1: LAYOUT.chantang.cz + 6.4, msg: '坐香中，请等下一支香' }];
  }
  return [];
}

export function Player() {
  const group = useRef<THREE.Group>(null);
  const walkPh = useRef(0);
  const { camera, gl } = useThree();
  const avatar = useStore((s) => s.avatar);
  const animRef = useRef(local.anim);
  const [animState, setAnimState] = useState(local.anim);
  const lastMsgAt = useRef(0);

  // 相机：拖动旋转，滚轮或双指缩放
  useEffect(() => {
    const el = gl.domElement;
    let drag: { id: number; x: number; y: number } | null = null;
    const pinch = new Map<number, { x: number; y: number }>();
    let pinchD = 0;
    const down = (e: PointerEvent) => {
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
    const up = (e: PointerEvent) => { pinch.delete(e.pointerId); if (drag?.id === e.pointerId) drag = null; };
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
  }, [gl]);

  const camPos = useRef(new THREE.Vector3(0, 5, 60));
  const camLook = useRef(new THREE.Vector3());

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.1, dtRaw);
    const st = useStore.getState();
    const g = group.current!;
    const t = now();

    if (local.teleport) {
      local.x = local.teleport.x; local.z = local.teleport.z; local.ry = local.teleport.ry;
      local.camYaw = local.ry + Math.PI; local.teleport = null;
      camPos.current.set(local.x, 6, local.z + 6);
    }

    const sess = mySession();
    const pose = sess ? sessionPose(sess.plan, sess.seat, sess.seats, t) : null;
    let anim = local.anim;

    if (pose) {
      local.locked = true;
      local.x = pose.x; local.z = pose.z; local.ry = pose.ry; local.y = pose.y; anim = pose.anim;
      if (anim === 'walk') walkPh.current = walkPhase(sess!.plan, t);
    } else {
      if (local.locked) { local.locked = false; local.anim = 'idle'; local.y = floorY(local.x, local.z); }
      let fx = input.fx, fz = input.fz;
      const k = input.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) fz -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fz += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
      const len = Math.hypot(fx, fz);
      const busy = performance.now() < local.animUntil;
      const sittingStill = local.anim === 'sit' && len < 0.1;
      if (len > 0.1 && !st.chanting) {
        if (len > 1) { fx /= len; fz /= len; }
        // 相对相机方向移动
        const yaw = local.camYaw;
        const wx = fx * Math.cos(yaw) + fz * Math.sin(yaw);
        const wz = -fx * Math.sin(yaw) + fz * Math.cos(yaw);
        const sp = SPEED * Math.min(1, len);
        const res = collide(local.x + wx * sp * dt, local.z + wz * sp * dt, chantangBlocker());
        if (res.hit?.msg && performance.now() - lastMsgAt.current > 4000) { st.say(res.hit.msg); lastMsgAt.current = performance.now(); }
        local.x = res.x; local.z = res.z;
        const target = Math.atan2(wx, wz);
        let d = target - local.ry; d = Math.atan2(Math.sin(d), Math.cos(d));
        local.ry += d * Math.min(1, dt * 10);
        anim = 'walk';
        walkPh.current += dt * 9 * Math.min(1, len);
      } else if (busy) {
        anim = local.anim;
      } else if (sittingStill || st.chanting) {
        anim = 'sit';
      } else {
        anim = 'idle';
        // 不站在门槛上：停在门槛处时轻轻推过去
        for (const th of THRESHOLDS) {
          if (inBox(th, local.x, local.z)) {
            const cx = (th.x0 + th.x1) / 2, cz = (th.z0 + th.z1) / 2;
            const side = th.nx !== 0 ? Math.sign(local.x - cx) || 1 : Math.sign(local.z - cz) || 1;
            if (th.nx !== 0) local.x += side * dt * 2.5; else local.z += side * dt * 2.5;
          }
        }
      }
      // 地面高度：台基；跨门槛时稍微抬脚
      let y = floorY(local.x, local.z);
      for (const th of THRESHOLDS) if (inBox(th, local.x, local.z)) y += 0.12;
      local.y = THREE.MathUtils.lerp(local.y, y, Math.min(1, dt * 12));
    }
    local.anim = anim;
    if (animRef.current !== anim) { animRef.current = anim; setAnimState(anim); }

    g.position.set(local.x, local.y, local.z);
    g.rotation.y = local.ry;

    const zone = zoneAt(local.x, local.z);
    if (zone !== st.zone) st.set({ zone });

    // 第三人称相机；室内拉近，避免穿墙
    const indoor = BUILDINGS.some((b) => b.interior && Math.abs(local.x - b.cx) < b.w / 2 && Math.abs(local.z - b.cz) < b.d / 2);
    const sitting = anim === 'sit';
    const dist = Math.min(local.camDist, zone === 'hall' ? 5.5 : indoor ? 4.5 : 14);
    // 大殿里相机放低，能仰望佛像；禅堂里稍高，能看到整堂
    const pitch = zone === 'hall' ? Math.min(local.camPitch, 0.18) : indoor ? Math.min(local.camPitch, 0.55) : local.camPitch;
    const yaw = local.camYaw;
    const target = new THREE.Vector3(local.x, local.y + (sitting ? 0.9 : 1.5) + (zone === 'hall' ? 0.6 : 0), local.z);
    const desired = new THREE.Vector3(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    fitCamera(target, desired, zone);
    camPos.current.lerp(desired, Math.min(1, dt * 6));
    camLook.current.lerp(target, Math.min(1, dt * 10));
    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);

    sendMove();
  });

  return (
    <group ref={group}>
      <Avatar avatar={avatar} anim={animState} walkPhaseRef={walkPh} />
    </group>
  );
}


/** 合掌、问讯 */
export function gesture(kind: 'heshi' | 'wenxun') {
  if (local.locked) return;
  local.anim = kind;
  local.animUntil = performance.now() + (kind === 'wenxun' ? 2400 : 3000);
}

export function teleportTo(x: number, z: number, ry: number) {
  if (local.locked) return;
  local.teleport = { x, z, ry };
}

export function inChantangDoorway(x: number, z: number) { return inBox(CHANTANG.door, x, z); }

/** 相机避让：室内不出墙，室外不穿进殿堂 */
function fitCamera(target: THREE.Vector3, desired: THREE.Vector3, zone: string) {
  void zone;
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

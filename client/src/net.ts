import { Client, Room } from 'colyseus.js';
import { useStore, local, others, type PlayerView, type AvatarConfig } from './store';
import { parseAvatar } from './world/Avatar';

let room: Room | null = null;

/** 多人服务地址：网址里的 ?server= 优先，其次是构建时的 VITE_SERVER_URL。都没有就是独修模式。 */
export function serverUrl(): string | null {
  const q = new URLSearchParams(location.search).get('server');
  return q || (import.meta.env.VITE_SERVER_URL as string | undefined) || null;
}

export async function connect(name: string, avatarCfg: AvatarConfig) {
  const avatar = JSON.stringify(avatarCfg);
  const url = serverUrl();
  const st = useStore.getState();
  if (!url) { st.set({ net: 'offline' }); return; }
  st.set({ net: 'connecting' });
  try {
    const client = new Client(url);
    room = await client.joinOrCreate('temple', { name, avatar });
    useStore.getState().set({ net: 'online' });
    bind(room);
  } catch (e) {
    console.warn('多人服务连接失败，进入独修模式', e);
    useStore.getState().set({ net: 'offline' });
    useStore.getState().say('暂时连不上多人服务，已进入独修模式');
  }
}

function bind(r: Room) {
  const state: any = r.state;
  const st = () => useStore.getState();

  const refreshSeats = () => {
    const seats: number[] = [];
    let mine = -1;
    state.players.forEach((p: any, id: string) => {
      if (p.seat >= 0) seats.push(p.seat);
      if (id === r.sessionId) mine = p.seat;
    });
    seats.sort((a, b) => a - b);
    const cur = st();
    if (mine !== cur.mySeat || seats.join() !== cur.groupSeats.join()) st().set({ mySeat: mine, groupSeats: seats });
  };

  state.players.onAdd((p: any, id: string) => {
    if (id === r.sessionId) {
      local.x = p.x; local.z = p.z; local.ry = p.ry;
      p.onChange(refreshSeats);
      return;
    }
    let rawAvatar = p.avatar;
    const v: PlayerView = { id, name: p.name, avatar: parseAvatar(p.avatar), x: p.x, z: p.z, ry: p.ry, anim: p.anim, zone: p.zone, seat: p.seat, chat: p.chat };
    others.set(id, v);
    p.onChange(() => {
      Object.assign(v, { x: p.x, z: p.z, ry: p.ry, anim: p.anim, zone: p.zone, seat: p.seat, chat: p.chat, name: p.name });
      if (p.avatar !== rawAvatar) { rawAvatar = p.avatar; v.avatar = parseAvatar(p.avatar); st().set({ othersVersion: st().othersVersion + 1 }); }
      refreshSeats();
    });
    st().set({ othersVersion: st().othersVersion + 1 });
    refreshSeats();
  });
  state.players.onRemove((_: any, id: string) => {
    others.delete(id);
    st().set({ othersVersion: st().othersVersion + 1 });
    refreshSeats();
  });

  state.session.onChange(() => {
    const s = state.session;
    st().set({ groupPlan: { id: s.id, startAt: s.startAt, dabanMs: s.dabanMs, xingxiangMs: s.xingxiangMs, zhijingMs: s.zhijingMs,
      zuoxiangMs: s.zuoxiangMs, kaijingMs: s.kaijingMs, mode: 'group' } });
  });
  state.listen('serverNow', (v: number) => { if (v) st().set({ serverOffset: v - Date.now() }); });

  r.onMessage('notice', (t: string) => st().say(t));
  r.onLeave(() => { st().set({ net: 'offline', groupPlan: null, mySeat: -1 }); others.clear(); st().say('与多人服务的连接已断开'); });
}

let lastSent = { x: 0, z: 0, ry: 0, anim: '' };
let lastSentAt = 0;
/** 每帧调用，有变化时最多每 100ms 发一次 */
export function sendMove() {
  if (!room) return;
  const t = performance.now();
  if (t - lastSentAt < 100) return;
  const m = { x: +local.x.toFixed(2), z: +local.z.toFixed(2), ry: +local.ry.toFixed(2), anim: local.anim };
  if (m.x === lastSent.x && m.z === lastSent.z && m.ry === lastSent.ry && m.anim === lastSent.anim) return;
  room.send('move', m);
  lastSent = m; lastSentAt = t;
}

export function sendChat(text: string) { room?.send('chat', text); }
export function joinGroupSession() { room?.send('joinSession'); }
export function leaveGroupSession() { room?.send('leaveSession'); }
export function isOnline() { return !!room && useStore.getState().net === 'online'; }

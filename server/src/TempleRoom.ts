import { Room, Client } from 'colyseus';
import { Schema, MapSchema, type } from '@colyseus/schema';
import { makePlan, phaseAt, sessionEnd, canJoin, SessionPlan } from '../../shared/session';
import { zoneAt, CHAT_ZONES, CHANTANG_SEATS, LAYOUT } from '../../shared/layout';

const ANIMS = ['idle', 'walk', 'heshi', 'wenxun', 'sit', 'step', 'libai'];

/** 形象是一段 JSON（体型、发型、服装、配饰），只做长度和格式检查 */
function cleanAvatar(s: unknown) {
  const v = String(s ?? '').slice(0, 300);
  try { const o = JSON.parse(v); return typeof o === 'object' && o ? JSON.stringify(o).slice(0, 300) : '{}'; } catch { return '{}'; }
}

export class Player extends Schema {
  @type('string') name = '';
  @type('string') avatar = '{}';
  @type('number') x = 0;
  @type('number') z = 0;
  @type('number') ry = 0;
  @type('string') anim = 'idle';
  @type('string') zone = 'shanmen';
  @type('int8') seat = -1;       // 参加当前一支香时的座位号
  @type('string') chat = '';
  @type('number') chatAt = 0;
}

export class SessionState extends Schema {
  @type('string') id = '';
  @type('number') startAt = 0;
  @type('number') dabanMs = 0;
  @type('number') xingxiangMs = 0;
  @type('number') zhijingMs = 0;
  @type('number') zuoxiangMs = 0;
  @type('number') kaijingMs = 0;
}

export class TempleState extends Schema {
  @type({ map: Player }) players = new MapSchema<Player>();
  @type(SessionState) session = new SessionState();
  @type('number') serverNow = 0;
}

// 全站定时共修的排程：每支香之间休息若干分钟。可用环境变量调成演示速度。
const SIT_MIN = Number(process.env.SIT_MIN ?? 30);
const XING_MIN = Number(process.env.XING_MIN ?? 5);
const GAP_MIN = Number(process.env.GAP_MIN ?? 10);
const QUICK = process.env.QUICK === '1';

export class TempleRoom extends Room<TempleState> {
  maxClients = 200;
  private lastChat = new Map<string, number>();

  onCreate() {
    this.setState(new TempleState());
    this.setPatchRate(100); // 10Hz 足够：慢慢走路的寺院
    this.scheduleNext(Date.now() + 20_000);
    this.setSimulationInterval(() => this.tick(), 1000);

    this.onMessage('move', (client, m: { x: number; z: number; ry: number; anim: string }) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !isFinite(m.x) || !isFinite(m.z)) return;
      // 简单的边界检查，防止乱传坐标
      const w = LAYOUT.wall;
      p.x = clamp(m.x, w.x0 - 30, w.x1 + 30);
      p.z = clamp(m.z, w.z0 - 30, w.z1 + 30);
      p.ry = Number(m.ry) || 0;
      p.anim = ANIMS.includes(m.anim) ? m.anim : 'idle';
      p.zone = zoneAt(p.x, p.z);
    });

    this.onMessage('chat', (client, text: string) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      if (!CHAT_ZONES.includes(p.zone as any)) return; // 殿内、禅堂止语
      const now = Date.now();
      if (now - (this.lastChat.get(client.sessionId) ?? 0) < 3000) return;
      this.lastChat.set(client.sessionId, now);
      p.chat = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      p.chatAt = now;
    });

    this.onMessage('joinSession', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.seat >= 0) return;
      if (!canJoin(this.plan(), Date.now())) { client.send('notice', '坐香已经开始，请等下一支香'); return; }
      const taken = new Set<number>();
      this.state.players.forEach((q) => q.seat >= 0 && taken.add(q.seat));
      const seat = CHANTANG_SEATS.findIndex((_, i) => !taken.has(i));
      if (seat < 0) { client.send('notice', '禅堂已满，请等下一支香'); return; }
      p.seat = seat;
    });

    this.onMessage('leaveSession', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (p) p.seat = -1;
    });
  }

  onJoin(client: Client, opts: { name?: string; avatar?: string }) {
    const p = new Player();
    p.name = String(opts?.name ?? '').trim().slice(0, 12) || '居士';
    p.avatar = cleanAvatar(opts?.avatar);
    p.x = LAYOUT.spawn.x + (Math.random() - 0.5) * 4;
    p.z = LAYOUT.spawn.z + Math.random() * 2;
    p.ry = Math.PI;
    this.state.players.set(client.sessionId, p);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.lastChat.delete(client.sessionId);
  }

  private plan(): SessionPlan {
    const s = this.state.session;
    return { id: s.id, startAt: s.startAt, dabanMs: s.dabanMs, xingxiangMs: s.xingxiangMs, zhijingMs: s.zhijingMs,
      zuoxiangMs: s.zuoxiangMs, kaijingMs: s.kaijingMs, mode: 'group' };
  }

  private scheduleNext(startAt: number) {
    const plan = makePlan({ id: 'g' + startAt, startAt, sitMin: SIT_MIN, xingxiangMin: XING_MIN, mode: 'group', quick: QUICK });
    const s = this.state.session;
    Object.assign(s, { id: plan.id, startAt: plan.startAt, dabanMs: plan.dabanMs, xingxiangMs: plan.xingxiangMs,
      zhijingMs: plan.zhijingMs, zuoxiangMs: plan.zuoxiangMs, kaijingMs: plan.kaijingMs });
    this.state.players.forEach((p) => (p.seat = -1));
  }

  private tick() {
    const now = Date.now();
    this.state.serverNow = now;
    const plan = this.plan();
    const info = phaseAt(plan, now);
    if (info?.phase === 'done') this.scheduleNext(sessionEnd(plan) + (QUICK ? 30_000 : GAP_MIN * 60_000));
    // 清除过期的聊天气泡
    this.state.players.forEach((p) => { if (p.chat && now - p.chatAt > 8000) p.chat = ''; });
  }
}

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }

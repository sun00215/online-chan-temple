// 声音：三路分开调节 —— 环境（风、山林、流水）、诵经（诵经及伴奏木鱼）、法器（钟、板、香板、引磬、木鱼）。
// 全部用真实录音（CC0 / 公有领域），出处见 CREDITS，设置面板里逐条署名。
// 录音没加载成功时，退回 Web Audio 合成的占位音，保证流程不断。
import { useStore, local } from './store';
import { zoneAt } from '../../shared/layout';
import bellUrl from './assets/sounds/bell.mp3?url';
import banUrl from './assets/sounds/ban.mp3?url';
import xiangbanUrl from './assets/sounds/xiangban.mp3?url';
import yinqingUrl from './assets/sounds/yinqing.mp3?url';
import muyuUrl from './assets/sounds/muyu.mp3?url';
import drumUrl from './assets/sounds/drum.mp3?url';
import beadUrl from './assets/sounds/bead.mp3?url';
import qingUrl from './assets/sounds/qing.mp3?url';
import windUrl from './assets/sounds/wind-in-trees.mp3?url';
import forestUrl from './assets/sounds/quiet-forest.mp3?url';
import streamUrl from './assets/sounds/mountain-stream.mp3?url';

export type SoundName = 'bell' | 'ban' | 'xiangban' | 'yinqing' | 'muyu' | 'drum' | 'bead' | 'qing' | 'meow' | 'purr';
export type Channel = 'ambient' | 'chant' | 'faqi';

const SAMPLES: Partial<Record<SoundName, string>> = { bell: bellUrl, ban: banUrl, xiangban: xiangbanUrl, yinqing: yinqingUrl, muyu: muyuUrl, drum: drumUrl, bead: beadUrl, qing: qingUrl };
const AMBIENT = { wind: windUrl, forest: forestUrl, stream: streamUrl };

/** 声音出处（设置面板逐条显示）。改了录音请同步改这里。 */
export const CREDITS = [
  { what: '大钟', src: 'VCSL 管钟 D3（降一个八度、加殿堂回声）', author: 'Versilian Studios（Sam Gossner）', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '引磬', src: 'VCSL 尼泊尔手铃（铜磬）', author: 'Versilian Studios', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '木鱼', src: 'VCSL 木制裂缝鼓（高音）', author: 'Versilian Studios', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '板', src: 'VCSL 木鱼板（降低音高）', author: 'Versilian Studios', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '香板', src: 'VCSL 拍板', author: 'Versilian Studios', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '鼓', src: 'VCSL 木制裂缝鼓（低音，降低音高、加回声）', author: 'Versilian Studios', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '大磬', src: 'VCSL 锣（升高音高）', author: 'Versilian Studios', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '念珠', src: 'VCSL 木块轻击', author: 'Versilian Studios', license: 'CC0 1.0', url: 'https://github.com/sgossner/VCSL' },
  { what: '林间风声', src: '245286 dbspin grunewald.wav', author: 'dbspin', license: 'CC0 1.0', url: 'https://commons.wikimedia.org/wiki/File:245286_dbspin_grunewald.wav' },
  { what: '山林', src: '20090610 0 ambience.ogg', author: 'nille', license: '公有领域', url: 'https://commons.wikimedia.org/wiki/File:20090610_0_ambience.ogg' },
  { what: '流水', src: 'Snowmelt flowing into lake at Okanagan Mountain Provincial Park', author: 'Extemporalist', license: 'CC0 1.0', url: 'https://commons.wikimedia.org/wiki/File:Snowmelt_flowing_into_lake_at_Okanagan_Mountain_Provincial_Park.flac' },
];
export const CREDITS_NOTE = '环境声取自 brown-noise-library 整理的维基共享资源录音；所有录音都剪成 30 秒以内的循环或单声，调整了响度。诵经实录还在挑选（需寺院授权），目前诵经一路只有木鱼伴奏。';

// 设置的类型与读写放在 store.ts（避免循环导入时 DEFAULTS 未初始化）
export { loadSound, saveSound } from './store';
export type { SoundSettings } from './store';
import { saveSound } from './store';

// ---- 混音 ----
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const bus: Partial<Record<Channel, GainNode>> = {};
const buffers = new Map<string, AudioBuffer>();
let ambientNodes: { wind: GainNode; forest: GainNode; stream: GainNode; filter: BiquadFilterNode } | null = null;

const VOL_SCALE: Record<Channel, number> = { ambient: 1.6, chant: 1.3, faqi: 1.3 };

function load(name: string, url: string) {
  return fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((buf) => { buffers.set(name, buf); return buf; });
}

export function unlockAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    for (const ch of ['ambient', 'chant', 'faqi'] as Channel[]) { const g = ctx.createGain(); g.connect(master); bus[ch] = g; }
    for (const [name, url] of Object.entries(SAMPLES)) load(name, url!).catch(() => {});
    startAmbient();
    applySettings();
    document.addEventListener('visibilitychange', onVisibility);
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
}

/** 设置改了以后调用：更新三路音量 */
export function applySettings() {
  if (!ctx || !master) return;
  const s = useStore.getState().soundSettings;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(s.on ? 1 : 0, t, 0.15);
  for (const ch of ['ambient', 'chant', 'faqi'] as Channel[]) {
    const on = s[(ch + 'On') as 'ambientOn'];
    bus[ch]!.gain.setTargetAtTime(on ? s[ch] * VOL_SCALE[ch] : 0, t, 0.1);
  }
  saveSound(s);
}

function onVisibility() {
  if (!ctx) return;
  const st = useStore.getState();
  // 静坐、一支香时默认保持（开静的引磬要听得到）；平时按设置
  const keep = st.soundSettings.background || !!st.selfSit || !!st.soloPlan || st.mySeat >= 0;
  if (document.hidden && !keep) ctx.suspend();
  else if (!document.hidden && !st.resting) ctx.resume(); // 回来时先显示“暂歇片刻”，点继续再出声
}

function loopSource(buf: AudioBuffer, out: AudioNode, offset = 0) {
  const src = ctx!.createBufferSource();
  src.buffer = buf; src.loop = true;
  // mp3 编码首尾有几十毫秒的空白，循环点往里收一点
  src.loopStart = 0.06; src.loopEnd = buf.duration - 0.06;
  src.connect(out); src.start(0, offset % buf.duration);
}

function startAmbient() {
  const c = ctx!;
  const filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 18000;
  filter.connect(bus.ambient!);
  const mk = (v: number) => { const g = c.createGain(); g.gain.value = v; g.connect(filter); return g; };
  const nodes = { wind: mk(0.8), forest: mk(0.9), stream: mk(0), filter };
  ambientNodes = nodes;
  load('amb-wind', AMBIENT.wind).then((b) => loopSource(b, nodes.wind, 7)).catch(() => {});
  load('amb-forest', AMBIENT.forest).then((b) => loopSource(b, nodes.forest)).catch(() => {});
  load('amb-stream', AMBIENT.stream).then((b) => loopSource(b, nodes.stream)).catch(() => {});
}

/** 每帧（或每隔一会儿）按人物位置调环境声：殿内闷一些，靠近放生池能听到流水 */
export function updateAmbient(pond: { x: number; z: number }) {
  if (!ctx || !ambientNodes) return;
  const zone = zoneAt(local.x, local.z);
  const indoor = zone === 'hall' || zone === 'chantang' || zone === 'tianwang';
  const t = ctx.currentTime;
  ambientNodes.filter.frequency.setTargetAtTime(indoor ? 900 : 18000, t, 0.6);
  ambientNodes.wind.gain.setTargetAtTime(indoor ? 0.35 : 0.8, t, 0.6);
  ambientNodes.forest.gain.setTargetAtTime(indoor ? 0.3 : 0.9, t, 0.6);
  const d = Math.hypot(local.x - pond.x, local.z - pond.z);
  ambientNodes.stream.gain.setTargetAtTime(indoor ? 0 : Math.max(0, 1 - d / 14) * 0.9, t, 0.4);
}

export function play(name: SoundName, when = 0, channel: Channel = 'faqi', rate = 1) {
  if (!ctx || !bus[channel]) return;
  const t = ctx.currentTime + when;
  const buf = buffers.get(name);
  if (buf) {
    const src = ctx.createBufferSource();
    src.buffer = buf; src.playbackRate.value = rate; src.connect(bus[channel]!); src.start(t);
    return;
  }
  SYNTH[name](ctx, bus[channel]!, t);
}

/** 打板：几下慢板，渐快成一阵，再收三下 */
export function playBanSequence() {
  const times: number[] = [0, 1.6, 3.0];
  let t = 4.2, gap = 0.9;
  while (gap > 0.12) { times.push(t); t += gap; gap *= 0.82; }
  t += 0.8;
  times.push(t, t + 1.2, t + 2.4);
  times.forEach((w, i) => play('ban', w, 'faqi', 1 + ((i * 7) % 5) * 0.01));
}

/** 大钟：几声，引杵宜缓 */
export function playBells(n = 3) {
  for (let i = 0; i < n; i++) play('bell', i * 6);
}

// ---- 合成占位音（录音加载失败时用） ----
type Synth = (c: AudioContext, out: AudioNode, t: number) => void;

function env(c: AudioContext, out: AudioNode, t: number, peak: number, decay: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  g.connect(out);
  return g;
}

function osc(c: AudioContext, out: AudioNode, t: number, freq: number, dur: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  o.connect(out); o.start(t); o.stop(t + dur);
  return o;
}

function noise(c: AudioContext, dur: number) {
  const len = Math.floor(c.sampleRate * dur);
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = b;
  return s;
}

const SYNTH: Record<SoundName, Synth> = {
  bell(c, out, t) {
    const base = 82;
    const partials: [number, number, number][] = [[0.5, 0.5, 14], [1, 0.45, 11], [1.183, 0.3, 9], [1.506, 0.22, 7], [2.0, 0.2, 6], [2.74, 0.1, 4], [3.76, 0.06, 3]];
    for (const [r, a, d] of partials) { const g = env(c, out, t, a * 0.5, d); osc(c, g, t, base * r, d); osc(c, g, t, base * r * 1.003, d); }
  },
  ban(c, out, t) {
    const n = noise(c, 0.12);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 750; f.Q.value = 6;
    n.connect(f); f.connect(env(c, out, t, 0.9, 0.12)); n.start(t);
  },
  xiangban(c, out, t) {
    const n = noise(c, 0.08);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 3;
    n.connect(f); f.connect(env(c, out, t, 1.0, 0.08)); n.start(t);
  },
  yinqing(c, out, t) {
    const partials: [number, number, number][] = [[1, 0.35, 4.5], [2.32, 0.18, 3], [4.25, 0.08, 1.8], [6.1, 0.04, 1]];
    for (const [r, a, d] of partials) osc(c, env(c, out, t, a, d), t, 1250 * r, d);
  },
  drum(c, out, t) {
    const g = env(c, out, t, 0.9, 0.9);
    const o = osc(c, g, t, 90, 1); o.frequency.exponentialRampToValueAtTime(55, t + 0.5);
  },
  bead(c, out, t) {
    const n = noise(c, 0.03);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 4;
    n.connect(f); f.connect(env(c, out, t, 0.4, 0.04)); n.start(t);
  },
  qing(c, out, t) {
    const partials: [number, number, number][] = [[1, 0.35, 6], [2.7, 0.15, 4], [5.1, 0.06, 2]];
    for (const [r, a, d] of partials) osc(c, env(c, out, t, a, d), t, 420 * r, d);
  },
  // 小猫叫声：合成（先升后降的“喵”），没有录音
  meow(c, out, t) {
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.06); g.gain.setValueAtTime(0.25, t + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1700, t + 0.2); f.frequency.linearRampToValueAtTime(800, t + 0.6);
    f.connect(g); g.connect(out);
    const o = osc(c, f, t, 520, 0.65, 'sawtooth');
    o.frequency.linearRampToValueAtTime(760, t + 0.18); o.frequency.linearRampToValueAtTime(480, t + 0.62);
  },
  purr(c, out, t) {
    const n = noise(c, 1.6);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.2); g.gain.linearRampToValueAtTime(0.0001, t + 1.6);
    const am = c.createGain(); am.gain.value = 0.5;
    const lfo = c.createOscillator(); lfo.frequency.value = 24; const lg = c.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(am.gain); lfo.start(t); lfo.stop(t + 1.6);
    n.connect(f); f.connect(am); am.connect(g); g.connect(out); n.start(t);
  },
  muyu(c, out, t) {
    const g = env(c, out, t, 0.6, 0.18);
    const o = osc(c, g, t, 420, 0.2); o.frequency.exponentialRampToValueAtTime(300, t + 0.15);
  },
};

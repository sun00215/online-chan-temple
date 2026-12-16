// 法器声音。
// 注意：这里全部是用 Web Audio 临时合成的占位声音，只用来跑通流程。
// 调研要求钟、板、引磬、木鱼用真实法器录音；拿到录音后放进 public/sounds/，
// 在 SAMPLES 里填上文件名，就会优先播放录音。
import { useStore } from './store';

const SAMPLES: Partial<Record<SoundName, string>> = {
  // bell: 'sounds/bell.mp3',
  // ban: 'sounds/ban.mp3',
  // xiangban: 'sounds/xiangban.mp3',
  // yinqing: 'sounds/yinqing.mp3',
  // muyu: 'sounds/muyu.mp3',
};

export type SoundName = 'bell' | 'ban' | 'xiangban' | 'yinqing' | 'muyu';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>();

export function unlockAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    for (const [name, url] of Object.entries(SAMPLES)) {
      fetch(url!).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((buf) => buffers.set(name, buf)).catch(() => {});
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function play(name: SoundName, when = 0) {
  if (!ctx || !master || !useStore.getState().sound) return;
  const t = ctx.currentTime + when;
  const buf = buffers.get(name);
  if (buf) {
    const src = ctx.createBufferSource();
    src.buffer = buf; src.connect(master); src.start(t);
    return;
  }
  SYNTH[name](ctx, master, t);
}

/** 打板：几下慢板，渐快成一阵，再收三下 */
export function playBanSequence() {
  const times: number[] = [0, 1.6, 3.0];
  let t = 4.2, gap = 0.9;
  while (gap > 0.12) { times.push(t); t += gap; gap *= 0.82; }
  t += 0.8;
  times.push(t, t + 1.2, t + 2.4);
  times.forEach((w) => play('ban', w));
}

/** 大钟：几声，引杵宜缓 */
export function playBells(n = 3) {
  for (let i = 0; i < n; i++) play('bell', i * 6);
}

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
    // 低沉的铜钟：几组不谐和泛音，衰减很长
    const base = 82;
    const partials: [number, number, number][] = [[0.5, 0.5, 14], [1, 0.45, 11], [1.183, 0.3, 9], [1.506, 0.22, 7], [2.0, 0.2, 6], [2.74, 0.1, 4], [3.76, 0.06, 3]];
    for (const [r, a, d] of partials) {
      const g = env(c, out, t, a * 0.5, d);
      osc(c, g, t, base * r, d);
      osc(c, g, t, base * r * 1.003, d); // 轻微拍频，模拟钟声的“嗡”
    }
    const n = noise(c, 0.08); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
    n.connect(f); f.connect(env(c, out, t, 0.3, 0.1)); n.start(t);
  },
  ban(c, out, t) {
    // 木板：短促的木头声
    const n = noise(c, 0.12);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 750; f.Q.value = 6;
    n.connect(f); f.connect(env(c, out, t, 0.9, 0.12)); n.start(t);
    const g = env(c, out, t, 0.35, 0.09);
    const o = osc(c, g, t, 520, 0.1, 'triangle'); o.frequency.exponentialRampToValueAtTime(380, t + 0.08);
  },
  xiangban(c, out, t) {
    // 香板拍在单板上：更亮、更脆的一声
    const n = noise(c, 0.08);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 3;
    n.connect(f); f.connect(env(c, out, t, 1.0, 0.08)); n.start(t);
    osc(c, env(c, out, t, 0.25, 0.06), t, 900, 0.07, 'triangle');
  },
  yinqing(c, out, t) {
    // 引磬：清亮的小铜磬
    const partials: [number, number, number][] = [[1, 0.35, 4.5], [2.32, 0.18, 3], [4.25, 0.08, 1.8], [6.1, 0.04, 1]];
    for (const [r, a, d] of partials) osc(c, env(c, out, t, a, d), t, 1250 * r, d);
  },
  muyu(c, out, t) {
    // 木鱼：空心的“笃”
    const g = env(c, out, t, 0.6, 0.18);
    const o = osc(c, g, t, 420, 0.2); o.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    const n = noise(c, 0.03); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200;
    n.connect(f); f.connect(env(c, out, t, 0.25, 0.03)); n.start(t);
  },
};

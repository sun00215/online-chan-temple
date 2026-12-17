// 轻量计数：今天礼了几拜、拨了几颗念珠。只存在自己浏览器里，只给自己看，没有排行。
type Key = 'libai' | 'mala' | 'muyu' | 'incense' | 'bell' | 'drum';
interface Counts { date: string; libai: number; mala: number; muyu: number; incense: number; bell: number; drum: number }

function today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }

let cur: Counts | null = null;
function load(): Counts {
  if (cur && cur.date === today()) return cur;
  try {
    const v = JSON.parse(localStorage.getItem('chan.count') ?? '');
    if (v.date === today()) return (cur = { libai: 0, mala: 0, muyu: 0, incense: 0, bell: 0, drum: 0, ...v });
  } catch { /* 第一次 */ }
  return (cur = { date: today(), libai: 0, mala: 0, muyu: 0, incense: 0, bell: 0, drum: 0 });
}

export function getCount(k: Key) { return load()[k]; }
export function addCount(k: Key, n = 1) {
  const c = load(); c[k] += n;
  try { localStorage.setItem('chan.count', JSON.stringify(c)); } catch { /* 无痕模式 */ }
  return c[k];
}

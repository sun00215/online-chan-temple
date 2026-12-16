import * as THREE from 'three';

/**
 * 庑殿/歇山式屋顶的简化版：四坡、坡面下凹、檐角起翘。
 * w、d 为檐口外沿尺寸，h 为屋脊高度，lift 为檐角起翘高度。
 */
export function hipRoof(w: number, d: number, h: number, lift = 0.5, nu = 14, nv = 8) {
  const rx = Math.max(0.01, (w - d) / 2);
  const hw = w / 2, hd = d / 2;
  const faces: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    // [檐口起点, 檐口终点, 屋脊起点, 屋脊终点]
    [v(-hw, hd), v(hw, hd), v(-rx, 0, h), v(rx, 0, h)],     // 南
    [v(hw, -hd), v(-hw, -hd), v(rx, 0, h), v(-rx, 0, h)],   // 北
    [v(hw, hd), v(hw, -hd), v(rx, 0, h), v(rx, 0, h)],      // 东
    [v(-hw, -hd), v(-hw, hd), v(-rx, 0, h), v(-rx, 0, h)],  // 西
  ];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [ea, eb, ra, rb] of faces) {
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j++) {
      const t = j / nv;
      for (let i = 0; i <= nu; i++) {
        const s = i / nu;
        const e = ea.clone().lerp(eb, s);
        const r = ra.clone().lerp(rb, s);
        const p = e.clone().lerp(r, t);
        const corner = Math.pow(Math.abs(2 * s - 1), 6) * Math.pow(1 - t, 2);
        p.y = h * Math.pow(t, 1.6) + lift * corner;
        // 檐角略向外伸
        p.x *= 1 + corner * 0.04; p.z *= 1 + corner * 0.04;
        pos.push(p.x, p.y, p.z);
        uv.push((s * ea.distanceTo(eb)) / 1.2, t * 4);
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, dd = c + 1;
      idx.push(a, b, c, b, dd, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function v(x: number, z: number, y = 0) { return new THREE.Vector3(x, y, z); }

/** 瓦垄纹理：卡通化的粗瓦垄，两色交替 */
export function tileTexture(color: string) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = color; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.16)';
  for (let x = 0; x < 64; x += 16) g.fillRect(x + 11, 0, 5, 64);
  g.fillStyle = 'rgba(255,255,255,0.10)';
  for (let x = 0; x < 64; x += 16) g.fillRect(x + 2, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 门窗格扇：简化成几根粗棂条 */
export function latticeTexture(color = '#a8392e') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = color; g.fillRect(0, 0, 64, 128);
  g.fillStyle = 'rgba(255,236,200,0.20)';
  g.fillRect(8, 8, 48, 66);
  g.strokeStyle = 'rgba(60,20,10,0.55)'; g.lineWidth = 3;
  for (let x = 20; x < 56; x += 12) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x, 74); g.stroke(); }
  for (let y = 24; y < 74; y += 16) { g.beginPath(); g.moveTo(8, y); g.lineTo(56, y); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(8, 86, 48, 32);
  g.lineWidth = 4; g.strokeRect(2, 2, 60, 124);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 庭院铺地：大块方砖，细缝 */
export function stoneTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d2c7ae'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) {
    const k = Math.random() * 8;
    g.fillStyle = `rgb(${233 - k},${224 - k},${204 - k})`;
    g.fillRect(x + 1.5, y + 1.5, 29, 29);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * 坐像（占位）：用旋转体做出跏趺坐的轮廓。正式上线需换成美术按造像量度制作的模型，并请法师审定。
 */
export function seatedFigureGeometry() {
  // 从腰到颈：腰收、胸宽、肩圆，颈短
  const pts = [
    [0.0, 0.0], [0.4, 0.0], [0.38, 0.25], [0.44, 0.6], [0.5, 0.85], [0.47, 0.98], [0.32, 1.08], [0.14, 1.14], [0.12, 1.2], [0, 1.22],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 32);
}

/** 莲花座 */
export function lotusGeometry(r = 1.2) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector2(r * (0.55 + 0.45 * Math.sin(t * Math.PI * 0.9)), t * 0.6));
  }
  pts.push(new THREE.Vector2(0, 0.6));
  return new THREE.LatheGeometry(pts, 24);
}

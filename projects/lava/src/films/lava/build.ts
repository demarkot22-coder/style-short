// Small tools for building sets fast enough for a CPU renderer: one mesh per material (Batch), Lambert materials over
// the kit's painted maps (no environment light, no bump: a third of the cost of the standard ones), and the shared
// cell texture that both the lava's crust and the sea's ripples are cut from.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, PaintOpts, Surface, canvasTexture } from '../../engine/paint';
import { rng } from '../../engine/util';

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Static geometry collected per material and merged into one mesh each: 300 boxes become a handful of draws. */
export class Batch {
  private m = new Map<THREE.Material, { g: THREE.BufferGeometry[]; cast: boolean }>();
  constructor(private at = new THREE.Matrix4()) {}
  /** a new origin for what's added next (a house, a boat): positions are local to it */
  origin(x: number, y: number, z: number, ry = 0, s = 1) {
    this.at.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(s, s, s));
    return this;
  }
  add(g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, cast = true) {
    let q = g.index ? g.toNonIndexed() : g.clone();
    if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    const l = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
    q = q.applyMatrix4(l.premultiply(this.at));
    q.morphAttributes = {};
    const e = this.m.get(mat) ?? { g: [], cast };
    e.g.push(q);
    this.m.set(mat, e);
    return this;
  }
  /** a box with UVs in metres */
  box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    const o = Math.abs(x * 3.7 + z * 1.3 + y * 0.7) % 7;
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, uv.getX(f * 4 + i) * dims[f][0] + o, uv.getY(f * 4 + i) * dims[f][1]);
    return this.add(g, mat, x, y, z, rx, ry, rz);
  }
  cyl(r0: number, r1: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 14, rx = 0, ry = 0, rz = 0) {
    return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z, rx, ry, rz);
  }
  flush(parent: THREE.Object3D, receive = true) {
    const out: THREE.Mesh[] = [];
    for (const [mat, e] of this.m) {
      const g = mergeGeometries(e.g, false)!;
      const o = new THREE.Mesh(g, mat);
      o.castShadow = e.cast;
      o.receiveShadow = receive;
      parent.add(o);
      out.push(o);
    }
    this.m.clear();
    return out;
  }
}

const flatCache = new Map<string, THREE.MeshLambertMaterial>();
/** A plain painted colour. */
export function flat(color: string, o: Partial<THREE.MeshLambertMaterialParameters> = {}) {
  const k = color + JSON.stringify(o);
  let m = flatCache.get(k);
  if (!m) flatCache.set(k, (m = new THREE.MeshLambertMaterial({ color, ...o })));
  return m;
}
const paintCache = new Map<string, THREE.MeshLambertMaterial>();
/** The kit's painted surfaces as Lambert materials. */
export function painted(kind: Surface, o: PaintOpts = {}) {
  const k = kind + JSON.stringify(o);
  let m = paintCache.get(k);
  if (!m) {
    const s = paint(kind, { ...o, grime: 0 });
    paintCache.set(k, (m = new THREE.MeshLambertMaterial({ map: s.map, color: o.tint ?? '#ffffff' })));
  }
  return m;
}

/** Corrugated iron: vertical ribs with a light and a dark side, nail rows, a few rust runs. Neutral, so one map takes
 *  every house colour. */
let ribMap: THREE.CanvasTexture | null = null;
export function corrugated(color: string) {
  const k = 'rib' + color;
  let m = paintCache.get(k);
  if (m) return m;
  if (!ribMap) {
    ribMap = canvasTexture(512, 512, (c) => {
      const r = rng(77);
      c.fillStyle = '#e9e9ee';
      c.fillRect(0, 0, 512, 512);
      const n = 12;
      const w = 512 / n;
      for (let i = 0; i < n; i++) {
        const g = c.createLinearGradient(i * w, 0, (i + 1) * w, 0);
        g.addColorStop(0, 'rgba(60,50,80,0.42)');
        g.addColorStop(0.18, 'rgba(120,110,140,0.12)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
        g.addColorStop(0.8, 'rgba(150,140,170,0.12)');
        g.addColorStop(1, 'rgba(60,50,80,0.4)');
        c.fillStyle = g;
        c.fillRect(i * w, 0, w, 512);
        c.fillStyle = 'rgba(30,20,40,0.55)';
        c.fillRect(i * w - 1.5, 0, 3, 512);
      }
      for (const y of [6, 260]) {
        c.fillStyle = 'rgba(30,20,40,0.45)';
        c.fillRect(0, y, 512, 4);
        for (let i = 0; i < n; i++) {
          c.beginPath();
          c.arc((i + 0.5) * w, y + 14, 3.2, 0, 7);
          c.fill();
        }
      }
      for (let i = 0; i < 26; i++) {
        const x = r() * 512;
        const y = r() * 512;
        const l = 30 + r() * 120;
        const g = c.createLinearGradient(0, y, 0, y + l);
        g.addColorStop(0, `rgba(120,60,40,${0.12 + r() * 0.2})`);
        g.addColorStop(1, 'rgba(120,60,40,0)');
        c.fillStyle = g;
        c.fillRect(x, y, 2 + r() * 7, l);
      }
    }, [1 / 2.2, 1 / 2.2]);
  }
  paintCache.set(k, (m = new THREE.MeshLambertMaterial({ map: ribMap, color })));
  return m;
}

/** A sign: big painted words on a board, in the caption-weight font. Lines are fitted to the width. */
export function signMat(w: number, h: number, lines: { t: string; c?: string; size?: number }[], bg: string, o: { border?: string; font?: string; seed?: number } = {}) {
  const t = canvasTexture(w, h, (c) => {
    const r = rng(o.seed ?? 5);
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '40,20,30'},${0.03 + r() * 0.05})`;
      c.fillRect(r() * w, r() * h, 20 + r() * w * 0.3, 2 + r() * 8);
    }
    if (o.border) {
      c.strokeStyle = o.border;
      c.lineWidth = h * 0.05;
      c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const tot = lines.reduce((a, l) => a + (l.size ?? 1), 0);
    let y = h * 0.12;
    for (const l of lines) {
      const bh = ((l.size ?? 1) / tot) * h * 0.76;
      let fs = bh * 0.92;
      c.font = `900 ${fs}px ${o.font ?? 'CapSans'}`;
      const mw = c.measureText(l.t).width;
      if (mw > w * 0.84) fs *= (w * 0.84) / mw;
      c.font = `900 ${fs}px ${o.font ?? 'CapSans'}`;
      c.fillStyle = l.c ?? '#1b1420';
      c.fillText(l.t, w / 2, y + bh / 2 + fs * 0.04);
      y += bh;
    }
  });
  return new THREE.MeshLambertMaterial({ map: t });
}

/** The cell texture (tiles): R how far a point is from its cell's edge (0 on the seam, 1 in the middle), G the cell's own
 *  random number, B soft noise, A a second, finer set of cells' edge distance. Lava plates and sea ripples both use it. */
let cells: THREE.DataTexture | null = null;
export function cellTexture() {
  if (cells) return cells;
  const N = 512;
  const data = new Uint8Array(N * N * 4);
  const layer = (n: number, seed: number) => {
    const r = rng(seed);
    const px: number[] = [];
    const py: number[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        px.push((i + 0.15 + r() * 0.7) / n);
        py.push((j + 0.15 + r() * 0.7) / n);
      }
    const ids = px.map(() => r());
    return (x: number, y: number): [number, number] => {
      const ci = Math.floor(x * n);
      const cj = Math.floor(y * n);
      let d1 = 9;
      let d2 = 9;
      let id = 0;
      let ax = 0;
      let ay = 0;
      let bx = 0;
      let by = 0;
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const ii = (((ci + a) % n) + n) % n;
          const jj = (((cj + b) % n) + n) % n;
          const k = jj * n + ii;
          const dx = px[k] + (ci + a - ii) / n - x;
          const dy = py[k] + (cj + b - jj) / n - y;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            bx = ax;
            by = ay;
            d1 = d;
            ax = dx;
            ay = dy;
            id = ids[k];
          } else if (d < d2) {
            d2 = d;
            bx = dx;
            by = dy;
          }
        }
      // the true distance to the border between the two nearest cells
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      const ex = bx - ax;
      const ey = by - ay;
      const l = Math.hypot(ex, ey) || 1;
      return [Math.min(1, (Math.abs(mx * ex + my * ey) / l) * n * 2.4), id];
    };
  };
  const big = layer(7, 11);
  const fine = layer(17, 23);
  const r = rng(5);
  const M = 16;
  const lat = Array.from({ length: M * M }, () => r());
  const vn = (x: number, y: number, f: number) => {
    const X = x * f;
    const Y = y * f;
    const i = Math.floor(X);
    const j = Math.floor(Y);
    const s = (t: number) => t * t * (3 - 2 * t);
    const u = s(X - i);
    const v = s(Y - j);
    const g = (a: number, b: number) => lat[(((b % f) + f) % f % M) * M + ((((a % f) + f) % f) % M)];
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let x = i / N;
      let y = j / N;
      const nx = vn(x, y, 8) - 0.5;
      const ny = vn(x + 0.37, y + 0.61, 8) - 0.5;
      x = (x + nx * 0.035 + 1) % 1; // wobbly seams, not straight lines
      y = (y + ny * 0.035 + 1) % 1;
      const [a, id] = big(x, y);
      const [b] = fine(x, y);
      const k = (j * N + i) * 4;
      data[k] = a * 255;
      data[k + 1] = id * 255;
      data[k + 2] = (vn(i / N, j / N, 4) * 0.6 + vn(i / N, j / N, 16) * 0.4) * 255;
      data[k + 3] = b * 255;
    }
  cells = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  cells.wrapS = cells.wrapT = THREE.RepeatWrapping;
  cells.magFilter = THREE.LinearFilter;
  cells.minFilter = THREE.LinearMipmapLinearFilter;
  cells.generateMipmaps = true;
  cells.anisotropy = 4;
  cells.needsUpdate = true;
  return cells;
}

// ---------------------------------------------------------------- noise for geometry (CPU, a pure function of place)
const h3 = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
export function noise3(x: number, y: number, z: number) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - i);
  const v = s(y - j);
  const w = s(z - k);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  return L(
    L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v),
    L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v),
    w,
  );
}
export const fbm3 = (x: number, y: number, z: number) => noise3(x, y, z) * 0.55 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.15;

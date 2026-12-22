// Everything built once and set down many times: houses, the church, boats, pumps, bulldozers, crates, fences.
import * as THREE from 'three';
import { Batch, corrugated, fbm3, flat, painted, V } from './build';
import { canvasTexture } from '../../engine/paint';
import { clamp01, lerp, rng } from '../../engine/util';
import { planks, rock, turf } from './paints';

export const WHITE = '#f6f1ea';
export const COLOURS = { red: '#d8382e', blue: '#2f77c9', yellow: '#f5b83a', green: '#2f9a63', teal: '#24a6a4', orange: '#ee7a2c', white: '#efe9e2', plum: '#8b3f79', pink: '#ea7f8e', navy: '#2b3f7e' };
export type Colour = keyof typeof COLOURS;

let glassDay: THREE.MeshBasicMaterial | null = null;
/** Window glass, shared by every house: sky by day, a warm room after dark (film.ts sets its colour per look). */
export function glass() {
  if (!glassDay) {
    const t = canvasTexture(128, 160, (c) => {
      const g = c.createLinearGradient(0, 0, 60, 160);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#b9c8d8');
      g.addColorStop(1, '#8496b4');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 160);
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.beginPath();
      c.moveTo(14, 160);
      c.lineTo(74, 0);
      c.lineTo(100, 0);
      c.lineTo(40, 160);
      c.fill();
      c.fillStyle = '#f7efe6';
      c.fillRect(0, 0, 14, 160);
      c.fillRect(114, 0, 14, 160);
    });
    glassDay = new THREE.MeshBasicMaterial({ map: t, color: '#ffffff' });
  }
  return glassDay;
}

function gable(w: number, d: number, rise: number) {
  // a triangle prism, ridge along x, its base at y 0
  const g = new THREE.BufferGeometry();
  const hw = w / 2;
  const hd = d / 2;
  const p = [
    [-hw, 0, hd], [-hw, rise, 0], [-hw, 0, -hd],
    [hw, 0, -hd], [hw, rise, 0], [hw, 0, hd],
  ].flat();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, hd, rise, d, 0, 0, 0, hd, rise, d, 0], 2));
  g.computeVertexNormals();
  return g;
}

export interface HouseO { w?: number; d?: number; h?: number; rise?: number; wall: Colour; roof: Colour; door?: Colour; chimney?: boolean; detail?: boolean }
/** A corrugated-iron house: door and windows on its +z side, windows on the sides, a white trim, a chimney. */
export function house(b: Batch, x: number, y: number, z: number, ry: number, o: HouseO, s = 1) {
  const w = o.w ?? 6;
  const d = o.d ?? 5;
  const h = o.h ?? 3;
  const rise = o.rise ?? 2.2;
  const wall = corrugated(COLOURS[o.wall]);
  const roof = corrugated(COLOURS[o.roof]);
  const trim = flat(WHITE);
  const stone = flat('#7d6f86');
  b.origin(x, y, z, ry, s);
  b.box(w + 0.16, 0.7, d + 0.16, stone, 0, 0.1, 0);
  b.box(w, h, d, wall, 0, h / 2 + 0.3, 0);
  b.add(gable(w, d, rise), wall, 0, h + 0.3, 0);
  const slope = Math.atan2(rise, d / 2);
  const over = 0.4;
  const run = (d / 2 + over) / Math.cos(slope);
  for (const k of [1, -1]) {
    const g = new THREE.BoxGeometry(w + 0.7, 0.12, run);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 8; i < 16; i++) uv.setXY(i, uv.getX(i) * (w + 0.7), uv.getY(i) * run);
    b.add(g, roof, 0, h + 0.3 + rise / 2 - (over * Math.tan(slope)) / 2 + 0.06, (k * (d / 2 + over)) / 2, k * slope);
    // the white barge boards on the gable ends
    for (const e of [-1, 1]) b.add(new THREE.BoxGeometry(0.1, 0.24, run), trim, e * (w / 2 + 0.36), h + 0.3 + rise / 2 - (over * Math.tan(slope)) / 2, (k * (d / 2 + over)) / 2, k * slope);
  }
  b.box(w + 0.74, 0.14, 0.24, roof, 0, h + 0.3 + rise + 0.05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.16, h, 0.16, trim, (sx * w) / 2, h / 2 + 0.3, (sz * d) / 2);
  const win = (lx: number, ly: number, lz: number, rot: number, ww = 0.95, wh = 1.15) => {
    const g = new THREE.PlaneGeometry(ww, wh);
    const nx = Math.sin(rot);
    const nz = Math.cos(rot);
    b.add(g, glass(), lx + nx * 0.05, ly, lz + nz * 0.05, 0, rot, 0, 1, 1, 1, false);
    b.box(ww + 0.24, 0.13, 0.12, trim, lx + nx * 0.06, ly + wh / 2 + 0.05, lz + nz * 0.06, 0, rot);
    b.box(ww + 0.34, 0.13, 0.2, trim, lx + nx * 0.08, ly - wh / 2 - 0.05, lz + nz * 0.08, 0, rot);
    b.box(0.07, wh, 0.1, trim, lx + nx * 0.06, ly, lz + nz * 0.06, 0, rot);
    b.box(ww, 0.07, 0.1, trim, lx + nx * 0.06, ly + 0.1, lz + nz * 0.06, 0, rot);
    for (const e of [-1, 1]) b.box(0.12, wh + 0.1, 0.12, trim, lx + nx * 0.06 + Math.cos(rot) * e * (ww / 2 + 0.05), ly, lz + nz * 0.06 - Math.sin(rot) * e * (ww / 2 + 0.05), 0, rot);
  };
  const dm = flat(COLOURS[o.door ?? 'navy']);
  b.box(1.36, 2.3, 0.12, trim, 0, 1.45, d / 2 + 0.03);
  b.box(1.06, 2.06, 0.14, dm, 0, 1.36, d / 2 + 0.06);
  b.box(0.7, 0.5, 0.05, flat('#ffffff', { color: '#cfe0ee' }), 0, 1.95, d / 2 + 0.13);
  b.box(1.7, 0.28, 0.8, stone, 0, 0.14, d / 2 + 0.42);
  win(-w * 0.32, 1.95, d / 2, 0);
  win(w * 0.32, 1.95, d / 2, 0);
  win(0, h + 0.3 + rise * 0.32, d / 2 - 0.02, 0, 0.01, 0.01);
  for (const e of [-1, 1]) {
    win((e * w) / 2, 1.95, d * 0.2, (e * Math.PI) / 2);
    win((e * w) / 2, 1.95, -d * 0.22, (e * Math.PI) / 2);
    win((e * w) / 2, h + 0.3 + rise * 0.36, 0, (e * Math.PI) / 2, 0.8, 0.9);
  }
  if (o.chimney !== false) {
    b.box(0.6, 1.5, 0.6, painted('brick', { base: '#a8604e', seed: 8 }), w * 0.26, h + rise + 0.45, -d * 0.08);
    b.box(0.74, 0.14, 0.74, stone, w * 0.26, h + rise + 1.22, -d * 0.08);
  }
}

/** The white church with its steeple. */
export function church(b: Batch, x: number, y: number, z: number, ry: number, s = 1) {
  b.origin(x, y, z, ry, s);
  const wall = corrugated('#fbf7f0');
  const roof = corrugated(COLOURS.red);
  b.box(7, 4.4, 11, wall, 0, 2.2, 0);
  const g = gable(11, 7, 3.6);
  b.add(g, wall, 0, 4.4, 0, 0, Math.PI / 2, 0);
  const sl = Math.atan2(3.6, 3.5);
  const run = 3.9 / Math.cos(sl);
  for (const k of [1, -1]) b.add(new THREE.BoxGeometry(run, 0.16, 11.6), roof, (k * 3.9) / 2, 4.4 + 1.62, 0, 0, 0, -k * sl);
  b.box(3, 8.4, 3, wall, 0, 4.2, 6);
  b.add(new THREE.ConeGeometry(2.5, 5, 4), roof, 0, 10.9, 6, 0, Math.PI / 4, 0);
  b.box(0.14, 1.5, 0.14, flat('#e8b83a'), 0, 14, 6);
  b.box(0.9, 0.14, 0.14, flat('#e8b83a'), 0, 14.2, 6);
  b.box(1.5, 2.6, 0.12, flat(COLOURS.navy), 0, 1.4, 7.52);
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) b.add(new THREE.PlaneGeometry(0.9, 2), glass(), e * 3.52, 2.6, -3.4 + i * 3, 0, (e * Math.PI) / 2, 0, 1, 1, 1, false);
  b.add(new THREE.PlaneGeometry(0.9, 1.4), glass(), 0, 6.6, 7.53, 0, 0, 0, 1, 1, 1, false);
}

/** A trawler's hull: stations along its length, each a rounded V, sheer rising to the bow; bow towards +x. */
function hull(L: number, B: number, H: number, y0: number, y1: number) {
  const ns = 18;
  const nk = 10;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= ns; i++) {
    const u = i / ns;
    const w = (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (u - 0.45) / 0.55), 2.4)), 0.8) * (u < 0.12 ? lerp(0.82, 1, u / 0.12) : 1);
    const sheer = 0.16 * H + 0.75 * H * Math.pow(Math.max(0, u - 0.35) / 0.65, 2) + 0.12 * H * Math.pow(1 - u, 3);
    const rake = L * 0.09 * Math.pow(u, 6);
    for (let j = 0; j <= nk; j++) {
      const v = lerp(y0, y1, j / nk); // 0 keel .. 1 rail
      const a = Math.pow(v, 0.38);
      pos.push((u - 0.5) * L + rake * v, -H * 0.5 + v * (H + sheer), w * a);
    }
  }
  const n = pos.length / 3;
  const m = pos.slice();
  for (let i = 0; i < n; i++) m[i * 3 + 2] *= -1;
  const all = pos.concat(m);
  const q = nk + 1;
  for (let i = 0; i < ns; i++)
    for (let j = 0; j < nk; j++) {
      const a = i * q + j;
      const b = a + q;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
      idx.push(n + a, n + a + 1, n + b, n + b, n + a + 1, n + b + 1);
    }
  // the transom
  for (let j = 0; j < nk; j++) idx.push(j, j + 1, n + j, n + j, j + 1, n + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
  g.setIndex(idx);
  const f = g.toNonIndexed();
  const p = f.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([p.getX(i), p.getY(i)], i * 2);
  f.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  f.computeVertexNormals();
  return f;
}
/** A fishing boat (its own group so it can bob and sail), bow towards +x. */
export function boat(col: Colour, seed = 1, L = 9) {
  const g = new THREE.Group();
  const b = new Batch();
  const B = L * 0.34;
  const H = L * 0.2;
  b.add(hull(L, B, H, 0, 0.42), flat('#8c2f2a'));
  b.add(hull(L * 1.004, B * 1.01, H, 0.42, 0.86), flat(COLOURS[col], { side: THREE.DoubleSide }));
  b.add(hull(L * 1.012, B * 1.03, H, 0.86, 1), flat(WHITE, { side: THREE.DoubleSide }));
  const dk = planks();
  const deck = new THREE.Shape();
  deck.moveTo(-L * 0.49, -B * 0.4);
  deck.lineTo(L * 0.1, -B * 0.47);
  deck.quadraticCurveTo(L * 0.36, -B * 0.4, L * 0.5, 0);
  deck.quadraticCurveTo(L * 0.36, B * 0.4, L * 0.1, B * 0.47);
  deck.lineTo(-L * 0.49, B * 0.4);
  b.add(new THREE.ShapeGeometry(deck), dk, 0, H * 0.42, 0, -Math.PI / 2);
  const w = flat(WHITE);
  const cx = -L * 0.2;
  b.box(L * 0.24, L * 0.2, B * 0.6, w, cx, H * 0.42 + L * 0.1, 0);
  b.box(L * 0.2, L * 0.13, B * 0.5, w, cx + L * 0.01, H * 0.42 + L * 0.265, 0);
  b.box(L * 0.26, L * 0.02, B * 0.62, flat(COLOURS[col]), cx + L * 0.01, H * 0.42 + L * 0.34, 0);
  for (const e of [-1, 0, 1]) b.add(new THREE.PlaneGeometry(B * 0.13, L * 0.07), glass(), cx + L * 0.112, H * 0.42 + L * 0.275, e * B * 0.16, 0, Math.PI / 2, 0, 1, 1, 1, false);
  for (const e of [-1, 1]) for (const f of [-1, 1]) b.add(new THREE.PlaneGeometry(L * 0.06, L * 0.07), glass(), cx + f * L * 0.05, H * 0.42 + L * 0.275, e * (B * 0.25 + 0.01), 0, e > 0 ? 0 : Math.PI, 0, 1, 1, 1, false);
  const iron = flat('#3a3346');
  const yel = flat(COLOURS.yellow);
  b.cyl(L * 0.012, L * 0.016, L * 0.62, yel, L * 0.12, H * 0.42 + L * 0.31, 0, 8);
  b.cyl(L * 0.008, L * 0.012, L * 0.42, yel, L * 0.0, H * 0.42 + L * 0.44, 0, 8, 0, 0, 0.95);
  b.cyl(L * 0.01, L * 0.012, L * 0.4, iron, cx - L * 0.03, H * 0.42 + L * 0.52, 0, 8);
  b.cyl(L * 0.035, L * 0.04, L * 0.12, flat(COLOURS.orange), cx - L * 0.1, H * 0.42 + L * 0.4, 0, 12);
  for (let i = 0; i < 3; i++) b.add(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), iron, L * (0.12 + [0.18, -0.16, 0.18][i]), H * 0.42 + L * 0.3, [0, 0, 0][i], 0, 0, [0.62, -0.5, 0.62][i], L * 0.3, L * 0.72, L * 0.3);
  const r = rng(seed * 97);
  for (let i = 0; i < 5; i++) b.box(L * 0.07, L * 0.045, L * 0.07, flat([COLOURS.teal, COLOURS.yellow, '#e8eef6'][i % 3]), L * (0.0 + r() * 0.26), H * 0.42 + L * 0.025 + (i % 2) * L * 0.045, (r() - 0.5) * B * 0.5, 0, r());
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) b.add(new THREE.SphereGeometry(L * 0.022, 10, 8), flat(COLOURS.orange), L * (-0.34 + i * 0.17), H * 0.36, e * B * 0.5);
  b.flush(g);
  return g;
}

/** A pump: an engine on two wheels with a flywheel and pipes, about 1.7 m long. */
export function pump(b: Batch, x: number, y: number, z: number, ry: number, col: Colour, s = 1) {
  b.origin(x, y, z, ry, s);
  const iron = flat('#3d3548');
  const c = flat(COLOURS[col]);
  b.box(1.7, 0.12, 0.8, iron, 0, 0.42, 0);
  b.box(0.95, 0.62, 0.66, c, -0.25, 0.8, 0);
  b.box(1.0, 0.08, 0.72, flat(WHITE), -0.25, 1.13, 0);
  b.cyl(0.07, 0.07, 0.5, iron, -0.5, 1.4, 0.12, 10);
  b.cyl(0.11, 0.09, 0.1, iron, -0.5, 1.68, 0.12, 10);
  b.cyl(0.34, 0.34, 0.09, flat(COLOURS.yellow), -0.25, 0.78, 0.4, 20, Math.PI / 2);
  b.cyl(0.11, 0.11, 0.13, iron, -0.25, 0.78, 0.41, 10, Math.PI / 2);
  b.cyl(0.26, 0.26, 0.42, flat('#c8ccd8'), 0.5, 0.74, 0, 16, 0, 0, Math.PI / 2);
  b.cyl(0.1, 0.1, 0.5, iron, 0.55, 1.1, 0, 10);
  b.cyl(0.13, 0.13, 0.08, flat(COLOURS.red), 0.55, 1.36, 0, 10);
  for (const e of [-1, 1]) {
    b.cyl(0.36, 0.36, 0.12, iron, 0.05, 0.36, e * 0.5, 18, Math.PI / 2);
    b.cyl(0.18, 0.18, 0.14, flat(COLOURS.yellow), 0.05, 0.36, e * 0.5, 14, Math.PI / 2);
  }
  b.box(0.7, 0.07, 0.07, iron, 1.1, 0.42, 0);
}

/** A water cannon: `stand` holds the tripod and swivel at the origin, `barrel` pivots at PIVOT and points along +y. */
export const CANNON = { pivot: 0.86, len: 1.0 };
export function cannon() {
  const iron = flat('#3d3548');
  const red = flat(COLOURS.red);
  const stand = new Batch();
  const P = V(0, CANNON.pivot, 0);
  for (let i = 0; i < 3; i++) {
    const an = 0.5 + (i * Math.PI * 2) / 3;
    const c = new THREE.CatmullRomCurve3([P, V(Math.sin(an) * 0.34, 0.42, Math.cos(an) * 0.34), V(Math.sin(an) * 0.66, 0.04, Math.cos(an) * 0.66)]);
    stand.add(new THREE.TubeGeometry(c, 4, 0.06, 7), iron);
    stand.cyl(0.13, 0.15, 0.08, iron, Math.sin(an) * 0.66, 0.05, Math.cos(an) * 0.66, 10);
  }
  stand.add(new THREE.SphereGeometry(0.21, 14, 10), flat(COLOURS.yellow), 0, CANNON.pivot, 0);
  const barrel = new Batch();
  barrel.cyl(0.13, 0.19, CANNON.len * 0.86, red, 0, CANNON.len * 0.45, 0, 14);
  barrel.cyl(0.2, 0.2, 0.09, flat(WHITE), 0, CANNON.len * 0.3, 0, 14);
  barrel.cyl(0.17, 0.17, 0.16, iron, 0, CANNON.len * 0.93, 0, 14);
  const g = new THREE.Group();
  const tube = new THREE.Group();
  stand.flush(g);
  barrel.flush(tube);
  tube.position.copy(P);
  g.add(tube);
  return { group: g, barrel: tube };
}

/** A bulldozer: tracks, cab, blade towards +x; 3.6 m long. */
export function dozer(b: Batch, x: number, y: number, z: number, ry: number, s = 1) {
  b.origin(x, y, z, ry, s);
  const y1 = flat('#f7b21c');
  const y2 = flat('#d98a12');
  const iron = flat('#3a3040');
  for (const e of [-1, 1]) {
    b.box(2.7, 0.66, 0.46, iron, 0, 0.42, e * 0.78);
    for (const f of [-1, 1]) b.cyl(0.36, 0.36, 0.48, iron, f * 1.32, 0.42, e * 0.78, 16, Math.PI / 2);
    for (let i = 0; i < 4; i++) b.cyl(0.17, 0.17, 0.5, y2, -1.0 + i * 0.66, 0.36, e * 0.78, 12, Math.PI / 2);
    b.box(1.5, 0.14, 0.12, y2, 1.25, 0.62, e * 0.98);
  }
  b.box(1.55, 0.78, 0.98, y1, 0.62, 1.14, 0);
  for (let i = 0; i < 4; i++) b.box(0.05, 0.4, 1.0, iron, 0.4 + i * 0.22, 1.2, 0);
  b.box(1.0, 0.5, 1.24, y1, -0.6, 1.0, 0);
  b.box(0.95, 1.05, 1.1, glass(), -0.62, 1.74, 0);
  for (const e of [-1, 1]) for (const f of [-1, 1]) b.box(0.1, 1.1, 0.1, y1, -0.62 + f * 0.48, 1.76, e * 0.54);
  b.box(1.25, 0.12, 1.32, y1, -0.6, 2.34, 0);
  b.cyl(0.06, 0.06, 0.8, iron, 0.85, 1.85, 0.25, 10);
  b.add(new THREE.CylinderGeometry(1.0, 1.0, 2.6, 14, 1, true, Math.PI * 0.32, Math.PI * 0.36), flat('#d9d3de', { side: THREE.DoubleSide }), 1.16, 0.72, 0, Math.PI / 2, 0, 0, 1, 1, 0.8);
}

export function crate(b: Batch, x: number, y: number, z: number, ry: number, s: number, col?: string) {
  b.origin(x, y, z, ry, s);
  b.box(1, 0.7, 1, col ? flat(col) : planks(), 0, 0.35, 0);
  const d = flat('#4a2c26');
  for (const h of [0.06, 0.64]) b.box(1.04, 0.1, 1.04, d, 0, h, 0);
}

/** A steep hill, cliff or wall: a face that climbs an outline and curls over into a top that runs to a spine. */
export function mound(o: { outline: [number, number][]; H: (s: number, x: number, z: number) => number; R: number; spine: (x: number, z: number) => [number, number]; back: number; amp: number; freq: number; Ns?: number; Nk?: number; kf?: number; sharp?: number; seed?: number; yFreq?: number }) {
  const Ns = o.Ns ?? 90;
  const Nk = o.Nk ?? 26;
  const kf = o.kf ?? 0.6;
  const curve = new THREE.CatmullRomCurve3(o.outline.map(([x, z]) => V(x, 0, z)), false, 'centripetal');
  const len = curve.getLength();
  const P = V(0, 0, 0);
  const T = V(0, 0, 0);
  const pos: number[] = [];
  const uv: number[] = [];
  const face: number[] = [];
  const top: number[] = [];
  const sd = (o.seed ?? 0) * 13.7;
  for (let i = 0; i <= Ns; i++) {
    const s = i / Ns;
    curve.getPointAt(s, P);
    curve.getTangentAt(s, T);
    const nx = -T.z;
    const nz = T.x;
    const H = o.H(s, P.x, P.z);
    const [cx, cz] = o.spine(P.x, P.z);
    for (let j = 0; j <= Nk; j++) {
      const k = j / Nk;
      let x: number;
      let y: number;
      let z: number;
      let on: number;
      const pw = o.sharp ?? 2.6;
      if (k <= kf) {
        const a = (k / kf) * (Math.PI / 2);
        const q = o.R * Math.pow(Math.max(0, Math.cos(a)), 2 / pw);
        y = H * Math.pow(Math.sin(a), 2 / pw);
        x = P.x - nx * (o.R - q);
        z = P.z - nz * (o.R - q);
        on = Math.cos(a * 0.85);
      } else {
        const u = (k - kf) / (1 - kf);
        x = lerp(P.x - nx * o.R, cx, u);
        z = lerp(P.z - nz * o.R, cz, u);
        y = H + o.back * (1 - (1 - u) * (1 - u));
        on = 0;
      }
      const n = (fbm3(x * o.freq + sd, y * o.freq * (o.yFreq ?? 1), z * o.freq + sd * 0.7) - 0.5) * 2 * o.amp;
      x += nx * n * on;
      z += nz * n * on;
      y += (1 - on) * n * 0.45 * clamp01(k / kf);
      pos.push(x, y, z);
      if (k <= kf) uv.push(s * len, (k / kf) * (H + o.R * 0.5));
      else uv.push(x, -z);
      if (i < Ns && j < Nk) {
        const a = i * (Nk + 1) + j;
        const b = a + Nk + 1;
        ((j + 0.5) / Nk < kf * 0.94 ? face : top).push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const mk = (idx: number[], topUV: boolean) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const u2 = topUV ? pos.reduce((acc: number[], _, i) => (i % 3 === 0 ? (acc.push(pos[i], -pos[i + 2]), acc) : acc), []) : uv;
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return { face: mk(face, false), top: mk(top, true) };
}

/** Grass tufts: crossed blades drawn on cards, scattered; one mesh. */
export function tufts(b: Batch, spots: [number, number, number, number][], tint = '#ffffff') {
  const t = canvasTexture(256, 128, (c) => {
    const r = rng(12);
    for (let i = 0; i < 46; i++) {
      const x = 20 + r() * 216;
      const h = 50 + r() * 70;
      const a = (x - 128) * 0.35 + (r() - 0.5) * 30;
      c.fillStyle = ['#7cc743', '#4f9f38', '#a6da57', '#3b8437'][i % 4];
      c.strokeStyle = '#1d2a1c';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x - 6, 128);
      c.quadraticCurveTo(x + a * 0.3 - 5, 128 - h * 0.6, x + a, 128 - h);
      c.quadraticCurveTo(x + a * 0.3 + 6, 128 - h * 0.55, x + 6, 128);
      c.closePath();
      c.stroke();
      c.fill();
    }
  });
  const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, color: tint });
  for (const [x, y, z, s] of spots) for (const k of [0, 1]) b.origin(x, y, z, k * 1.5 + x, s).add(new THREE.PlaneGeometry(1.5, 0.75), m, 0, 0.34, 0, 0, 0, 0, 1, 1, 1, false);
  return m;
}
export { rock, turf };

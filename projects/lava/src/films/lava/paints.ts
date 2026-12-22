// This film's own painted grounds: volcanic ash, cliff rock, bulldozed dirt, turf, quay planks. Tiling canvases with
// ink in the joints, like the kit's paint.ts, but in the saturated colours the references use.
import * as THREE from 'three';
import { canvasTexture } from '../../engine/paint';
import { rng } from '../../engine/util';

type C = CanvasRenderingContext2D;
const N = 1024;
const cache = new Map<string, THREE.MeshLambertMaterial>();
function tiled(name: string, metres: number, draw: (c: C, r: () => number) => void, seed: number, tint = '#ffffff') {
  const key = name + tint;
  const hit = cache.get(key);
  if (hit) return hit;
  let map = (cache.get(name)?.map as THREE.Texture) ?? null;
  if (!map) {
    map = canvasTexture(N, N, (c) => draw(c, rng(seed)), [1 / metres, 1 / metres]);
    cache.set(name, new THREE.MeshLambertMaterial({ map }));
  }
  const m = new THREE.MeshLambertMaterial({ map, color: tint });
  cache.set(key, m);
  return m;
}
/** draw something at (x, y) and its wrapped copies so the tile has no seam */
function wrap(x: number, y: number, rad: number, f: (x: number, y: number) => void) {
  for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) if (x + dx > -rad && x + dx < N + rad && y + dy > -rad && y + dy < N + rad) f(x + dx, y + dy);
}
function mottle(c: C, r: () => number, n: number, r0: number, r1: number, cols: string[], a: number) {
  for (let i = 0; i < n; i++) {
    const rad = r0 + r() * (r1 - r0);
    const col = cols[Math.floor(r() * cols.length)];
    const al = a * (0.4 + 0.6 * r());
    wrap(r() * N, r() * N, rad, (x, y) => {
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, col + Math.round(al * 255).toString(16).padStart(2, '0'));
      g.addColorStop(1, col + '00');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    });
  }
}
function lump(c: C, x: number, y: number, rx: number, ry: number, ph: number, pts = 9, jag = 0.22) {
  c.beginPath();
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * 6.28318;
    const k = 1 + jag * Math.sin(a * 3 + ph) * 0.6 + jag * Math.sin(a * 5 + ph * 2.1) * 0.5;
    const px = x + Math.cos(a) * rx * k;
    const py = y + Math.sin(a) * ry * k;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.closePath();
}
function pebbles(c: C, r: () => number, n: number, s0: number, s1: number, cols: string[], ink: string, lw: number) {
  for (let i = 0; i < n; i++) {
    const s = s0 + (s1 - s0) * Math.pow(r(), 2.2);
    const col = cols[Math.floor(r() * cols.length)];
    const ph = r() * 9;
    const k = 0.6 + r() * 0.35;
    wrap(r() * N, r() * N, s * 1.6, (x, y) => {
      c.fillStyle = 'rgba(20,8,24,0.35)';
      lump(c, x + s * 0.18, y + s * 0.26, s * 1.05, s * k * 1.05, ph);
      c.fill();
      c.fillStyle = col;
      lump(c, x, y, s, s * k, ph);
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = lw * Math.min(1, s / 12);
      c.stroke();
      c.fillStyle = 'rgba(255,240,255,0.22)';
      lump(c, x - s * 0.2, y - s * 0.22 * k, s * 0.5, s * k * 0.36, ph + 1);
      c.fill();
    });
  }
}
function cracks(c: C, r: () => number, n: number, len: number, ink: string, lw: number) {
  for (let i = 0; i < n; i++) {
    let a = r() * 6.28;
    const pts: [number, number][] = [[0, 0]];
    let [x, y] = [0, 0];
    const L = len * (0.4 + r());
    for (let d = 0; d < L; d += 16) {
      a += (r() - 0.5) * 1.1;
      x += Math.cos(a) * 16;
      y += Math.sin(a) * 16;
      pts.push([x, y]);
    }
    const w = lw * (0.5 + r() * 0.8);
    wrap(r() * N, r() * N, L, (ox, oy) => {
      c.strokeStyle = ink;
      c.lineWidth = w;
      c.lineJoin = 'round';
      c.beginPath();
      pts.forEach(([px, py], k) => (k ? c.lineTo(ox + px, oy + py) : c.moveTo(ox + px, oy + py)));
      c.stroke();
    });
  }
}

/** Black sand and cinder, painted violet-grey so the ground still has colour in it. */
export const ash = (tint?: string) =>
  tiled('ash', 7, (c, r) => {
    c.fillStyle = '#75657c';
    c.fillRect(0, 0, N, N);
    mottle(c, r, 60, 90, 260, ['#8f7a92', '#5a4c66', '#a08596', '#4f4560'], 0.5);
    mottle(c, r, 260, 10, 40, ['#4a4058', '#9b86a0'], 0.35);
    cracks(c, r, 16, 260, 'rgba(38,24,48,0.55)', 4);
    pebbles(c, r, 260, 4, 24, ['#5a4e68', '#7c6c88', '#94829c', '#463c54', '#a8848a'], 'rgba(30,16,38,0.85)', 3.5);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = r() > 0.55 ? 'rgba(40,28,52,0.5)' : 'rgba(210,190,214,0.35)';
      const s = 1 + r() * 3;
      c.fillRect(r() * N, r() * N, s, s);
    }
  }, 51, tint);

/** Cliff and mountain rock: slanting strata, facets, deep ink cracks. */
export const rock = (tint?: string) =>
  tiled('rock', 16, (c, r) => {
    c.fillStyle = '#8b7280';
    c.fillRect(0, 0, N, N);
    mottle(c, r, 50, 100, 300, ['#a88a90', '#6c586e', '#b49a96', '#5c4c64'], 0.55);
    for (let i = 0; i < 26; i++) {
      const y = (i / 26) * N + (r() - 0.5) * 20;
      const h = 14 + r() * 30;
      for (const dy of [-N, 0, N]) {
        c.fillStyle = r() > 0.5 ? 'rgba(66,44,72,0.28)' : 'rgba(236,206,200,0.16)';
        c.beginPath();
        c.moveTo(0, y + dy);
        const s1 = r() * 9;
        for (let x = 0; x <= N; x += 64) c.lineTo(x, y + dy + 12 * Math.sin((x / N) * 6.28318 * 2 + s1) + 5 * Math.sin((x / N) * 6.28318 * 5 + s1 * 2));
        for (let x = N; x >= 0; x -= 64) c.lineTo(x, y + dy + h + 12 * Math.sin((x / N) * 6.28318 * 2 + s1));
        c.closePath();
        c.fill();
      }
    }
    for (let i = 0; i < 90; i++) {
      const s = 26 + r() * 70;
      const ph = r() * 9;
      const lt = r() > 0.5;
      wrap(r() * N, r() * N, s * 1.5, (x, y) => {
        c.fillStyle = lt ? 'rgba(232,200,196,0.18)' : 'rgba(54,36,62,0.22)';
        lump(c, x, y, s, s * 0.7, ph, 6, 0.35);
        c.fill();
        c.strokeStyle = 'rgba(40,22,46,0.5)';
        c.lineWidth = 3;
        c.stroke();
      });
    }
    cracks(c, r, 34, 330, 'rgba(34,18,40,0.75)', 5);
  }, 61, tint);

/** Fresh bulldozed dirt: ochre, clods, dozer tracks. */
export const dirt = (tint?: string) =>
  tiled('dirt', 6, (c, r) => {
    c.fillStyle = '#b97b45';
    c.fillRect(0, 0, N, N);
    mottle(c, r, 60, 70, 240, ['#d2965a', '#955a34', '#e0a968', '#7f4a30'], 0.5);
    for (let i = 0; i < 9; i++) {
      const y = r() * N;
      for (const dy of [-N, 0, N]) {
        c.strokeStyle = 'rgba(94,48,30,0.35)';
        c.lineWidth = 10 + r() * 14;
        c.beginPath();
        c.moveTo(0, y + dy);
        for (let x = 0; x <= N; x += 64) c.lineTo(x, y + dy + 14 * Math.sin((x / N) * 6.28318 + i));
        c.stroke();
      }
    }
    pebbles(c, r, 300, 5, 38, ['#a3683c', '#c98a50', '#86502f', '#dba466', '#8d7a78'], 'rgba(64,28,22,0.85)', 4);
    cracks(c, r, 10, 220, 'rgba(70,32,24,0.6)', 4);
  }, 71, tint);

/** Turf: bright northern grass in drawn blades. */
export const turf = (tint?: string) =>
  tiled('turf', 5, (c, r) => {
    c.fillStyle = '#5fae3a';
    c.fillRect(0, 0, N, N);
    mottle(c, r, 60, 60, 220, ['#86c94a', '#3f8a35', '#a4d65a', '#377a3a'], 0.5);
    for (let i = 0; i < 5200; i++) {
      const h = 14 + r() * 26;
      const a = (r() - 0.5) * 0.9;
      const col = ['rgba(150,214,84,0.8)', 'rgba(52,122,48,0.7)', 'rgba(108,186,64,0.8)', 'rgba(196,232,110,0.55)'][Math.floor(r() * 4)];
      wrap(r() * N, r() * N, h, (x, y) => {
        c.strokeStyle = col;
        c.lineWidth = 2 + (i % 3);
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + a * h * 0.3, y - h * 0.6, x + a * h, y - h);
        c.stroke();
      });
    }
  }, 81, tint);

/** Quay planks, sun-bleached, with ink gaps and bolts. */
export const planks = (tint?: string) =>
  tiled('planks', 3.2, (c, r) => {
    const n = 8;
    const h = N / n;
    for (let i = 0; i < n; i++) {
      const base = ['#c99a62', '#b98652', '#d6a870', '#a9784a'][Math.floor(r() * 4)];
      c.fillStyle = base;
      c.fillRect(0, i * h, N, h);
      for (let k = 0; k < 16; k++) {
        const y = i * h + 6 + r() * (h - 12);
        c.strokeStyle = r() > 0.5 ? 'rgba(96,56,34,0.35)' : 'rgba(255,226,170,0.28)';
        c.lineWidth = 1 + r() * 3;
        c.beginPath();
        c.moveTo(0, y);
        for (let x = 0; x <= N; x += 128) c.lineTo(x, y + 3 * Math.sin((x / N) * 6.28318 * 2 + k));
        c.stroke();
      }
      c.fillStyle = 'rgba(38,18,16,0.9)';
      c.fillRect(0, i * h - 3, N, 6);
      const j = r() * N;
      c.fillRect(j - 2, i * h, 5, h);
      for (const o of [-16, 16]) {
        c.beginPath();
        c.arc((j + o + N) % N, i * h + h * 0.3, 5, 0, 7);
        c.arc((j + o + N) % N, i * h + h * 0.72, 5, 0, 7);
        c.fill();
      }
    }
  }, 91, tint);

/** Street setts: warm grey stones in ink joints. */
export const setts = (tint?: string) =>
  tiled('setts', 3.4, (c, r) => {
    c.fillStyle = '#4a3c50';
    c.fillRect(0, 0, N, N);
    const n = 9;
    const s = N / n;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const off = j % 2 ? s / 2 : 0;
        const col = ['#b5a5ac', '#a08e9c', '#c6b7b4', '#93839a'][Math.floor(r() * 4)];
        const ph = r() * 9;
        wrap(i * s + off + s / 2, j * s + s / 2, s, (x, y) => {
          c.fillStyle = col;
          c.beginPath();
          c.roundRect(x - s * 0.44, y - s * 0.42, s * 0.88, s * 0.84, s * 0.16);
          c.fill();
          c.fillStyle = 'rgba(255,245,240,0.22)';
          lump(c, x - s * 0.1, y - s * 0.16, s * 0.26, s * 0.14, ph);
          c.fill();
          c.fillStyle = 'rgba(60,36,64,0.2)';
          c.fillRect(x - s * 0.4, y + s * 0.26, s * 0.8, s * 0.12);
        });
      }
  }, 101, tint);

// The Man Who Watered a Volcano: the shots, locked to the narration's words, and the engine that draws them.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Actor, Pose } from '../../engine/cast';
import { clamp01, easeInCubic, easeInOutCubic, easeInOutSine, easeOutBack, easeOutCubic, easeSnap, hash1, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { V } from './build';
import { Card, sheep, wanderer } from './cards';
import { arc, Blobs, Clouds, emit, Emitter, fountain, glowSprite, Jet, PuffAt } from './fx';
import { LavaBody, lavaMaterial, LavaRibbon } from './lava';
import { DAWN, DAY, DUSK, GOLD, Look, MORNING, NIGHT, ROOM, TRIM } from './looks';
import { dirt } from './paints';
import { NorthSky } from './sky';
import { CandleTable, daisy, TABLE_X } from './table';
import { buildCan, cannonAt, CRATER, Doorstep, Harbour, MayorWall, pumpAt, SEA_Y, Street, Volcano } from './world';
import { flat } from './build';
import { CANNON, glass } from './props';
import words from './words.json';

const D = 9 / 30; // a dissolve: 9 frames
export interface Cam { pos: THREE.Vector3; tgt: THREE.Vector3; fov?: number; roll?: number }
export interface Shot {
  id: string;
  a: number;
  b: number;
  dissolve?: boolean;
  look: Look | ((t: number) => Look);
  cam: (t: number) => Cam;
  act: (t: number, f: Film) => void;
  shutterMax?: number;
  grade?: (t: number) => Partial<Grade>;
  hand?: number;
  part?: (t: number) => Shot;
  mix?: (t: number) => { A: Shot; B: Shot; k: number } | null;
}

// ---------------------------------------------------------------- cameras
type Key = { t: number; pos: THREE.Vector3; tgt: THREE.Vector3; fov?: number; roll?: number };
/** One camera through keyframes: Catmull-Rom through the places, a monotone timing so the speed never jerks. */
function keyPath(keys: Key[]) {
  const n = keys.length;
  // the keys sit on words: if the narration is re-timed and two of them cross, say so instead of drawing nonsense
  for (let i = 1; i < n; i++) if (keys[i].t - keys[i - 1].t < 0.06) throw new Error(`camera keys ${i - 1} and ${i} are ${(keys[i].t - keys[i - 1].t).toFixed(3)} s apart (at ${keys[i].t.toFixed(2)} s)`);
  if (n === 2) {
    const [a, b] = keys;
    return (t: number): Cam => {
      const k = easeInOutSine(remap(t, a.t, b.t));
      return { pos: a.pos.clone().lerp(b.pos, k), tgt: a.tgt.clone().lerp(b.tgt, k), fov: lerp(a.fov ?? 50, b.fov ?? 50, k), roll: lerp(a.roll ?? 0, b.roll ?? 0, k) };
    };
  }
  const cp = new THREE.CatmullRomCurve3(keys.map((k) => k.pos), false, 'centripetal');
  const ct = new THREE.CatmullRomCurve3(keys.map((k) => k.tgt), false, 'centripetal');
  const xs = keys.map((k) => k.t);
  const ys = keys.map((_, i) => i / (n - 1));
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m: number[] = [d[0]];
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  m.push(d[n - 2]);
  const seg = (t: number) => {
    let i = 0;
    while (i < n - 2 && t > xs[i + 1]) i++;
    return i;
  };
  const u = (t: number) => {
    if (t <= xs[0]) return 0;
    if (t >= xs[n - 1]) return 1;
    const i = seg(t);
    const h = xs[i + 1] - xs[i];
    const s = (t - xs[i]) / h;
    return (2 * s * s * s - 3 * s * s + 1) * ys[i] + (s * s * s - 2 * s * s + s) * h * m[i] + (-2 * s * s * s + 3 * s * s) * ys[i + 1] + (s * s * s - s * s) * h * m[i + 1];
  };
  return (t: number): Cam => {
    const k = u(t);
    const i = seg(t);
    const e = easeInOutSine(remap(t, xs[i], xs[i + 1]));
    return { pos: cp.getPoint(k), tgt: ct.getPoint(k), fov: lerp(keys[i].fov ?? 50, keys[i + 1].fov ?? 50, e), roll: lerp(keys[i].roll ?? 0, keys[i + 1].roll ?? 0, e) };
  };
}
/** Handheld: a small wobble of aim and roll at 2 to 6 Hz. */
function handheld(c: Cam, t: number, k = 1) {
  const d = c.pos.distanceTo(c.tgt);
  const a = 0.0058 * k;
  const yaw = (noise1(t * 2.4, 21) + 0.6 * noise1(t * 5.5, 22)) * a;
  const pitch = (noise1(t * 2.2, 23) + 0.6 * noise1(t * 4.7, 24)) * a * 0.8;
  const fw = c.tgt.clone().sub(c.pos).normalize();
  const r = fw.clone().cross(V(0, 1, 0)).normalize();
  const u = r.clone().cross(fw).normalize();
  c.tgt = c.tgt.clone().addScaledVector(r, yaw * d).addScaledVector(u, pitch * d);
  c.roll = (c.roll ?? 0) + noise1(t * 1.2, 25) * 0.005 * k;
  return c;
}
/** An impact at t0: amp is metres at 10 m. */
function shake(c: Cam, t: number, t0: number, amp: number, decay = 5) {
  if (t < t0) return c;
  const a = amp * Math.exp(-(t - t0) * decay);
  const d = c.pos.distanceTo(c.tgt) / 10;
  c.pos = c.pos.clone().add(V(noise1(t * 26, 1) * a, noise1(t * 26, 2) * a * 0.7, 0));
  c.tgt = c.tgt.clone().add(V(noise1(t * 22, 3) * a * 1.4 * d, noise1(t * 22, 4) * a * 1.2 * d, 0));
  c.roll = (c.roll ?? 0) + noise1(t * 24, 5) * a * 0.05;
  return c;
}
/** Two shots as one camera move, centred on `at`. */
function join(A: Shot, B: Shot, at: number, blend: number, lift = 0): Shot {
  const cam = (t: number): Cam => {
    if (t <= at - blend / 2) return A.cam(t);
    if (t >= at + blend / 2) return B.cam(t);
    const k = easeInOutCubic(remap(t, at - blend / 2, at + blend / 2));
    const a = A.cam(t);
    const b = B.cam(t);
    const pos = a.pos.clone().lerp(b.pos, k);
    pos.y += lift * Math.sin(Math.PI * k);
    return { pos, tgt: a.tgt.clone().lerp(b.tgt, k), fov: lerp(a.fov ?? 50, b.fov ?? 50, k), roll: lerp(a.roll ?? 0, b.roll ?? 0, k) };
  };
  const mix = (t: number): { A: Shot; B: Shot; k: number } | null => {
    if (Math.abs(t - at) < blend / 2) return { A, B, k: easeInOutCubic(remap(t, at - blend / 2, at + blend / 2)) };
    const x = t < at ? A : B;
    return x.mix ? x.mix(t) : null;
  };
  const part = (t: number): Shot => {
    const x = t < at ? A : B;
    return x.part ? x.part(t) : x;
  };
  return { ...A, id: `${A.id} + ${B.id}`, b: B.b, cam, part, mix };
}
function joinAt(L: Shot[], id: string, at: number, blend = 0.9, lift = 0) {
  const i = L.findIndex((x) => x.id.startsWith(id));
  if (i < 0 || i + 1 >= L.length) throw new Error(`lava: no shot "${id}" to join`);
  L.splice(i, 2, join(L[i], L[i + 1], at, blend, lift));
}

// ---------------------------------------------------------------- the words we cut on
const WORDS = words as Word[];
const norm = (s: string) => s.replace(/[^A-Za-z0-9-]/g, '');
/** The nth saying of a word, capitals and all ("It" starts a sentence, "it" doesn't). */
function hit(w: string, n = 0) {
  const h = WORDS.filter((x) => norm(x.w) === norm(w))[n];
  if (!h) throw new Error(`lava: "${w}" (#${n}) is not in words.json`);
  return h;
}
const at = (w: string, n = 0) => hit(w, n).s;
const endOf = (w: string, n = 0) => hit(w, n).e;
const W = {
  because: at('because'),
  swallow: at('swallow'),
  this_: at('This'),
  exactly: at('exactly'),
  boats: at('boats'),
  if_: at('If'),
  mayor: at('mayor'),
  laughing: at('laughing'),
  let_: at('Let'),
  sprouts: endOf('sprouts'),
  keeps: at('keeps') - 0.36,
  so: at('So'),
  wall: at('wall') - 0.1,
  eight: at('eight'),
  high: at('high'),
  whole: at('whole', 1),
  cheer: at('cheer'),
  meanwhile: at('Meanwhile'),
  takes: at('takes', 1) - 0.32,
  ten: at('ten'),
  street: at('street'),
  morning: at('one', 3) - 0.12,
  can: at('watering', 1),
  but: at('But'),
  one: at('one', 4) - 0.18,
  patch: at('patch'),
  black: at('black'),
  behind: at('behind'),
  see: at('See'),
  hot: at('Hot'),
  cold: at('Cold'),
  soHe: at('So', 1),
  growing: at('growing'),
  now: at('Now'),
  forty: at('forty-three'),
  drinking: at('drinking'),
  night: at('night'),
  worried: at('mayor', 2) - 0.12,
  mines: at("Mine's"),
  then: at('Then'),
  stadium: at('stadium'),
  snaps: at('snaps'),
  comes: at('comes') - 0.12,
  straight: at('straight') - 0.06,
  it: at('It'),
  slams: at('slams'),
  dead: at('dead'),
  turns: at('So', 2),
  goes: at('goes'),
  easier: at('easier'),
  finds: at('finds'),
  last: at("mayor's"),
  end: WORDS[WORDS.length - 1].e + 0.5,
};
export const DURATION = W.end;

/** Lip sync for a line someone in the picture says: a mouth shape every 2 frames, shut between words. */
function talk(t: number, a: number, b: number) {
  if (t < a - 0.05 || t > b) return undefined;
  for (const x of WORDS) {
    if (t < x.s - 0.03 || t >= x.e) continue;
    const k = Math.floor((t - x.s + 0.03) * 15);
    const h = hash1(k * 7.3 + x.s * 41.7);
    return k === 0 ? 2 : h < 0.4 ? 3 : h < 0.65 ? 2 : h < 0.85 ? 4 : 1;
  }
  return 1;
}

// ---------------------------------------------------------------- where things are
const HERO = V(-2.1, 0, 0.4);
const HIT = V(1.7, 2.7, -8.0); // where the hose hits the lava
const NOZZLE: [number, number] = [232, 498]; // the nozzle's mouth on his drawing
const CHUNK_STOP = V(-1.2, 2.4, -22.5);

export interface Front {
  H?: number; // height of the lava's rim
  heat?: number;
  speed?: number; // creep, metres a second
  patch?: number; // radius of the black patch round HIT
  wall?: number; // 0..1: the black wall across the whole front
  back?: number;
  swell?: number;
  reach?: number; // how much further out over the water its left side has pushed
  creep?: number; // overrides the flow (metres)
}

type Who = 'hero' | 'mayor' | 't1' | 't2' | 't3' | 't4' | 't5' | 't6' | 't7' | 't8';

// ---------------------------------------------------------------- the shots
function shots(): Shot[] {
  const S: Shot[] = [];
  const quay = (f: Film, t: number, fr: Front, o: { plume?: number; sea?: number; pumps?: boolean; near?: boolean } = {}) => {
    f.show('volcano', 'harbour');
    f.harbour.pumps.visible = !!o.pumps;
    f.harbour.crates.visible = !o.pumps;
    f.harbour.near.visible = o.near ?? true;
    f.harbour.update(t);
    f.front(t, fr);
    f.eruption(t, o.plume ?? 1, o.sea ?? 1);
  };
  /** him at his place with the hose on: the water, the steam where it hits */
  const hosing = (f: Film, t: number, pose: Partial<Pose> = {}, o: { at?: THREE.Vector3; hit?: THREE.Vector3; steam?: number; up?: number; flip?: boolean } = {}) => {
    const p = o.at ?? HERO;
    f.put('hero', p, { face: 'deadpan', arms: 'hose', turn: 0.62, look: 0.3, bob: 1.6 * Math.sin(t * 21), ...pose }, o.flip);
    const a = f.cast.hero.point(NOZZLE[0], NOZZLE[1], 0.06);
    const b = o.hit ?? HIT;
    f.jet(0, t, a, b, o.up ?? 1.7, 0.055, 0.34);
    f.hiss(t, b, o.steam ?? 1);
  };

  // 1. the hook: him, the hose, the lava and the mountain in one frame, already happening
  S.push({
    id: 'hook',
    a: 0, b: W.because, look: DAY,
    cam: keyPath([
      { t: -0.2, pos: V(-1.35, 1.2, 5.2), tgt: V(-1.2, 2.3, -4), fov: 56 },
      { t: W.because + 0.2, pos: V(-1.62, 1.28, 3.7), tgt: V(-1.55, 1.9, -4), fov: 50 },
    ]),
    act: (t, f) => {
      quay(f, t, { H: 4.6, heat: 0.82, speed: 0.7 });
      hosing(f, t);
    },
  });
  // 2. over the lava's shoulder: the harbour it's about to swallow
  S.push({
    id: 'swallow',
    a: W.because, b: W.this_, look: DAY, hand: 0.6,
    cam: keyPath([
      { t: W.because - 0.2, pos: V(7.5, 13.5, -33), tgt: V(-3, 1.5, 2), fov: 54 },
      { t: W.this_ + 0.2, pos: V(1.5, 11.5, -22), tgt: V(-9, 0.4, 14), fov: 50 },
    ]),
    act: (t, f) => {
      quay(f, t, { H: 5.6, heat: 1, speed: 1.6 });
      hosing(f, t, { turn: -0.5 }, { steam: 0.8 });
    },
  });
  // 3. the only way in: over the boats, down to the water as a trawler squeezes through, and the lava lunges shut behind it
  S.push({
    id: 'way in',
    a: W.this_, b: W.mayor - 0.1, look: DAY, hand: 0.6,
    cam: keyPath([
      { t: W.this_ - 0.2, pos: V(-12.5, 9.6, 54), tgt: V(-21, 1, 18), fov: 54 },
      { t: W.exactly - 0.1, pos: V(-22.0, 7.4, 35), tgt: V(-25.6, 1.8, -10), fov: 53 },
      { t: W.if_ - 0.05, pos: V(-25.0, 3.6, 17), tgt: V(-25.2, 3.6, -26), fov: 55 },
      { t: W.if_ + 1.1, pos: V(-25.2, 2.3, 9.5), tgt: V(-24.6, 4.4, -24), fov: 60 },
      { t: W.mayor + 0.2, pos: V(-25.0, 2.5, 7.0), tgt: V(-24.0, 5.0, -24), fov: 61 },
    ]),
    act: (t, f) => {
      const c = 0.12 * smoothstep(W.exactly, W.if_, t) + 0.88 * easeInOutCubic(remap(t, W.if_ + 0.05, W.if_ + 1.35));
      const go = remap(t, W.if_ + 0.05, W.if_ + 0.6) * (1 - remap(t, W.if_ + 0.9, W.if_ + 1.7));
      quay(f, t, { H: 6.0 + 1.6 * c, heat: 1, speed: 1.4, reach: 13 * c, swell: 0.2 * c + 0.35 * go }, { sea: 0.4 });
      f.gap(t, 13 * c, keyed(t, [[W.this_, -58], [W.if_, -31], [W.if_ + 0.9, -17], [W.mayor, 0.5]]));
    },
  });
  // 4. the mayor laughs
  S.push({
    id: 'mayor laughs',
    a: W.mayor - 0.1, b: W.let_ - 0.12, look: GOLD,
    cam: keyPath([
      { t: W.mayor - 0.3, pos: V(-1.0, 1.3, 6.2), tgt: V(-1.12, 1.62, 0), fov: 48 },
      { t: W.let_, pos: V(-1.15, 1.25, 5.3), tgt: V(-1.2, 1.5, 0), fov: 46 },
    ]),
    act: (t, f) => {
      quay(f, t, { H: 5.6, heat: 0.9, speed: 0.6 });
      hosing(f, t, { turn: 0.55 });
      const k = smoothstep(W.laughing - 0.75, W.laughing - 0.4, t);
      const inn = easeOutCubic(remap(t, W.mayor - 0.35, W.mayor + 0.45));
      f.put('mayor', V(lerp(1.6, -0.42, inn), 0, 1.0), {
        face: k > 0.5 ? 'laugh' : 'shock', arms: k > 0 ? 'belly' : 'down', armsFrom: 'down', armsK: k, turn: -0.5, look: -0.6,
        walk: inn < 1 ? t * 2.2 : undefined, bob: k * 9 * Math.abs(Math.sin(t * 13)), lean: -0.1 * k * Math.abs(Math.sin(t * 6.5)), tilt: 0.1 * k * Math.sin(t * 13), emanata: k,
      });
    },
  });
  // 5. his line, close
  S.push({
    id: 'sprouts',
    a: W.let_ - 0.12, b: W.keeps, look: GOLD, shutterMax: 0.25,
    cam: (t) => {
      const k = easeSnap(remap(t, W.let_ - 0.12, W.let_ + 0.2));
      const s = remap(t, W.let_, W.keeps);
      return { pos: V(-1.15, 1.25, 5.3).lerp(V(-0.75, 1.36, 3.7 - 0.2 * s), k), tgt: V(-1.2, 1.5, 0).lerp(V(-0.5, 1.5, 1.0), k), fov: lerp(46, 43, k) };
    },
    act: (t, f) => {
      quay(f, t, { H: 5.6, heat: 0.9, speed: 0.6 });
      hosing(f, t, { turn: 0.55 });
      const p = smoothstep(W.let_ - 0.05, W.let_ + 0.3, t);
      f.put('mayor', V(-0.42, 0, 1.0), { face: 'smug', arms: 'raise', armsFrom: 'belly', armsK: p, turn: -0.45, look: -0.6, talk: talk(t, W.let_, W.sprouts) ?? 3, bob: 4 * Math.sin(t * 9), tilt: 0.06 * Math.sin(t * 7), lean: -0.05 });
    },
  });
  // 6. he just keeps watering
  S.push({
    id: 'keeps watering',
    a: W.keeps, b: W.so - 0.08, look: GOLD, shutterMax: 0.25,
    cam: keyPath([
      { t: W.keeps - 0.1, pos: V(-1.45, 1.36, 3.3), tgt: V(-1.75, 1.36, 0.4), fov: 44 },
      { t: W.so + 0.1, pos: V(-1.55, 1.34, 2.7), tgt: V(-1.8, 1.32, 0.4), fov: 42 },
    ]),
    act: (t, f) => {
      quay(f, t, { H: 5.6, heat: 0.9, speed: 0.6 });
      hosing(f, t, { turn: 0.35, look: 0, blink: Math.abs(t - W.keeps - 0.55) < 0.07 });
      f.put('mayor', V(-0.3, 0, -0.6), { face: 'laugh', arms: 'belly', turn: -0.4, bob: 8 * Math.abs(Math.sin(t * 12)), tilt: 0.08 * Math.sin(t * 12) });
    },
  });
  // 7. the real plan: up the pole, eight storeys, to the ribbon; then the town
  S.push({
    id: 'dirt wall',
    a: W.so - 0.08, b: W.meanwhile - 0.06, look: DAY, dissolve: true, hand: 0.7,
    cam: keyPath([
      { t: W.so - 0.3, pos: V(23.2, 1.5, 5.6), tgt: V(23.5, 3.1, -2), fov: 55 },
      { t: W.wall - 0.4, pos: V(26.0, 1.6, 4.9), tgt: V(26.3, 3.3, -3), fov: 54 },
      { t: W.wall + 0.3, pos: V(28.6, 3.4, 4.6), tgt: V(28.8, 5.0, -6), fov: 52 },
      { t: W.high + 0.02, pos: V(32.5, 14.5, -5.4), tgt: V(33.3, 14.5, -11), fov: 45 },
      { t: W.whole + 0.02, pos: V(32.9, 14.6, -6.6), tgt: V(33.5, 14.5, -11.4), fov: 43 },
      { t: W.cheer - 0.35, pos: V(32.2, 3.9, 17.4), tgt: V(32.2, 5.4, -6), fov: 56 },
      { t: W.meanwhile + 0.3, pos: V(32.2, 2.3, 18.4), tgt: V(32.3, 5.2, -6), fov: 57 },
    ]),
    act: (t, f) => {
      f.show('volcano', 'harbour', 'wall');
      f.harbour.pumps.visible = false;
      f.harbour.crates.visible = true;
      f.harbour.near.visible = false;
      f.harbour.update(t);
      f.front(t, { H: 5.6, heat: 0.9 });
      f.eruption(t, 1);
      f.opening(t);
    },
  });
  // 8. all the hose makes is steam: from the lava's side, the town behind him
  S.push({
    id: 'steam',
    a: W.meanwhile - 0.06, b: W.takes, look: { ...GOLD, steam: ['#f2cfae', '#8f4f7e'] }, dissolve: true, shutterMax: 0.25,
    cam: keyPath([
      { t: W.meanwhile - 0.3, pos: V(0.9, 1.45, -4.4), tgt: V(-1.9, 1.35, 1), fov: 46 },
      { t: W.takes + 0.2, pos: V(-0.1, 1.42, -3.2), tgt: V(-2.0, 1.3, 1), fov: 43 },
    ]),
    act: (t, f) => {
      f.show('harbour');
      f.harbour.pumps.visible = false;
      f.harbour.crates.visible = true;
      f.harbour.near.visible = true;
      f.harbour.update(t);
      f.front(t, { H: 5.6, heat: 0.95, speed: 0.6 });
      hosing(f, t, { turn: 0.5, look: 0.2, blink: Math.abs(t - W.takes + 0.32) < 0.07 }, { hit: V(4.2, 1.9, -4.6), up: 0.8, steam: 0, flip: true });
      f.swallow(t, W.meanwhile, W.takes);
    },
  });
  // 9. one house, ten, a whole street
  S.push({
    id: 'street',
    a: W.takes, b: W.morning, look: DUSK, hand: 0.8,
    cam: keyPath([
      { t: W.takes - 0.2, pos: V(0.0, 3.1, -3.4), tgt: V(5.7, 2.9, -16.5), fov: 52 },
      { t: W.takes + 0.95, pos: V(-0.2, 3.9, 0.4), tgt: V(5.0, 2.7, -15.5), fov: 53 },
      { t: W.ten + 0.1, pos: V(-0.2, 9.4, 13), tgt: V(1.0, 3.6, -11), fov: 54 },
      { t: W.street + 0.1, pos: V(0.2, 17.5, 28), tgt: V(0.8, 6.0, -12), fov: 54 },
      { t: W.morning + 0.3, pos: V(0.4, 20.5, 33), tgt: V(1.2, 8.0, -14), fov: 54 },
    ]),
    act: (t, f) => f.streetFire(t),
  });
  // 10. the watering can on his doorstep
  S.push({
    id: 'doorstep',
    a: W.morning, b: W.but - 0.08, look: MORNING, dissolve: true,
    cam: keyPath([
      { t: W.morning - 0.3, pos: V(-299.5, 1.5, 5.2), tgt: V(-299.98, 1.12, 0), fov: 45 },
      { t: W.can + 0.1, pos: V(-299.62, 1.3, 4.2), tgt: V(-299.96, 0.86, 0), fov: 43 },
      { t: W.but + 0.2, pos: V(-299.7, 1.25, 3.8), tgt: V(-299.94, 0.8, 0), fov: 42 },
    ]),
    act: (t, f) => {
      f.show('door');
      const o = easeOutBack(remap(t, W.morning + 0.4, W.morning + 0.8), 1.1);
      f.doorstep.door.rotation.y = -1.5 * o;
      const dn = smoothstep(W.can - 0.15, W.can + 0.25, t);
      if (t > W.morning + 0.44) f.put('hero', V(-300.04, 0.3, 0.14), { face: 'deadpan', arms: 'down', turn: 0.1 * dn, look: 0.1 * dn, tilt: 0.13 * dn, bob: 12 * dn, blink: Math.abs(t - W.can - 0.62) < 0.07 });
      f.doorstep.can.position.set(0.2, 0.3, 0.92);
      f.doorstep.can.rotation.y = -0.25;
      const q = 1 + 0.12 * Math.exp(-Math.max(0, t - W.morning) * 7) * Math.sin((t - W.morning) * 26);
      f.doorstep.can.scale.set(1.15 / Math.sqrt(q), 1.15 * q, 1.15 / Math.sqrt(q));
    },
  });
  // 11. he notices
  S.push({
    id: 'notices',
    a: W.but - 0.08, b: W.one, look: DAWN, dissolve: true, hand: 0.8, shutterMax: 0.25,
    cam: keyPath([
      { t: W.but - 0.3, pos: V(-1.5, 1.4, 4.1), tgt: V(-1.7, 1.45, 0), fov: 45 },
      { t: W.one + 0.2, pos: V(-1.7, 1.38, 2.9), tgt: V(-1.8, 1.4, 0), fov: 42 },
    ]),
    act: (t, f) => {
      quay(f, t, { H: 5.6, heat: 0.95, speed: 0.6, patch: 2.0, back: 3.2 });
      const n = smoothstep(W.but + 0.42, W.but + 0.62, t);
      hosing(f, t, { turn: lerp(0.2, 0.75, n), look: lerp(-0.4, 1, n), face: n > 0.5 ? 'neutral' : 'deadpan', emanata: n * (1 - smoothstep(W.but + 1.0, W.but + 1.3, t)), blink: Math.abs(t - W.but - 0.4) < 0.06 }, { steam: 0.4 });
      f.canAt(V(-3.0, 0.02, -0.6), 1.25, 0.4);
    },
  });
  // 12. the patch he keeps soaking: he knocks on it. Then up over its rim: the lava stands behind it
  S.push({
    id: 'patch',
    a: W.one, b: W.see - 0.06, look: DAWN, hand: 0.8,
    cam: keyPath([
      { t: W.one - 0.1, pos: V(-0.5, 1.5, -2.0), tgt: V(1.0, 1.75, -7), fov: 46 },
      { t: W.black - 0.1, pos: V(-0.4, 1.9, 1.0), tgt: V(1.35, 2.5, -7.6), fov: 53 },
      { t: W.behind - 0.12, pos: V(0.2, 2.9, 1.2), tgt: V(1.5, 3.2, -8), fov: 54 },
      { t: W.see - 0.25, pos: V(1.3, 9.6, 0.2), tgt: V(1.6, 5.9, -13), fov: 55 },
      { t: W.see + 0.3, pos: V(1.5, 9.9, -0.2), tgt: V(1.6, 6.0, -13), fov: 55 },
    ]),
    act: (t, f) => {
      quay(f, t, { H: 5.4, heat: 1, creep: 12 + 0.25 * t, patch: 2.0, back: 2.6 });
      const k = clamp01(remap(t, W.patch - 0.35, W.patch + 0.75));
      f.put('hero', V(0.05, 0, -5.7), { face: 'deadpan', arms: 'rap', phase: k > 0 && k < 1 ? (k * 3) % 1 : 0, turn: 0.8, look: 0.9, tilt: 0.05, lean: 0.03 });
      f.knock(t, W.patch - 0.35, 1.1);
      f.hiss(t, V(1.9, 4.2, -7.8), 0.12);
    },
  });
  // 12. candle wax
  S.push({
    id: 'candle',
    a: W.see - 0.06, b: W.soHe - 0.05, look: ROOM, dissolve: true, hand: 0.7,
    cam: keyPath([
      { t: W.see - 0.3, pos: V(TABLE_X + 1.2, 3.8, 9.4), tgt: V(TABLE_X + 0.1, 2.3, -1), fov: 46 },
      { t: W.hot + 0.1, pos: V(TABLE_X + 1.1, 3.4, 7.9), tgt: V(TABLE_X, 1.5, 0), fov: 45 },
      { t: W.cold + 0.2, pos: V(TABLE_X + 1.0, 2.9, 6.9), tgt: V(TABLE_X, 0.95, 1.0), fov: 42 },
      { t: W.soHe + 0.2, pos: V(TABLE_X + 0.8, 2.5, 6.3), tgt: V(TABLE_X, 0.85, 1.2), fov: 41 },
    ]),
    act: (t, f) => {
      f.show('table');
      const run = easeInOutSine(remap(t, W.see + 0.1, W.cold - 0.05));
      const set = easeOutCubic(remap(t, W.cold - 0.02, W.cold + 0.75));
      f.table.update(t, run, set, smoothstep(W.cold + 0.35, W.soHe + 0.3, t));
      f.table.boat.position.z = 2.72 + 0.12 * smoothstep(W.hot + 0.1, W.cold, t);
      f.table.boat.rotation.z = 0.05 * Math.sin(t * 5) * (1 - smoothstep(W.cold, W.cold + 0.4, t));
    },
  });
  // 13. he's growing a wall
  S.push({
    id: 'growing',
    a: W.soHe - 0.05, b: W.now - 0.06, look: DAWN, dissolve: true, hand: 0.7,
    cam: keyPath([
      { t: W.soHe - 0.3, pos: V(-1.75, 0.75, 4.5), tgt: V(-1.35, 2.7, -8), fov: 50 },
      { t: W.growing - 0.45, pos: V(-2.2, 0.8, 4.9), tgt: V(-1.2, 2.9, -8), fov: 51 },
      { t: W.now + 0.2, pos: V(-5.4, 2.0, 9.6), tgt: V(-1.4, 4.0, -8), fov: 54 },
    ]),
    act: (t, f) => {
      const g = smoothstep(W.soHe + 0.1, W.now + 0.1, t);
      quay(f, t, { H: lerp(5.4, 7.2, g), heat: 0.95, speed: 0.4, patch: lerp(3.0, 9, Math.pow(remap(t, W.soHe, W.growing), 1.4)), wall: smoothstep(W.growing - 0.5, W.now, t), back: 3.2 });
      const sw = Math.sin((t - W.soHe) * 1.7);
      hosing(f, t, { turn: 0.55 + 0.15 * sw }, { hit: V(1.7 + 4.6 * sw, 4.4 + g * 1.2, -7.6), up: 2.2, steam: 0.7 });
      f.canAt(V(-3.35, 0.02, 0.9), 1.25, 0.4);
    },
  });
  // 14. forty-three pumps, day and night
  const pumpLook = (t: number): Look => {
    const n = smoothstep(W.drinking - 0.1, W.night + 0.1, t);
    return blendObj(GOLD, NIGHT, n) as Look;
  };
  S.push({
    id: 'pumps',
    a: W.now - 0.06, b: W.worried, look: pumpLook, dissolve: true, hand: 0.8,
    cam: keyPath([
      { t: W.now - 0.3, pos: V(-5.9, 3.5, 38), tgt: V(-9.6, 0.4, 26), fov: 54 },
      { t: W.forty, pos: V(-5.9, 3.3, 23), tgt: V(-9.0, 1.0, 9), fov: 54 },
      { t: W.drinking + 0.3, pos: V(-6.0, 5.2, 15.5), tgt: V(-7.4, 2.8, -8), fov: 55 },
      { t: W.worried + 0.2, pos: V(-6.4, 8.2, 15.5), tgt: V(-6.0, 4.4, -9), fov: 56 },
    ]),
    act: (t, f) => {
      quay(f, t, { H: 7.4, heat: 0.95, speed: 0.4, wall: 1, back: 3.0 }, { pumps: true, near: false, sea: 0.5 });
      const all = W.forty + 0.15;
      f.harbour.pumps.visible = t >= all;
      f.harbour.single.visible = t < all;
      f.popPumps(t, W.now - 0.12, all - 0.25); // first: the smoke below asks which pumps have landed
      f.pumpsOn(t, W.forty - 0.1);
      f.put('hero', V(-6.7, 0, 3.4), { face: 'deadpan', arms: 'hips', turn: -0.2 });
      f.harbour.update(t, 1.5 * smoothstep(W.drinking - 0.1, W.night + 0.2, t));
    },
  });
  // 15. mine's taller: his face, then back over the roofs until both walls stand side by side, his twice the height
  S.push({
    id: 'taller',
    a: W.worried, b: W.then - 0.08, look: DAY, shutterMax: 0.3,
    cam: keyPath([
      { t: W.worried - 0.25, pos: V(21.6, 14.7, -6.2), tgt: V(22.4, 14.45, -12.8), fov: 38 },
      { t: W.mines - 0.2, pos: V(21.4, 14.75, -6.9), tgt: V(22.35, 14.5, -12.8), fov: 36 },
      { t: W.mines + 0.52, pos: V(13.2, 14.6, 30), tgt: V(13.7, 8.9, -12), fov: 58 },
      { t: W.then + 0.2, pos: V(12.9, 15.4, 33.5), tgt: V(13.5, 8.6, -12), fov: 58 },
    ]),
    act: (t, f) => {
      f.show('volcano', 'harbour', 'wall');
      f.wall.breach(0);
      f.harbour.pumps.visible = true;
      f.harbour.crates.visible = false;
      f.harbour.near.visible = false;
      f.harbour.update(t);
      f.front(t, { H: 7.2, heat: 0.95, wall: 1, back: 3 });
      f.eruption(t, 1);
      f.pumpsOn(t, 0);
      f.wall.party.visible = false;
      const away = smoothstep(W.mines - 0.1, W.mines + 0.5, t);
      const m = f.cast.mayor;
      f.put('mayor', V(22.5, f.wall.ground(22.5, -12.8), -12.8), { face: 'smug', arms: 'hips', turn: -0.15, look: lerp(0.1, -0.6, smoothstep(W.worried + 0.35, W.worried + 0.6, t)), talk: talk(t, W.mines, W.then - 0.1), tilt: -0.05, bob: 3 * Math.sin(t * 5), blink: Math.abs(t - W.worried - 0.8) < 0.06 });
      m.mesh.scale.setScalar(1 + 0.8 * away); // seen from across town he still has to read
      if (away > 0) {
        f.put('hero', V(6.4, 0, 2.2), { face: 'deadpan', arms: 'hips', turn: 0.5, look: 0.8 });
        f.cast.hero.mesh.scale.setScalar(1.8);
      }
    },
  });
  // 16. a piece of the mountain snaps off
  S.push({
    id: 'snaps',
    a: W.then - 0.08, b: W.comes, look: NIGHT, dissolve: true, hand: 0.6,
    cam: (t) => {
      const q = surfAt(0);
      const c = keyPath([
        { t: W.then - 0.3, pos: q.clone().add(V(-16, 27, 78)), tgt: q.clone().add(V(-1, 10, 0)), fov: 42 },
        { t: W.snaps - 0.05, pos: q.clone().add(V(-10, 24, 56)), tgt: q.clone().add(V(0, 9, 0)), fov: 40 },
        { t: W.comes + 0.2, pos: q.clone().add(V(-9, 22, 54)), tgt: q.clone().add(V(-1, 5, 3)), fov: 42 },
      ])(t);
      return shake(c, t, W.snaps, 0.9, 3.2);
    },
    act: (t, f) => {
      f.show('volcano', 'harbour');
      f.harbour.pumps.visible = false;
      f.harbour.crates.visible = true;
      f.harbour.update(t);
      f.front(t, { H: 7.4, wall: 1, heat: 1, back: 3 });
      f.eruption(t, 1.25);
      f.breakOff(t);
    },
  });
  // 17. surfing down the lava, a sheep in goal
  S.push({
    id: 'surfing',
    a: W.comes, b: W.straight, look: NIGHT, hand: 1.4,
    cam: (t) => {
      const k = easeInOutSine(remap(t, W.comes - 0.1, W.straight));
      const q = surfAt(surfU(t));
      return { pos: q.clone().add(V(lerp(3.4, 9, k), lerp(16.2, 19.5, k), lerp(9.5, 31, k))), tgt: q.clone().add(V(lerp(0.6, -0.5, k), lerp(13.4, 7.5, k), lerp(-3, 1, k))), fov: lerp(50, 57, k), roll: 0.05 * Math.sin(t * 2.3) };
    },
    act: (t, f) => {
      f.show('volcano', 'harbour');
      f.harbour.pumps.visible = false;
      f.harbour.crates.visible = true;
      f.harbour.update(t);
      f.front(t, { H: 7.4, wall: 1, heat: 1, back: 3 });
      f.eruption(t, 1);
      f.surf(t);
    },
  });
  // 18. straight at the harbour: over the sheep's shoulder
  S.push({
    id: 'straight',
    a: W.straight, b: W.it - 0.05, look: NIGHT, hand: 1.4,
    cam: (t) => {
      const k = easeInOutSine(remap(t, W.straight, W.it));
      const q = surfAt(surfU(t));
      const d = surfLine.getTangentAt(surfU(t));
      const th = Math.atan2(-d.y, d.z) * 0.37;
      const o = V(lerp(-3.0, -1.2, k), lerp(23.2, 22.6, k), lerp(-6.5, -5, k)).applyAxisAngle(V(1, 0, 0), th);
      return { pos: q.clone().add(o), tgt: V(lerp(-1.5, -3, k), lerp(-3, -2, k), lerp(-4, 5, k)), fov: 58, roll: -0.04 * Math.sin(t * 2.3) };
    },
    act: (t, f) => {
      f.show('volcano', 'harbour');
      f.harbour.pumps.visible = true;
      f.harbour.crates.visible = false;
      f.harbour.near.visible = false;
      f.harbour.update(t);
      f.front(t, { H: 7.4, wall: 1, heat: 1, back: 3 });
      f.surf(t);
      f.pumpsOn(t, 0);
      f.put('hero', V(-2.6, 0, 1.6), { face: 'deadpan', arms: 'hose', turn: 0.35 }, true);
    },
  });
  // 19. it slams into his wall and stops dead
  S.push({
    id: 'slams',
    a: W.it - 0.05, b: W.turns - 0.08, look: NIGHT,
    cam: (t) => {
      const c = keyPath([
        { t: W.it - 0.3, pos: V(-4.4, 1.15, 7.4), tgt: V(-1.6, 6.4, -10), fov: 58 },
        { t: W.slams, pos: V(-4.0, 1.15, 6.6), tgt: V(-1.5, 7.2, -10), fov: 58 },
        { t: W.turns + 0.2, pos: V(-3.4, 1.35, 5.2), tgt: V(-1.6, 5.4, -10), fov: 56 },
      ])(t);
      return shake(c, t, W.slams, 0.55, 3.4);
    },
    act: (t, f) => {
      quay(f, t, { H: 7.4, heat: 1, wall: 1, back: 3 }, { near: false });
      f.slam(t);
      const kn = Math.exp(-Math.max(0, t - W.slams) * 4) * (t > W.slams ? 1 : 0);
      f.put('hero', V(-2.6, 0, 1.6), { face: 'deadpan', arms: 'hose', turn: 0.35, look: 0, bob: 40 * kn * Math.sin((t - W.slams) * 26), blink: Math.abs(t - W.dead - 0.2) < 0.07 });
      const a = f.cast.hero.point(NOZZLE[0], NOZZLE[1], 0.06);
      f.jet(0, t, a, V(1.0, 5.4, -7.8), 2.0, 0.055, 0.3);
      f.hiss(t, V(1.0, 5.4, -7.6), 0.6);
      f.canAt(V(-3.75, 0.02, 2.0), 1.2, 0.4);
    },
  });
  // 20. so the lava turns, and finds the mayor's
  S.push({
    id: 'finds the mayor',
    a: W.turns - 0.08, b: W.end, look: { ...NIGHT, bloom: 0.12, melt: 0.92 }, dissolve: true, hand: 0.9,
    cam: (t) => {
      const c = keyPath([
        // the view that showed both walls (15), now at night: it leaves the black one and heads for his
        { t: W.turns - 0.3, pos: V(8.6, 21.5, 24), tgt: V(9.6, 9.4, -14), fov: 56 },
        { t: W.goes, pos: V(15.5, 21.5, 21), tgt: V(17.0, 11.2, -16), fov: 55 },
        // both in one frame: the lava on its way, and him with his back to it
        { t: W.easier + 0.05, pos: V(25.0, 20.4, 17.5), tgt: V(25.4, 11.9, -15), fov: 54 },
        { t: W.easier + 0.55, pos: V(28.0, 19.2, 11), tgt: V(28.4, 12.7, -14), fov: 52 },
        { t: W.finds + 0.05, pos: V(31.4, 15.5, -4.9), tgt: V(32.9, 15.2, -11.6), fov: 49 },
        { t: W.last + 0.04, pos: V(31.9, 14.7, -5.3), tgt: V(33.0, 15.5, -11.6), fov: 49 },
        { t: W.last + 0.4, pos: V(31.2, 13.0, 9.5), tgt: V(32.4, 9.8, -10), fov: 56 },
        { t: W.end + 0.1, pos: V(30.8, 11.6, 14.5), tgt: V(32.4, 8.2, -10), fov: 57 },
      ])(t);
      return shake(c, t, W.last + 0.04, 0.6, 2.4);
    },
    act: (t, f) => {
      f.show('volcano', 'harbour', 'wall');
      f.harbour.pumps.visible = false;
      f.harbour.crates.visible = true;
      f.harbour.near.visible = false;
      f.harbour.update(t);
      f.front(t, { H: 7.4, heat: 1, wall: 1, back: 3 });
      f.eruption(t, 1);
      f.slam(W.turns + 5);
      f.overtop(t);
    },
  });
  return S;
}
/** The ride: the big river's own line, from a ledge high on the mountain to his wall. Set when the mountain is built. */
let surfLine: THREE.CatmullRomCurve3;
function ride(main: THREE.Vector3[]) {
  const up = new THREE.CatmullRomCurve3(main, false, 'centripetal');
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) pts.push(up.getPointAt(lerp(0.3, 0.97, i / 10)).add(V(0, lerp(-7.5, -4.4, Math.min(1, i / 4)), 0)));
  pts.push(V(-1, 3.4, -35), CHUNK_STOP);
  surfLine = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
/** Over the top of the mayor's wall, from the gap beside the piece to the mayor's back. */
const streamLine = new THREE.CatmullRomCurve3([V(9.5, 13.6, -31), V(14.5, 13.6, -27.5), V(19.5, 13.6, -23.5), V(24.5, 13.6, -21), V(29, 13.6, -18.8), V(32.6, 13.6, -15.8)], false, 'centripetal');
const surfAt = (u: number) => surfLine.getPointAt(clamp01(u));
/** how far along it is: it pulls out slowly, then flies */
function surfU(t: number) {
  const a = 0.045 * easeInCubic(remap(t, W.snaps + 0.1, W.comes));
  const x = remap(t, W.comes - 0.1, W.slams);
  return clamp01(a + (1 - 0.045) * (0.35 * x + 0.65 * x * x));
}

// ---------------------------------------------------------------- the engine
type SetName = 'volcano' | 'harbour' | 'wall' | 'street' | 'door' | 'table';

export class Film {
  core: Core;
  scene = new THREE.Scene();
  sky = new NorthSky();
  volcano = new Volcano();
  harbour = new Harbour();
  wall = new MayorWall();
  street = new Street();
  doorstep = new Doorstep();
  table = new CandleTable();
  cast: Record<Who, Actor>;
  hemi = new THREE.HemisphereLight();
  key = new THREE.DirectionalLight('#ffffff', 1);
  lamp = new THREE.PointLight('#ff6a1c', 0, 70, 1.4);
  fog = new THREE.FogExp2('#000000', 0.01);
  steam: Clouds;
  smoke: Clouds;
  bombs = new Blobs(60);
  craterGlow = glowSprite(new THREE.Color(1.4, 0.42, 0.08), 46);
  jets: Jet[] = [];
  sheep: Card;
  chunk = wanderer();
  can = new THREE.Group();
  over: LavaBody; // the lava behind the mayor's wall
  stream: LavaBody; // the lava running over the top of the mayor's wall
  debris: THREE.InstancedMesh;
  drops: THREE.InstancedMesh;
  paper: THREE.InstancedMesh;
  extras: THREE.Mesh[] = [];
  readonly shots: Shot[];
  private lavas: THREE.ShaderMaterial[] = [];
  private placed = new Set<Who>();
  private redraw = true;
  private curT = 0;
  private puffs: PuffAt[] = [];
  private smokes: PuffAt[] = [];
  private blobs: { p: THREE.Vector3; v: THREE.Vector3; r: number; heat: number }[] = [];
  private jetsOn = new Set<number>();
  private look: Look = DAY;
  private sets: Record<SetName, THREE.Object3D>;
  private probeCams = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];

  static create(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    return new Film(canvas, o);
  }

  private constructor(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    this.core = new Core(canvas, { ...o, bloomScale: 0.5 });
    ride(this.volcano.main);
    this.shots = shots();
    const s = this.scene;
    s.fog = this.fog;
    this.core.fx.fog = this.fog;
    s.add(this.hemi, this.key, this.key.target, this.lamp, this.sky.mesh);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.05;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 160;
    this.sets = { volcano: this.volcano.group, harbour: this.harbour.group, wall: this.wall.group, street: this.street.group, door: this.doorstep.group, table: this.table.group };
    for (const g of Object.values(this.sets)) s.add(g);
    this.harbour.glowLight.removeFromParent();
    // steam and smoke go over the inked picture
    this.steam = new Clouds(150);
    this.smoke = new Clouds(110);
    for (const c of [this.smoke, this.steam]) {
      c.depth(this.core.nTarget.depthTexture!, this.core.W, this.core.H);
      this.core.fx.add(c.mesh);
    }
    s.add(this.bombs.mesh, this.craterGlow);
    this.craterGlow.position.copy(CRATER).add(V(0, 1, 6));
    for (let i = 0; i < 6; i++) {
      const j = new Jet(i ? 26 : 40, i ? 8 : 10, i ? 16 : 46);
      this.jets.push(j);
      s.add(j.group);
    }
    this.sheep = sheep(1.9);
    s.add(this.chunk.group, this.sheep.mesh);
    buildCan(this.can, false);
    daisy(this.can, 0.42);
    s.add(this.can);
    // the last act: a second river and a second front
    this.stream = new LavaBody(130, 22, { R: 1.0, amp: 0.55, freq: 0.62, mat: lavaMaterial(0.2), faceK: 0.55 });
    s.add(this.stream.mesh);
    this.over = new LavaBody(120, 40, { R: 2.0, amp: 1.2, freq: 0.3, mat: lavaMaterial(0.13), faceK: 0.62 });
    s.add(this.over.mesh);
    this.debris = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), dirt(), 90);
    this.debris.frustumCulled = false;
    this.debris.castShadow = true;
    this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    s.add(this.debris);
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.85, 1.25), fog: false }), 24);
    this.drops.frustumCulled = false;
    this.drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    s.add(this.drops);
    this.paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), 90);
    this.paper.frustumCulled = false;
    this.paper.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.paper.layers.set(1);
    s.add(this.paper);
    this.lavas = [this.harbour.lava.mat, this.harbour.fieldMat, this.street.lava.mat, this.stream.mat, this.over.mat, ...this.volcano.rivers.map((r) => r.mat)];

    this.cast = {
      hero: new Actor({ body: '#3f7d8a', shirt: '#f6f1ea', yoke: ['#f6f1ea', '#d8382e', '#2b3f7e'], coat: '#f5b51e', hat: 'souwester', hatColor: '#f7bd22', hair: '#d8622a', height: 1.55, seed: 41, blush: true }),
      mayor: new Actor({ body: '#7a2f6e', shirt: '#f6f1ea', hat: 'furhat', hatColor: '#6b5148', hair: '#8f8088', walrus: '#8f8088', collar: '#8a6d60', chain: true, belly: 0.95, height: 1.62, seed: 42, blush: true }),
      t1: new Actor({ body: '#d8382e', shirt: '#f6f1ea', yoke: ['#f6f1ea', '#2b3f7e', '#d8382e'], hat: 'bobble', hatColor: '#24a6a4', hatStripes: '#f6f1ea', hair: '#e8b85a', height: 1.45, seed: 51, blush: true, res: 1 }),
      t2: new Actor({ body: '#6a4aa0', shirt: '#f6f1ea', hat: 'headscarf', hatColor: '#ea7f8e', hatStripes: '#fff4e0', apron: '#f6f1ea', hair: '#6a3a24', height: 1.38, seed: 52, blush: true, res: 1 }),
      t3: new Actor({ body: '#2f9a63', shirt: '#f3e6c8', hat: 'flatcap', hatColor: '#4a5a8a', hair: '#cfc6cc', walrus: '#cfc6cc', waistcoat: true, belly: 0.5, height: 1.5, seed: 53, res: 1 }),
      t4: new Actor({ body: '#ee7a2c', shirt: '#3a3044', hat: 'hardhat', hatColor: '#f7bd22', hair: '#3a2a28', height: 1.52, seed: 54, res: 1 }),
      t5: new Actor({ body: '#2f77c9', shirt: '#f6f1ea', yoke: ['#f6f1ea', '#f5b83a', '#d8382e'], hat: 'bobble', hatColor: '#d8382e', hatStripes: '#f5b83a', hair: '#c9844a', height: 1.02, seed: 55, blush: true, res: 1 }),
      t6: new Actor({ body: '#33508f', shirt: '#f6f1ea', yoke: ['#e8eef6', '#33508f', '#24a6a4'], hat: 'beanie', hatColor: '#8b3f79', hair: '#5a3524', beard: '#8a4a28', height: 1.56, seed: 56, res: 1 }),
      t7: new Actor({ body: '#e08aa0', shirt: '#f6f1ea', yoke: ['#f6f1ea', '#8b3f79', '#24a6a4'], hat: 'headscarf', hatColor: '#f5b83a', hatStripes: '#d8382e', hair: '#e8c070', height: 1.42, seed: 57, blush: true, res: 1 }),
      t8: new Actor({ body: '#f5b83a', shirt: '#f6f1ea', hat: 'cap', hatColor: '#2b3f7e', hair: '#2a2028', scarf: '#d8382e', scarfDots: '#fff4e0', height: 1.48, seed: 58, res: 1 }),
    };
    // extras: the townspeople's own drawings again, further back in a crowd
    const folk: Who[] = ['t5', 't3', 't8', 't2', 't7', 't1', 't6', 't4'];
    for (let i = 0; i < 19; i++) {
      const a = this.cast[folk[(i * 3 + (i >> 3)) % 8]];
      const m = new THREE.Mesh(a.mesh.geometry, a.colorMat);
      m.userData.normalMaterial = a.normalMat;
      m.customDepthMaterial = a.mesh.customDepthMaterial;
      m.castShadow = true;
      m.visible = false;
      s.add(m);
      this.extras.push(m);
    }
    for (const a of Object.values(this.cast)) {
      s.add(a.mesh, a.blob);
      a.hide();
    }
    this.core.collect(s);
  }

  // ---------------------------------------------------------------- what a shot can ask for
  show(...names: SetName[]) {
    for (const n of names) this.sets[n].visible = true;
  }
  put(who: Who, p: THREE.Vector3, pose: Pose, flip = false) {
    const a = this.cast[who];
    a.place(p.x, p.y, p.z, this.core.camera, flip);
    if (this.redraw) a.draw(this.alive(who, pose));
    this.placed.add(who);
  }
  private alive(who: Who, pose: Pose): Pose {
    const T = this.curT;
    const ph = 1.7 * (Object.keys(this.cast).indexOf(who) + 1);
    const closed = pose.face === 'laugh' || pose.face === 'sleepy' || pose.face === 'blow';
    return {
      ...pose,
      tilt: (pose.tilt ?? 0) + 0.03 * Math.sin(T * 1.6 + ph) + 0.012 * Math.sin(T * 3.3 + 2 * ph),
      bob: (pose.bob ?? 0) + 2.2 * Math.sin(T * 2.3 + ph),
      blink: pose.blink || (!closed && (T + ph * 0.61) % 3.2 < 0.09),
    };
  }
  jet(i: number, t: number, a: THREE.Vector3, b: THREE.Vector3, up: number, r0: number, r1: number, on = 1) {
    if (on <= 0.01) return;
    this.jets[i].set(t, a, b, up, r0, r1, on);
    this.jetsOn.add(i);
  }
  /** steam where water meets lava, k: how much */
  hiss(t: number, p: THREE.Vector3, k: number) {
    if (k <= 0) return;
    const s = 0.6 + 0.6 * k;
    emit({ n: Math.round(26 * k) + 4, life: 1.9, at: (r) => p.clone().add(V((r(1) - 0.5) * 1.3, (r(2) - 0.5) * 1.0, 0.3 + r(3) * 0.6)), vel: (r) => V((r(4) - 0.5) * 2.6, 1.2 + 2.6 * r(5), 0.5 + 1.6 * r(6)), size: [0.5 * s, 3.6 * s], rise: 0.6, seed: 3 }, t, this.puffs);
    // bits of water bouncing off
    for (let i = 0; i < 0; i++) void i;
  }
  /** the mountain: its plume, bombs, the rivers, and steam where the lava reaches the sea */
  eruption(t: number, k: number, sea = 1) {
    this.volcano.update(t, t * 3.2);
    const c = CRATER.clone().add(V(0, -6, 0));
    emit({ n: 24, life: 9, at: (r) => c.clone().add(V((r(1) - 0.5) * 10, 0, (r(2) - 0.5) * 8)), vel: (r) => V(2.2 + 3.4 * r(4), 8 + 5 * r(5), 0), size: [9, 32 * Math.sqrt(k)], rise: 0.15, heat: 0.75, seed: 21, shade: [0.8, 1.1] }, t, this.smokes);
    this.blobs.push(...fountain(t, c.clone().add(V(0, 4, 2)), Math.round(26 * k), 24 * Math.sqrt(k), 9, 0.85, 31));
    emit({ n: Math.round(14 * sea), life: 3.4, at: (r) => V(-13.6 - r(1), SEA_Y + 0.2, lerp(-9, -40, r(2))), vel: (r) => V(-1.4 * r(3), 1.6 + 1.6 * r(4), 0.6), size: [1.0, 5.2], seed: 41 }, t, this.puffs);
    this.craterGlow.visible = true;
    this.craterGlow.scale.setScalar(46 * (1 + 0.06 * Math.sin(t * 7) + 0.04 * Math.sin(t * 13)));
  }
  /** the lava's front at the harbour */
  front(t: number, o: Front) {
    const H = o.H ?? 5.6;
    const wall = clamp01(o.wall ?? 0);
    const patch = o.patch ?? 0;
    const rc = o.reach ?? 0;
    this.harbour.lava.update({
      t,
      flow: o.creep ?? t * (o.speed ?? 0.5),
      heat: o.heat ?? 0.9,
      back: o.back ?? 1.6,
      tuck: 4.6,
      swell: o.swell ?? 0,
      H: (s, x) => {
        // a cooled stretch stands up: the lava behind has nowhere to go but up
        const d = Math.abs(x - HIT.x);
        const p = patch > 0 ? 1 - smoothstep(patch * 0.7, patch * 1.5, d) : 0;
        return H + 1.0 * p * (1 - wall) + 0.6 * wall * (1 + 0.6 * Math.sin(x * 0.9) * 0.4);
      },
      outline: [[-12.6 - 0.6 * rc, -72], [-13.6 - rc, -46], [-13.4 - rc, -25], [-11.2 - 0.35 * rc, -12.6], [-5, -8.4], [1.7, -7.4], [8, -8.2], [13.2, -12], [15, -24], [15.5, -46], [15, -72]],
      spine: (x, z) => [lerp(x, 1.5, 0.35), Math.min(-31, z - 4)],
      cool: (s, x, y, z, k) => {
        let c = 0;
        if (patch > 0) {
          const d = Math.hypot(x - HIT.x, (y - 2.6) * 0.9, Math.min(0, z + 11) * 0.8);
          c = 1 - smoothstep(patch * 0.78, patch * 1.08, d + 0.5 * noise1(x * 1.3 + y * 0.9, 7));
        }
        if (wall > 0) {
          const w = 1 - smoothstep(-15.5, -12.2, -z - 0.6 * noise1(x * 0.8, 3) - 27.5 + 0.0);
          const reach = lerp(2, 20, wall);
          const m = (1 - smoothstep(reach - 2, reach + 1, Math.abs(x - HIT.x))) * (z > -14.5 ? 1 : z > -17 ? (z + 17) / 2.5 : 0);
          c = Math.max(c, m * (w > -1 ? 1 : 0));
        }
        return c;
      },
    });
  }
  /** the way in: a trawler squeezing through while the lava pushes out into the water beside it */
  gap(t: number, reach: number, z: number) {
    const b = this.harbour.sailor;
    b.visible = true;
    const near = smoothstep(-34, -6, z);
    b.position.set(lerp(-25.4, -28.9, near) + 0.4 * Math.sin(t * 0.9), SEA_Y + 0.85 + (0.12 + 0.1 * near) * Math.sin(t * 2.1), z);
    b.rotation.set(0.05 * Math.sin(t * 1.5), -Math.PI / 2 - 0.04 + 0.1 * near, 0.03 * Math.sin(t * 1.9) + 0.05 * near * Math.sin(t * 2.1 + 1), 'YXZ');
    // its wake
    emit({ n: 14, life: 1.3, at: (r, tt) => V(b.position.x + (r(1) > 0.5 ? 1 : -1) * 1.7, SEA_Y + 0.1, b.position.z + 4.2 - r(2) * 2 - (tt - t) * 0), vel: (r) => V((r(1) > 0.5 ? 1 : -1) * 1.6, 0.5, -1.2), size: [0.5, 1.5], seed: 61, shade: [1.05, 1.15] }, t, this.puffs);
    // lava breaking off into the sea on the right
    const ex = -13.8 - reach;
    for (let i = 0; i < 9; i++) {
      const L = 1.5;
      const x = t / L + i * 0.37;
      const c = Math.floor(x);
      const a = (x - c) * L;
      const z = -12 - 22 * hash1(i * 3.3 + c * 7.1);
      const y = 5.2 - 7 * a * a;
      if (y > SEA_Y) this.blobs.push({ p: V(ex - a * 0.9, y, z), v: V(-0.9, -14 * a, 0), r: 0.34 + 0.4 * hash1(i + c), heat: 0.95 });
    }
    // steam in low rolls along the waterline, so the glowing front stays in sight above it
    emit({ n: 16, life: 2.2, at: (r) => V(ex - 0.4 - r(1) * 1.2, SEA_Y + 0.1, -12 - 24 * r(2)), vel: (r) => V(-0.9 - 1.0 * r(3), 0.8 + 1.2 * r(4), 0.9), size: [0.8, 3.4], seed: 71 }, t, this.puffs);
  }
  /** opening day on the mayor's wall */
  opening(t: number) {
    const w = this.wall;
    w.party.visible = true;
    const H = w.H;
    const cut = W.whole - 0.12;
    const sn = remap(t, cut - 0.18, cut);
    w.breach(0);
    // he rides in on the bulldozer; by the time the camera reaches the top he's there, scissors out
    const ride = t < W.eight - 0.1;
    const dx = lerp(21.6, 26.0, easeOutCubic(remap(t, W.so - 0.5, W.wall + 0.3)));
    w.digger.position.set(dx, 0.05 + 0.018 * Math.sin(t * 46), -1.9);
    w.digger.rotation.set(0, 0.1, 0.012 * Math.sin(t * 31));
    if (ride) {
      this.put('mayor', V(dx - 0.72, 2.92 + 0.018 * Math.sin(t * 46), -1.82), { face: 'smug', arms: 'point', armsFrom: 'hips', armsK: smoothstep(W.so + 0.7, W.so + 0.95, t), turn: 0.35, look: 0.6, tilt: 0.02 * Math.sin(t * 23), bob: 2 * Math.sin(t * 44) });
      this.cast.mayor.mesh.scale.setScalar(1.2);
      this.put('t4', V(29.9, 0.05, 0.4), { face: 'happy', arms: 'cheer', phase: t * 1.7, turn: -0.4 }, true);
      emit({ n: 10, life: 1.1, at: () => V(dx + 1.0, 2.7, -1.6), vel: (r) => V(0.5 + 0.5 * r(4), 2.1 + 0.8 * r(5), -0.9), size: [0.16, 0.95], seed: 83, shade: [0.35, 0.5] }, t, this.smokes);
      emit({ n: 14, life: 0.9, at: (r) => V(dx - 1.6 + 0.4 * r(1), 0.15, -1.6 + 1.6 * r(2)), vel: (r) => V(-1.6 - r(4), 0.7 * r(5), 0.5), size: [0.2, 0.8], seed: 82, shade: [0.8, 0.95] }, t, this.puffs);
    } else
      this.put('mayor', V(33.6, w.ground(33.6, -11.4), -11.4), { face: t < cut ? 'smug' : 'happy', arms: t < cut + 0.35 ? 'snip' : 'cheer', armsFrom: 'snip', armsK: smoothstep(cut + 0.35, cut + 0.6, t), phase: t < cut + 0.35 ? sn : t * 1.6, turn: 0.15, look: 0 });
    // the ribbon falls away in two halves
    w.ribbon.forEach((m, i) => {
      const sd = i ? 1 : -1;
      const a = Math.max(0, t - cut);
      const g = m.geometry as THREE.PlaneGeometry;
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let q = 0; q < p.count; q++) {
        const u = (q % 17) / 16; // along the ribbon
        const d = sd > 0 ? 1 - u : u; // 0 at its post, 1 at the cut
        const sw = Math.min(1.45, a * 6) * d;
        const x = (i ? -1 : 1) * 3.2 * d;
        p.setXYZ(q, x * Math.cos(sw), (q < 17 ? 0.17 : -0.17) - Math.abs(x) * Math.sin(sw) - 0.22 * Math.sin(d * Math.PI) * (a > 0 ? 0 : 1), 0.06 * Math.sin(d * 9 + t * 12));
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    });
    // the town, cheering
    const spots: [Who, number, number, boolean][] = [['t3', 29.5, 9.2, false], ['t1', 30.7, 11.4, false], ['t2', 32.4, 9.4, true], ['t6', 34.3, 10.6, true], ['t5', 32.7, 12.3, false], ['t7', 30.6, 7.0, true], ['t4', 35.0, 8.0, true], ['t8', 33.2, 7.2, false]];
    if (!ride) spots.forEach(([w2, x, z, fl], i) => {
      const u = t * 1.9 + i * 0.37;
      const hop = Math.abs(Math.sin(u * Math.PI)) * smoothstep(W.whole - 0.2, W.whole + 0.2, t);
      this.put(w2, V(x, 0.05 + hop * 0.24, z), { face: i % 3 === 1 ? 'laugh' : 'happy', arms: 'cheer', phase: u, turn: (i % 2 ? -1 : 1) * 0.25, tilt: 0.06 * Math.sin(u * 5) }, fl);
    });
    // and the rest of the town behind them, in the same faces
    if (!ride) this.extras.forEach((m, i) => {
      const row = i < 9 ? 0 : 1;
      const k = row ? i - 9 : i;
      const x = row ? 27.6 + k * 1.02 + 0.24 * Math.sin(k * 7.7) : 28.7 + k * 0.92 + 0.2 * Math.sin(k * 5.3);
      const z = row ? 2.4 + 0.5 * Math.sin(k * 3.1) : 5.0 + 0.5 * Math.sin(k * 4.7);
      const u = t * 2.1 + i * 0.61;
      const c = this.core.camera.position;
      m.position.set(x, 0.05 + 0.26 * Math.abs(Math.sin(u * Math.PI)) * smoothstep(W.whole - 0.2, W.whole + 0.2, t), z);
      m.rotation.y = Math.atan2(c.x - x, c.z - z);
      m.scale.set(i % 2 ? -1 : 1, 0.94 + 0.1 * hash1(i * 3.3), 1);
      m.visible = true;
    });
    // dust off the dozers, confetti in the air
    if (!ride) emit({ n: 18, life: 2.2, at: (r) => V(r(1) > 0.5 ? 24.4 + r(2) * 2 : 38 + r(2) * 2, 0.3, -2.6 + r(3)), vel: (r) => V((r(4) - 0.5) * 1.6, 0.6 + 0.8 * r(5), 1.0), size: [0.5, 2.4], seed: 81, shade: [0.75, 0.9] }, t, this.puffs);
    if (t > cut) this.confetti(t - cut, V(33.6, H + 1.4, -9.6));
  }
  private confetti(a: number, p: THREE.Vector3) {
    const cols = [0.95, 0.75, 0.62];
    for (let i = 0; i < 90; i++) {
      const h = (k: number) => hash1(i * 4.7 + k * 9.1);
      const v = V((h(1) - 0.5) * 9, 3 + 6 * h(2), 1 + 5 * h(3));
      const q = p.clone().addScaledVector(v, Math.min(a, 1.2) * 0.8 + a * 0.2);
      q.y -= 1.6 * a * a;
      this.confettiAt.push([q, i, a]);
      void cols;
    }
  }
  private confettiAt: [THREE.Vector3, number, number][] = [];
  /** steam rolls in from the lava and settles round him until only his eyes and his hat are left */
  swallow(t: number, a: number, b: number) {
    const c = this.core.camera.position;
    const f = V(c.x - HERO.x, 0, c.z - HERO.z).normalize(); // from him to the lens
    const r = V(f.z, 0, -f.x); // right on the picture
    const N = 46;
    for (let i = 0; i < N; i++) {
      const h = (q: number) => hash1(i * 7.3 + q * 3.1);
      const born = a - 1.0 + (i / N) * (b - a + 0.55);
      const age = t - born;
      if (age <= 0) continue;
      const g = easeOutCubic(clamp01(age / 1.0));
      const front = i % 5 > 1;
      const sx = (h(1) * 2 - 1) * 1.75;
      const mid = 1 - Math.min(1, Math.abs(sx) / 0.75); // in front of his face: keep low
      const sy = front ? lerp(0.1 + 1.5 * h(2), 0.05 + 0.42 * h(2), mid) : 0.4 + 2.3 * h(2);
      const sf = front ? 0.45 + 0.9 * h(3) : -0.5 - 1.2 * h(3);
      const p = HERO.clone()
        .addScaledVector(r, lerp(-3.4 - h(4), sx, g) + 0.1 * Math.sin(t * 1.3 + i))
        .addScaledVector(f, lerp(2.2, sf, g));
      p.y = lerp(0.2 + 1.2 * h(5), sy, g) + 0.1 * age * (front ? 0.6 : 1) + 0.05 * Math.sin(t * 1.9 + i * 2);
      this.puffs.push({ p, size: lerp(0.5, front ? 1.15 + 0.5 * h(6) : 1.7 + 0.8 * h(6), g) * (1 + 0.05 * Math.sin(t * 2.2 + i)), age: 0.12 + 0.1 * h(7), rot: h(8) * 6.28 + 0.25 * age * (h(9) - 0.5) });
    }
  }
  /** three knocks: a pop of ink lines' worth of dust off the stone each time */
  knock(t: number, t0: number, len: number) {
    for (let i = 0; i < 3; i++) {
      const b = t0 + ((i + 0.25) / 3) * len;
      const a = t - b;
      if (a < 0 || a > 0.4) continue;
      const p = this.cast.hero.point(236, 470, 0.05);
      for (let j = 0; j < 6; j++) {
        const an = (j / 6) * 6.28 + i;
        this.puffs.push({ p: p.clone().add(V(Math.cos(an) * a * 1.3, Math.sin(an) * a * 1.3, 0.05)), size: 0.1 + a * 0.5, age: a / 0.42, rot: j });
      }
    }
  }
  canAt(p: THREE.Vector3, s: number, ry: number) {
    this.can.visible = true;
    this.can.position.copy(p);
    this.can.scale.setScalar(s);
    this.can.rotation.y = ry;
  }
  /** the street going under */
  streetFire(t: number) {
    this.show('volcano', 'street');
    this.eruption(t, 1, 0);
    // the tongue comes down the road, one house, then the rest of them in a rush
    const nose = keyed(t, [[W.takes - 0.3, -17], [W.takes + 0.9, -8.6], [W.ten + 0.1, 0], [W.street + 0.15, 10], [W.morning + 0.3, 13]]);
    this.street.lava.update({
      t, flow: t * 2.2, heat: 0.95, back: 1.6, lift: (x, z) => 7 * smoothstep(-24, -58, z), swell: 0.1,
      H: (s, x, z) => lerp(1.9, 3.2, clamp01((nose - z) / 40)) + 0.3 * Math.sin(x * 0.7),
      outline: [[-16, -88], [-15.5, -58], [-14, Math.min(-34, nose - 24)], [-12.2, nose - 12], [-7.8, nose - 5.0], [-1.6, nose], [4.6, nose - 0.8], [10.6, nose - 5.5], [13.4, nose - 13], [15.5, Math.min(-36, nose - 26)], [16.5, -58], [17, -88]],
      spine: (x, z) => [x * 0.45, Math.min(-66, z - 5)],
      cool: () => 0,
    });
    this.street.houses.forEach((h, i) => {
      const q = clamp01((nose - (h.z + 3.0) + (h.side > 0 ? 1.0 : 0) + (i % 3) * 0.5) / 7.5); // how far it has it
      const e = q * q * (3 - 2 * q);
      h.g.position.set(h.x + h.side * 0.7 * e, -1.15 * e + 0.05 * (q > 0 && q < 1 ? noise1(t * 21, i) : 0) + 0.12 * e * Math.sin(t * 1.7 + i * 2), h.z + 0.9 * e);
      h.g.rotation.set(0.1 * e * (i % 2 ? 1 : -0.6), 0.1 * e, h.side * -(0.2 * e + 0.02 * Math.sin(t * 19 + i) * (q > 0 && q < 0.8 ? 1 : 0)));
      if (q > 0.05) {
        const y = 4.6 - 1.4 * e;
        const s = Math.min(1, q * 2.5);
        emit({ n: 7, life: 0.9, at: (r) => V(h.x - h.side * 1.4 + (r(1) - 0.5) * 3.2, y + (r(2) - 0.5) * 1.6, h.z + 1.2 + (r(3) - 0.5) * 3.2), vel: (r) => V((r(4) - 0.5) * 0.8, 2.6 + 2 * r(5), 0.3), size: [1.1 * s, 1.7 * s], heat: 1.15, seed: 100 + i }, t, this.smokes);
        emit({ n: 3, life: 2.4, at: (r) => V(h.x + (r(1) - 0.5) * 3, y + 2.8, h.z + (r(3) - 0.5) * 3), vel: (r) => V(1.0 + r(4), 3 + 1.4 * r(5), 0), size: [0.9 * s, 3.6 * s], seed: 200 + i, shade: [0.7, 0.95] }, t, this.smokes);
        for (let j = 0; j < 3; j++) {
          const L = 1.3;
          const x = t / L + j * 0.27 + i * 0.13;
          const a = x - Math.floor(x);
          const h1 = hash1(Math.floor(x) * 3.1 + j + i * 7);
          this.blobs.push({ p: V(h.x + (h1 - 0.5) * 4 + a * 1.2, y + 1 + a * 5.5, h.z + 1), v: V(0, 0, 0), r: 0.07 * (1 - a) + 0.02, heat: 1 - a * 0.5 });
        }
      }
    });
  }
  /** jets off the pumps' manifold, starting one by one from t0 */
  /** the pumps drop into place one after another, the nearest first */
  popPumps(t: number, a: number, b: number) {
    this.popped = (i: number) => {
      const [, z] = pumpAt(i);
      return remap(t, lerp(a, b, (34.8 - z) / 37.3), lerp(a, b, (34.8 - z) / 37.3) + 0.24);
    };
    this.harbour.single.children.forEach((g, i) => {
      if (i >= 43) return;
      const k = this.popped!(i);
      g.visible = k > 0;
      const s = Math.max(0.01, easeOutBack(k, 2.2));
      g.scale.set(s, s * (1 + 0.25 * Math.sin(Math.PI * Math.min(1, k)) ), s);
      g.position.y = 1.1 * (1 - k) * (1 - k);
      g.rotation.z = 0.006 * Math.sin(t * 47 + i * 2.1);
    });
  }
  private popped: ((i: number) => number) | null = null;
  pumpsOn(t: number, t0: number) {
    const x = [-9.5, -6, -2.2, 1.8, 6.2];
    this.harbour.cannonRow.visible = true;
    x.forEach((tx, i) => {
      const on = t0 <= 0 ? 1 : easeOutCubic(remap(t, t0 + i * 0.16, t0 + i * 0.16 + 0.55));
      // the cannon turns with its aim; the water leaves its mouth along the barrel
      const [cx, cz] = cannonAt(i);
      const p = V(cx, CANNON.pivot, cz);
      const b = V(tx + 0.7 * Math.sin(t * 0.9 + i), 6.4 + 0.5 * Math.sin(t * 0.7 + i * 2), -9.4);
      const dir = arc(p, b, 3.6, 0.04).sub(p).normalize();
      const c = this.harbour.cannons[i];
      c.barrel.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
      c.group.scale.setScalar(t0 <= 0 ? 1 : Math.max(0.01, easeOutBack(remap(t, t0 + i * 0.16 - 0.75, t0 + i * 0.16 - 0.45), 1.6)));
      this.jet(i + 1, t, p.clone().addScaledVector(dir, CANNON.len * 0.96), b, 3.6, 0.1, 0.42, on);
      if (on > 0.9) emit({ n: 8, life: 2.2, at: (r) => V(tx + (r(1) - 0.5) * 1.6, 6.2, -8.6), vel: (r) => V((r(4) - 0.5) * 1.8, 1.8 + 2 * r(5), 0.8), size: [0.8, 4.0], seed: 300 + i }, t, this.puffs);
    });
    // each engine puffs on its own beat
    for (let i = 0; i < 43; i += 1) {
      const [px, pz] = pumpAt(i);
      if (t0 > 0 && this.popped && this.popped(i) < 1) continue;
      const b = t * 3.1 + i * 0.41;
      const a = b - Math.floor(b);
      this.smokes.push({ p: V(px + 0.5, 1.75 + a * 0.9, pz - 0.1), size: 0.16 + 0.5 * a, age: a * 0.95, shade: 1.05, rot: i + Math.floor(b) });
    }
  }
  private chunkAt(p: THREE.Vector3, pitch: number, roll: number, yaw = 0) {
    const g = this.chunk.group;
    g.visible = true;
    g.position.copy(p);
    g.rotation.set(pitch, yaw, roll, 'YXZ');
    g.updateMatrixWorld();
  }
  private sheepOn(t: number, o: { x?: number; z?: number; look?: number; blink?: boolean; lean?: number; s?: number } = {}) {
    const s = this.sheep;
    const p = V(o.x ?? 0.4, this.chunk.top - 0.05, o.z ?? -2.6).applyMatrix4(this.chunk.group.matrixWorld);
    s.mesh.visible = true;
    s.mesh.scale.setScalar(o.s ?? 1.3);
    s.mesh.position.copy(p);
    const c = this.core.camera.position;
    s.mesh.rotation.set(0, Math.atan2(c.x - p.x, c.z - p.z), 0);
    if (this.redraw) s.set({ chew: Math.round(((t * 1.5) % 1) * 12) / 12, blink: o.blink ? 1 : 0, look: o.look ?? 0, lean: o.lean ?? 0 });
  }
  /** the crack, the lurch, the slide begins */
  breakOff(t: number) {
    const p = surfAt(surfU(t));
    const j = smoothstep(W.snaps - 0.05, W.snaps + 0.16, t);
    const w = t > W.stadium - 0.6 && t < W.snaps ? 0.16 * noise1(t * 24, 9) : 0;
    this.chunkAt(p.clone().add(V(w, w - 2.6 * j, 3.2 * j)), 0.1 * j + 0.06 * easeInCubic(remap(t, W.snaps, W.comes)), 0.08 * j + w * 0.05, -0.12);
    this.sheepOn(t, { look: 0, lean: -0.1 * j, s: 1.5 });
    // light in the crack before it goes, then the burst along the break
    const g = smoothstep(W.stadium - 0.6, W.snaps, t);
    if (g > 0) emit({ n: 18, life: 0.8, at: (r) => p.clone().add(V((r(1) - 0.5) * 25, 1 + 9 * r(2), -1 + 3 * r(3))), vel: (r) => V((r(4) - 0.5) * 3, 3 + 3 * r(5), 2), size: [1.2 * g, 3.2 * g], heat: 1.05, seed: 380, from: W.stadium - 0.6 }, t, this.smokes);
    if (t > W.snaps - 0.05) {
      emit({ n: 40, life: 2.4, at: (r) => p.clone().add(V((r(1) - 0.5) * 30, 2 + r(2) * 9, -3 + r(3) * 5)), vel: (r) => V((r(4) - 0.5) * 16, 2 + 7 * r(5), 5 * r(6)), size: [3, 11], seed: 400, from: W.snaps - 0.1, to: W.snaps + 0.45 }, t, this.smokes);
      this.rocks(t - W.snaps, p.clone().add(V(0, 9, 6)), 40, 15, 1.3, 15, 1);
    }
  }
  /** thrown pieces: from p, n of them, speed, size, gravity: dark rock, and small glowing crumbs among it */
  private rocks(a: number, p: THREE.Vector3, n: number, speed: number, size: number, g: number, seed: number) {
    if (a < 0) return;
    for (let i = 0; i < n; i++) {
      const h = (k: number) => hash1(i * 6.1 + k * 3.7 + seed * 11);
      const an = h(1) * 6.283;
      const v = V(Math.cos(an) * speed * (0.3 + h(2)), speed * (0.35 + 0.9 * h(3)), Math.sin(an) * speed * 0.5 * h(4) + speed * 0.5);
      const q = p.clone().addScaledVector(v, a);
      q.y -= 0.5 * g * a * a;
      if (i % 5 < 2) this.dirtAt.push([q, size * (0.25 + 0.6 * h(5) * h(5)), a * (3 + 5 * h(6)) + i, [0.62, 0.3, 0.26]]);
      else this.blobs.push({ p: q, v: V(v.x, v.y - g * a, v.z), r: size * (0.07 + 0.2 * h(5) * h(5)), heat: Math.max(0.2, 0.8 - a * 0.6) });
    }
  }
  /** riding the river down, a bow wave of melt in front */
  surf(t: number) {
    const u = surfU(t);
    const p = surfAt(u);
    const d = surfLine.getTangentAt(u);
    const pitch = Math.atan2(-d.y, d.z) * 0.62;
    const late = t >= W.straight;
    const calm = late ? 0.35 : 1;
    const g = remap(t, W.straight, W.it);
    this.chunkAt(p.clone().add(V(0, 0.8 + 0.7 * calm * Math.sin(t * 5.3), 0)), pitch * 0.6 + 0.06 * calm * Math.sin(t * 4.1), 0.08 * calm * Math.sin(t * 3.3), -0.1);
    this.sheepOn(t, { x: late ? lerp(-1.7, 0.4, g) + 0.25 * Math.sin(t * 6) : 0.6 + 0.9 * Math.sin(t * 1.9), lean: -0.12 * Math.sin(t * 3.3), s: 1.5, z: late ? lerp(4.8, 2.7, g) : -2.6 });
    for (let i = 0; i < 46; i++) {
      const L = 0.8;
      const x = t / L + hash1(i * 3.7);
      const c = Math.floor(x);
      const a = (x - c) * L;
      const h = (k: number) => hash1(i * 5.3 + c * 3.9 + k * 7.7);
      const b0 = surfAt(surfU(t - a));
      const sd = h(1) * 2 - 1;
      const q = b0.clone().add(V(sd * 12, 1.2, 9 - 5 * Math.abs(sd))).addScaledVector(V(sd * 9, 9 + 7 * h(2), 8), a);
      q.y -= 13 * a * a;
      this.blobs.push({ p: q, v: V(sd * 9, 9 + 7 * h(2) - 26 * a, 8), r: 0.3 + 0.75 * h(3) * h(4), heat: 1 - a * 0.5 });
    }
    emit({ n: 26, life: 1.6, at: (r, tt) => surfAt(surfU(tt)).add(V((r(1) - 0.5) * 24, 1 + 3 * r(2), -4 + 12 * r(3))), vel: (r) => V((r(4) - 0.5) * 6, 3 + 3 * r(5), -2), size: [2, 7.5], seed: 500, heat: 0.35 }, t, this.smokes);
    const c = this.core.camera.position;
    this.smokes = this.smokes.filter((q) => q.p.distanceTo(c) > 11 + q.size);
  }
  /** it arrives: hits the black wall at W.slams, rocks once, stays */
  slam(t: number) {
    const a = t - W.slams;
    const from = surfAt(surfU(W.it - 0.1)).add(V(0, 0.8, 0));
    const k = easeInCubic(remap(t, W.it - 0.35, W.slams));
    const p = from.lerp(CHUNK_STOP, a > 0 ? 1 : k);
    const rock = a > 0 ? Math.exp(-a * 5) * Math.cos(a * 15) : 0;
    this.chunkAt(p.add(V(0, a > 0 ? 0.9 * Math.exp(-a * 5) * Math.abs(Math.sin(a * 12)) : 0, 0)), (a > 0 ? 0 : 0.1 * (1 - k)) + 0.11 * rock, 0.02 * rock, -0.1);
    this.sheepOn(t, { x: 0.8, z: 3.4, blink: a > 0.65 && a < 0.78 });
    if (a > -0.02 && a < 3.2) {
      emit({ n: 60, life: 2.3, at: (r) => V((r(1) - 0.5) * 26, 6 + 4 * r(2), -10.5 + r(3) * 2), vel: (r) => V((r(4) - 0.5) * 9, 1.5 + 4.5 * r(5), 2.5 + 4 * r(6)), size: [1.4, 6.8], seed: 600, from: W.slams - 0.02, to: W.slams + 0.3 }, t, this.smokes);
      this.rocks(a, V(-1, 9, -10.5), 34, 9.5, 0.6, 15, 3);
      this.throwDirt(a, V(-1.5, 8.4, -9.4), 34, 7.5, 0.42, 5, [0.38, 0.33, 0.46]);
      // one pebble, late, for his hat
      const b = t - (W.dead - 0.28);
      if (b > 0) {
        const f = Math.min(b, 0.42);
        const q = V(-2.6, 5.6 - 21 * f * f, 1.75);
        if (b > 0.42) q.add(V((b - 0.42) * 1.6, 2.3 * (b - 0.42) - 7 * (b - 0.42) ** 2, 0.3 * (b - 0.42)));
        this.dirtAt.push([q, 0.09, b * 9, [0.4, 0.34, 0.48]]);
      }
    }
  }
  private dirtAt: [THREE.Vector3, number, number, [number, number, number]][] = [];
  private throwDirt(a: number, p: THREE.Vector3, n: number, speed: number, size: number, seed: number, col: [number, number, number], spread = 12) {
    if (a < 0) return;
    for (let i = 0; i < n; i++) {
      const h = (k: number) => hash1(i * 4.3 + k * 5.9 + seed * 13);
      const v = V((h(1) - 0.5) * speed, speed * (0.25 + 0.8 * h(2)), speed * (0.3 + 0.9 * h(3)));
      const q = p.clone().add(V((h(4) - 0.5) * spread, (h(5) - 0.5) * 3, 0)).addScaledVector(v, a);
      q.y -= 7.5 * a * a;
      if (q.y < -0.5) continue;
      this.dirtAt.push([q, size * (0.25 + 1.2 * h(6) * h(7)), a * (4 + 6 * h(8)) + i, col]);
    }
  }
  /** the lava turns along the walls, stands up behind the mayor's, and comes through it on the last word */
  overtop(t: number) {
    const headAt = (tt: number) => clamp01(keyed(tt, [[W.turns + 0.05, 0.0], [W.goes - 0.1, 0.27], [W.easier - 0.15, 0.35], [W.finds - 0.05, 1]]));
    const g = headAt(t);
    const looks = smoothstep(W.goes - 0.15, W.goes + 0.1, t) * (1 - smoothstep(W.easier - 0.1, W.easier + 0.3, t));
    const sway = 2.0 * looks * Math.sin((t - W.goes + 0.1) * 7.4);
    this.stream.mesh.visible = g > 0.02 && t < W.last - 0.1;
    if (this.stream.mesh.visible) {
      // a tongue along the line: down one side of it, round the head, back up the other
      const L: [number, number][] = [];
      const R: [number, number][] = [];
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const u = (i / n) * g;
        const p = streamLine.getPointAt(u);
        const d = streamLine.getTangentAt(u);
        const l = Math.hypot(d.x, d.z) || 1;
        const w = (i === n ? 1.7 : 2.5) + 0.35 * Math.sin(i * 2.1 + t * 1.3) + (i >= n - 1 ? 0.5 * looks : 0);
        const o = sway * (i === n ? 0.85 : i === n - 1 ? 0.4 : i === n - 2 ? 0.1 : 0);
        L.push([p.x + (d.z / l) * (w + o), p.z - (d.x / l) * (w + o)]);
        R.unshift([p.x - (d.z / l) * (w - o), p.z + (d.x / l) * (w - o)]);
      }
      const h = streamLine.getPointAt(g);
      const hd = streamLine.getTangentAt(g);
      const tip: [number, number] = [h.x + hd.x * 1.9 + hd.z * sway * 1.15, h.z + hd.z * 1.9 - hd.x * sway * 1.15];
      this.stream.mesh.position.y = 12.7;
      this.stream.update({
        t, flow: t * 6, heat: 1.05, back: 0.35, swell: 0.1,
        H: (s, x, z) => 2.1 + (0.5 + 1.2 * looks) * Math.exp(-((x - tip[0]) ** 2 + (z - tip[1]) ** 2) / 10),
        outline: [...R.reverse().slice(0, -1), R[R.length - 1], tip, ...L.reverse()],
        spine: (x, z) => {
          // the nearest point of the line
          let b = 1e9;
          let o: [number, number] = [x, z];
          for (let i = 0; i <= 16; i++) {
            const p = streamLine.getPointAt((i / 16) * g);
            const e = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (e < b) {
              b = e;
              o = [p.x, p.z];
            }
          }
          return o;
        },
        cool: () => 0,
      });
      emit({ n: 16, life: 0.9, at: (r, tt) => streamLine.getPointAt(clamp01(headAt(tt))).clone().add(V((r(1) - 0.5) * 3, 1.2, (r(2) - 0.5) * 3)), vel: (r) => V((r(4) - 0.5) * 2, 1.6 + 1.6 * r(5), 0), size: [0.6, 2.4], seed: 720, shade: [0.8, 1] }, t, this.smokes);
      this.blobs.push(...fountain(t, h.clone().add(V(0, 1.4, 0)), 12, 6, 3.4, 0.16, 77, 9));
    }
    this.can.visible = false;
    const rise = easeInOutCubic(remap(t, W.finds - 0.55, W.last + 0.02));
    const tb = W.last + 0.04;
    const br = t > tb ? easeOutCubic(remap(t, tb, tb + 0.75)) : 0;
    const H = this.wall.H;
    this.over.mesh.visible = rise > 0.001;
    if (rise > 0.001)
      this.over.update({
        t, flow: t * 5, heat: 1.05, back: 1.5, swell: 0.25 + 0.4 * br,
        H: (s, x, z) => {
          const c = Math.exp(-Math.pow((x - 32.6) / 7.5, 2));
          const up = lerp(7, H + 0.4 + 5.6 * c, rise);
          return lerp(up, lerp(5.2, 14.5, clamp01((-z - 6) / 9)), br * c);
        },
        outline: [[15, -48], [16.5, -35], [20.5, -25.5], [25.5, lerp(-22, -17.2, rise) + 3 * br], [28.6, lerp(-21, -15.4, rise) + 8.5 * br], [32.6, lerp(-21, -14.8, rise) + 11 * br], [36.6, lerp(-21, -15.4, rise) + 8.5 * br], [39.8, lerp(-22, -17.2, rise) + 3 * br], [45.5, -25], [50.5, -35], [52, -48]],
        spine: (x, z) => [lerp(x, 33, 0.4), Math.min(-40, z - 6)],
        cool: () => 0,
      });
    // the wall gives way in the middle; the pole and the bunting come down with it
    const w = this.wall;
    w.party.visible = true;
    w.breach(br);
    for (const r of w.ribbon) r.visible = false;
    const pan = smoothstep(W.finds + 0.0, W.finds + 0.22, t);
    const fling = Math.max(0, t - tb);
    const pos = V(33.0, w.H - 0.3, -11.4);
    if (br <= 0) pos.y = w.ground(33.0, -11.4);
    else {
      const k = clamp01(fling / 0.62);
      const c = this.core.camera.position;
      pos.lerp(V(c.x + 0.3, c.y - 1.15, c.z - 2.7), k * (0.6 + 0.4 * k)).add(V(0, 2.6 * Math.sin(Math.PI * k), 0));
    }
    this.put('mayor', pos, {
      face: pan > 0.4 ? 'scream' : 'smug', arms: pan > 0.1 ? 'can' : 'hips', armsFrom: 'hips', armsK: pan, phase: clamp01(0.75 + 0.25 * Math.sin(t * 30)), turn: 0.4, look: 0.5, shake: pan * 5 * Math.sin(t * 60), lean: 0.05 * pan, emanata: pan,
    });
    if (fling > 0) this.cast.mayor.mesh.rotateZ(-0.5 * Math.sin(fling * 5.5));
    else this.cast.mayor.mesh.scale.setScalar(1 + 0.6 * (1 - smoothstep(W.easier + 0.3, W.finds, t))); // far off he still has to read
    if (pan > 0.6 && fling === 0) {
      // the can's few drops
      const m = this.cast.mayor;
      for (let i = 0; i < 9; i++) {
        const x = t * 2.6 + i / 9;
        const a = (x - Math.floor(x)) * 0.5;
        const p = m.point(300 + (i % 3) * 9, 588, 0.05).add(V(a * 0.5, -4.5 * a * a, 0));
        this.dropsAt.push([p, 0.05]);
      }
    }
    if (fling > 0) {
      emit({ n: 46, life: 1.3, at: (r) => V(32 + (r(1) - 0.5) * 17, 2 + 9 * r(2), -7), vel: (r) => V((r(4) - 0.5) * 14, 2 + 7 * r(5), 6 + 7 * r(6)), size: [1.6, 7], seed: 700, from: tb - 0.02, to: tb + 0.25, shade: [0.8, 1] }, t, this.smokes);
      this.throwDirt(fling, V(32, 9, -8), 76, 15, 0.5, 9, [0.82, 0.52, 0.3], 16);
      this.rocks(fling, V(32, 11, -9), 40, 14, 0.7, 16, 5);
    }
  }
  private dropsAt: [THREE.Vector3, number][] = [];

  // ---------------------------------------------------------------- drawing
  /** The shots on screen at t and their weights (two during a dissolve). */
  private shotsAt(t: number): [Shot, number][] {
    const out: [Shot, number][] = [];
    const S = this.shots;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      const inD = s.dissolve ? D / 2 : 0;
      const outD = S[i + 1]?.dissolve ? D / 2 : 0;
      if (t < s.a - inD || t >= s.b + outD) continue;
      let w = 1;
      if (inD > 0 && t < s.a + inD) w = remap(t, s.a - inD, s.a + inD);
      if (outD > 0 && t > s.b - outD) w = Math.min(w, 1 - remap(t, s.b - outD, s.b + outD));
      if (w > 0.001) out.push([s, w]);
    }
    if (!out.length) out.push([S[S.length - 1], 1]);
    return out;
  }

  private setLook(look: Look, cam: Cam, t: number) {
    this.look = look;
    this.hemi.color.set(look.hemiSky);
    this.hemi.groundColor.set(look.hemiGround);
    this.hemi.intensity = look.hemi;
    this.key.color.set(look.keyColor);
    this.key.intensity = look.key;
    const [cx, cz, half] = look.shadow;
    // the shadow box follows what the camera looks at, in steps so its edge never crawls
    const step = 4;
    const onSet = Math.abs(cx) > 100;
    const x = onSet ? cx : Math.round(cam.tgt.x / step) * step;
    const z = onSet ? cz : Math.round(cam.tgt.z / step) * step;
    this.key.target.position.set(x, 0, z);
    this.key.position.set(x, 0, z).addScaledVector(look.keyDir, 80);
    const sc = this.key.shadow.camera;
    if (sc.right !== half) {
      sc.left = sc.bottom = -half;
      sc.right = sc.top = half;
      sc.updateProjectionMatrix();
    }
    this.fog.color.set(look.fog);
    this.fog.density = look.fogDensity;
    this.sky.set(look.sky, t, cam.pos);
    const glow = look.glow * (1 + 0.07 * Math.sin(t * 8.3) + 0.05 * Math.sin(t * 13.7));
    this.lamp.intensity = onSet ? 0 : glow;
    const inStreet = this.sets.street.visible;
    const onRide = this.chunk.group.visible && Math.abs(cam.tgt.z) > 30;
    if (inStreet) this.lamp.position.set(0, 7, clampTo(cam.tgt.z + 6, -22, 6));
    else if (this.over.mesh.visible) this.lamp.position.set(32.6, 19, -9);
    else if (onRide) this.lamp.position.copy(this.chunk.group.position).add(V(0, 4, 17));
    else this.lamp.position.set(clampTo(cam.tgt.x, -6, 12), 8, -4.5);
    if (onRide) this.lamp.intensity *= 2.4;
    if (this.over.mesh.visible) this.lamp.intensity *= 0.45;
    if (cx > 100) {
      // the candle's own light
      this.lamp.position.set(TABLE_X - 0.25, 4.4, -0.6);
      this.lamp.intensity = 46 * (1 + 0.06 * Math.sin(t * 17));
    }
    const sun = look.keyDir;
    for (const m of this.lavas) {
      const u = m.uniforms;
      u.uSun.value.copy(sun);
      u.uSunCol.value.set(look.keyColor).multiplyScalar((look.key / Math.PI) * 1.15);
      u.uAmb.value.set(look.hemiSky).multiplyScalar(look.hemi / Math.PI);
      u.uGlow.value = look.melt;
      u.uCrustA.value.set(look.crust[0]);
      u.uCrustB.value.set(look.crust[1]);
    }
    const s = this.harbour.seaMat.uniforms;
    s.uDeep.value.set(look.sea.deep);
    s.uMid.value.set(look.sea.mid);
    s.uLine.value.set(look.sea.line);
    s.uGlint.value = look.sea.glint;
    s.uHot.value.setRGB(1.5 * look.sea.hot, 0.42 * look.sea.hot, 0.06 * look.sea.hot);
    s.uHotAt.value.set(-13, 0, -24);
    s.uHotR.value = 26;
    s.uSunDir.value.copy(sun);
    const tone = (c: Clouds, a: [string, string], under: number) => {
      c.mat.uniforms.uLit.value.set(a[0]);
      c.mat.uniforms.uDark.value.set(a[1]);
      c.mat.uniforms.uUnder.value.setRGB(1.1 * under, 0.3 * under, 0.04 * under);
    };
    tone(this.steam, look.steam, look.under * 0.55);
    tone(this.smoke, look.smoke, look.under);
    glass().color.setRGB(...look.glass);
    (this.craterGlow.material as THREE.SpriteMaterial).color.setRGB(1.5 * look.melt, 0.45 * look.melt, 0.08 * look.melt);
    for (const a of Object.values(this.cast)) {
      (a.colorMat.uniforms.uTint.value as THREE.Color).setRGB(...look.tint);
      (a.colorMat.uniforms.uRim.value as THREE.Color).setRGB(look.rim, 0, 0);
    }
    (this.sheep.mat.uniforms.uTint.value as THREE.Color).setRGB(...look.tint);
  }

  private aim(q: THREE.PerspectiveCamera, c: Cam) {
    q.fov = c.fov ?? 50;
    q.updateProjectionMatrix();
    q.position.copy(c.pos);
    q.up.set(0, 1, 0);
    q.lookAt(c.tgt);
    if (c.roll) q.rotateZ(c.roll);
    q.updateMatrixWorld();
  }

  /** How far the picture moves over the shutter, in output pixels. */
  private shutterPx(shot: Shot, t0: number, t1: number) {
    const { W: w, H } = this.core;
    const [a, b] = this.probeCams;
    for (const [q, tt] of [[a, t0], [b, t1]] as [THREE.PerspectiveCamera, number][]) {
      q.aspect = w / H;
      this.aim(q, handheld(shot.cam(tt), tt, shot.hand ?? 1));
    }
    let px = 0;
    for (const nx of [-0.8, 0, 0.8])
      for (const ny of [-0.8, 0, 0.8])
        for (const d of [4, 9, 25]) {
          const v = V(nx, ny, 0.5).unproject(a).sub(a.position).normalize().multiplyScalar(d).add(a.position);
          const p0 = v.clone().project(a);
          const p1 = v.clone().project(b);
          if (Math.abs(p1.z) <= 1) px = Math.max(px, Math.hypot(((p1.x - p0.x) * w) / 2, ((p1.y - p0.y) * H) / 2));
        }
    return px;
  }

  private renderShot(shot: Shot, t: number, weight: number) {
    const look = this.lookAt(shot, t);
    const p: Shot = shot.part ? shot.part(t) : shot;
    const free = (globalThis as { __cam?: Cam & { p: number[]; q: number[] } }).__cam;
    const cam: Cam = free ? { pos: V(free.p[0], free.p[1], free.p[2]), tgt: V(free.q[0], free.q[1], free.q[2]), fov: free.fov ?? 50 } : handheld(shot.cam(t), t, p.hand ?? 1);
    this.aim(this.core.camera, cam);
    this.placed.clear();
    this.curT = t;
    this.puffs = [];
    this.smokes = [];
    this.blobs = [];
    this.confettiAt = [];
    this.dirtAt = [];
    this.dropsAt = [];
    this.jetsOn.clear();
    for (const g of Object.values(this.sets)) g.visible = false;
    this.chunk.group.visible = this.sheep.mesh.visible = this.can.visible = this.stream.mesh.visible = this.over.mesh.visible = this.craterGlow.visible = false;
    this.harbour.sailor.visible = this.harbour.single.visible = this.harbour.cannonRow.visible = false;
    for (const m of this.extras) m.visible = false;
    this.wall.park();
    p.act(t, this);
    for (const k of Object.keys(this.cast) as Who[]) if (!this.placed.has(k)) this.cast[k].hide();
    this.jets.forEach((j, i) => (j.group.visible = this.jetsOn.has(i)));
    this.steam.set(this.puffs, cam.pos);
    this.smoke.set(this.smokes, cam.pos);
    this.bombs.set(this.blobs);
    this.flying(t);
    this.setLook(look, cam, t);
    this.scene.updateMatrixWorld();
    this.core.view(this.scene, weight, {
      clear: new THREE.Color(look.fog),
      ink: look.ink,
      inkFar: look.inkFar,
      bloom: look.bloom,
      bloomThreshold: look.bloomThreshold,
    });
  }
  /** dirt, confetti and drops share one instanced mesh */
  private flying(t: number) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    let n = 0;
    const max = this.debris.instanceMatrix.count;
    for (const [p, s, a, col] of this.dirtAt) {
      if (n >= max) break;
      m.compose(p, q.setFromEuler(new THREE.Euler(a, a * 0.7, a * 0.3)), V(s, s * 0.8, s));
      this.debris.setMatrixAt(n, m);
      this.debris.setColorAt(n++, c.setRGB(col[0] * 1.5, col[1] * 1.5, col[2] * 1.5));
    }
    const cs = ['#ff4a3a', '#ffd24a', '#4ab0ff', '#ffffff', '#5ad07a', '#ff8ac0'];
    this.confettiAt.slice(0, 90).forEach(([p, i, a], j) => {
      m.compose(p, q.setFromEuler(new THREE.Euler(a * 7 + i, a * 5, i)), V(0.15, 0.1, 1));
      this.paper.setMatrixAt(j, m);
      this.paper.setColorAt(j, c.set(cs[i % 6]));
    });
    this.paper.count = Math.min(90, this.confettiAt.length);
    this.paper.visible = this.paper.count > 0;
    this.paper.instanceMatrix.needsUpdate = true;
    if (this.paper.instanceColor) this.paper.instanceColor.needsUpdate = true;
    this.dropsAt.slice(0, 24).forEach(([p, s], i) => {
      m.compose(p, q.identity(), V(s, s * 1.5, s));
      this.drops.setMatrixAt(i, m);
    });
    this.drops.count = Math.min(24, this.dropsAt.length);
    this.drops.visible = this.drops.count > 0;
    this.drops.instanceMatrix.needsUpdate = true;
    this.debris.count = n;
    this.debris.visible = n > 0;
    this.debris.instanceMatrix.needsUpdate = true;
    if (this.debris.instanceColor) this.debris.instanceColor.needsUpdate = true;
    void t;
  }

  private lookAt(s0: Shot, t: number): Look {
    const m = s0.mix ? s0.mix(t) : null;
    if (!m) {
      const x = s0.part ? s0.part(t) : s0;
      return typeof x.look === 'function' ? x.look(t) : x.look;
    }
    return blendObj(this.lookAt(m.A, t), this.lookAt(m.B, t), m.k) as Look;
  }

  frame(t: number, fps: number, quality: number) {
    const on = this.shotsAt(t);
    const two = on.length === 2;
    this.core.begin();
    on.forEach(([shot, w], li) => {
      this.core.setLayer(two ? li : 0);
      let n = 1;
      let shutter = 0;
      if (quality > 0) {
        const fast = smoothstep(25, 70, this.shutterPx(shot, t - 0.5 / fps, t + 0.5 / fps));
        shutter = Math.min(shot.shutterMax ?? 1, lerp(0.15, 0.32, fast)) / fps;
        const px = this.shutterPx(shot, t - shutter / 2, t + shutter / 2);
        n = Math.max(1, Math.min(12, Math.ceil(px / 5)));
        if (px > 12 * 6) shutter *= 72 / px;
      }
      for (let s = 0; s < n; s++) {
        this.redraw = s === 0;
        this.renderShot(shot, n > 1 ? t + ((s + 0.5) / n - 0.5) * shutter : t, (two ? 1 : w) / n);
      }
    });
    this.core.setLayer(0);
    const gradeOf = (s0: Shot): Grade => {
      const m = s0.mix ? s0.mix(t) : null;
      if (m) return blendObj(gradeOf(m.A), gradeOf(m.B), m.k) as Grade;
      const s = s0.part ? s0.part(t) : s0;
      const g: Grade = { ...DEFAULT_GRADE, ...this.lookAt(s, t).grade, ...(s.grade ? s.grade(t) : {}) };
      for (const k of ['exposure', 'gamma', 'lift', 'contrast', 'sat'] as const) g[k] = (g[k] ?? 1) * (TRIM[k] ?? 1);
      return g;
    };
    if (two) {
      const [[s0, w0], [s1, w1]] = on;
      this.core.finish(gradeOf(s0), gradeOf(s1), w1 / Math.max(1e-6, w0 + w1));
    } else this.core.finish(gradeOf(on[0][0]));
  }

  dispose() {
    this.core.dispose();
  }
}
/** A value through [time, value] keys, eased between them without stopping. */
function keyed(t: number, k: [number, number][]) {
  const g = keyPath(k.map(([a, v]) => ({ t: a, pos: V(v, a, 0), tgt: V(0, 0, 0) })));
  return g(t).pos.x;
}
const clampTo = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Blend two looks or grades, k of the way from a to b. */
export function blendObj(a: object, b: object, k: number): object {
  const A = a as Record<string, unknown>;
  const B = b as Record<string, unknown>;
  const o: Record<string, unknown> = { ...(k < 0.5 ? A : B) };
  for (const key of Object.keys(B)) {
    const x = A[key];
    const y = B[key];
    const mixCol = (p: string, q: string) => '#' + new THREE.Color(p).lerp(new THREE.Color(q), k).getHexString();
    if (typeof x === 'number' && typeof y === 'number') o[key] = lerp(x, y, k);
    else if (Array.isArray(x) && Array.isArray(y) && key !== 'shadow') o[key] = y.map((v: number | string, i: number) => (typeof v === 'number' ? lerp(x[i] as number, v, k) : mixCol(x[i] as string, v)));
    else if (typeof x === 'string' && typeof y === 'string' && /^#[0-9a-f]{6}$/i.test(x) && /^#[0-9a-f]{6}$/i.test(y)) o[key] = mixCol(x, y);
    else if (x instanceof THREE.Vector3 && y instanceof THREE.Vector3) o[key] = x.clone().lerp(y, k).normalize();
    else if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !(x instanceof THREE.Vector3)) o[key] = blendObj(x, y, k);
  }
  return o;
}
void joinAt;
void arc;
void flat;

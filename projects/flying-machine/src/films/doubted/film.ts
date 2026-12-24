// "Doubted": a young inventor, a town that laughs, and a flying machine. The narration is the user's own script and
// voice; every time below comes from its words. Built on the kit's starter (the Shot fields, joins, camera helpers,
// motion blur, ink and grade are the kit's).
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Actor, Pose } from '../../engine/cast';
import { Sky } from '../../engine/sky';
import { PuffSystem } from '../../engine/vfx';
import { easeFlight, easeInCubic, easeInOutCubic, easeInOutSine, easeOutBack, easeOutCubic, easeSnap, keyed, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BARN, BARN_OUT, Bits, buildWorld, DESK, HAY, PIER, puffBurst, SEA_CLIFF, SetName, STREET, World } from './world';
import { DAY, DESK_LOOK, EnvKind, Look, MOON_DIR, NIGHT, RAIN, ROOM, skyLight, STREET_DAY, STREET_DUSK, SUNSET, TRIM } from './looks';
import words from './words.json';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const D = 9 / 30; // a dissolve's length: 9 frames (mill round 94: the reference's are 5 to 9)
/** fov is vertical, in degrees. A 9x16 frame is 0.56 as wide as it is tall: line things up in depth, not side by side. */
export interface Cam { pos: THREE.Vector3; tgt: THREE.Vector3; fov?: number; roll?: number }

// ---------------------------------------------------------------- shots
export interface Shot {
  id: string; // a name you'll recognise in the logs
  a: number; // start and end, seconds: always from W
  b: number;
  dissolve?: boolean; // comes in on a dissolve of D (else a cut): keep them for changes of place
  look: Look;
  cam: (t: number) => Cam;
  act?: (t: number, f: Film) => void; // place the cast (f.put) and move anything that moves
  blur?: number; // motion-blur subframes at quality 1 (default 2, raised on fast moves)
  shutter?: number; // in frames; unset = adaptive (blur only on fast moves)
  shutterMax?: number; // a ceiling on the adaptive shutter: a face stays readable through a fast move
  grade?: (t: number) => Partial<Grade>; // on top of the look's grade
  aperture?: number; // depth of field (0, the default, is off); the focus is where the camera aims
  hand?: number; // the handheld wobble's strength (1 = default, 0 = locked off)
  focus?: (t: number) => number; // a focus distance override, metres
  part?: (t: number) => Shot; // set by join(): the part on screen at t, for its look, action, lens and handheld
  mix?: (t: number) => { A: Shot; B: Shot; k: number } | null; // set by join(): inside the move, both parts and how far along
}

// ---------------------------------------------------------------- joins: two shots as one camera move
// The reference's cut rate is usually far under one cut per line (the worked example's reference 5.5 to 21 a minute;
// a starter film that cuts on every line measured 36). A join turns a cut into a camera move: shot A until `at`, then
// a move of `blend` seconds into shot B, the cast switching to B's places at `at`, inside the move's motion blur.
// What reverse-video's cut detector still counts as a cut (all found by measuring, none visible on stills):
// - a move under about 0.7 s (a 0.3 s whip measured as a hard cut): keep `blend` at 0.7 to 1.4 s;
// - the light switching in one frame inside a smooth move: here the whole look blends inside the move (every light,
//   the cast's tint, the fog, bloom, depth of field and the grade), so give each shot its own look freely;
// - someone vanishing in front of the lens when the cast switch: put the same people in both shots, or keep the
//   path clear of them (`lift` cranes the camera over heads on the way);
// - a camera that turns 100 degrees or more: a slid aim point passes under the lens and the move looks at the floor;
//   `turn` turns the camera on the short arc instead. Only where the aims are far apart: turning every join made
//   more hard cuts, not fewer.
// Check a join on the measured render (scripts/cutspots.py on its work folder, or the detector's cut list), never on
// stills: three rounds of a test film "passed" on stills a few frames apart and the detector still counted the cut.
/** Two shots as one camera move into B, centred on `at` (seconds, from W). */
function join(A: Shot, B: Shot, at: number, blend = 0.9, lift = 0, turn = false): Shot {
  const cam = (t: number): Cam => {
    if (t <= at - blend / 2) return A.cam(t);
    if (t >= at + blend / 2) return B.cam(t);
    const k = easeInOutCubic(remap(t, at - blend / 2, at + blend / 2));
    const ca = A.cam(t);
    const cb = B.cam(t);
    const pos = ca.pos.clone().lerp(cb.pos, k);
    pos.y += lift * Math.sin(Math.PI * k); // a crane over heads on the way
    const da = ca.tgt.clone().sub(ca.pos);
    const db = cb.tgt.clone().sub(cb.pos);
    let tgt = ca.tgt.clone().lerp(cb.tgt, k);
    if (turn && da.angleTo(db) > 1.75) {
      // yaw on the short arc, pitch and aim distance, from the moving camera
      const la = da.length();
      const lb = db.length();
      const ya = Math.atan2(da.x, da.z);
      let dy = Math.atan2(db.x, db.z) - ya;
      while (dy > Math.PI) dy -= 2 * Math.PI;
      while (dy < -Math.PI) dy += 2 * Math.PI;
      const yaw = ya + dy * k;
      const pitch = lerp(Math.asin(da.y / la), Math.asin(db.y / lb), k);
      tgt = pos.clone().add(V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(lerp(la, lb, k)));
    }
    return { pos, tgt, fov: lerp(ca.fov ?? 50, cb.fov ?? 50, k), roll: lerp(ca.roll ?? 0, cb.roll ?? 0, k) };
  };
  const mix = (t: number): { A: Shot; B: Shot; k: number } | null => {
    if (Math.abs(t - at) < blend / 2) return { A, B, k: easeInOutCubic(remap(t, at - blend / 2, at + blend / 2)) };
    const x = t < at ? A : B;
    return x.mix ? x.mix(t) : null;
  };
  // a joined shot can join again: part and mix look inside
  const part = (t: number): Shot => {
    const x = t < at ? A : B;
    return x.part ? x.part(t) : x;
  };
  return { ...A, id: `${A.id} + ${B.id}`, b: B.b, dissolve: A.dissolve, cam, part, mix, blur: Math.max(A.blur ?? 2, B.blur ?? 2, 3) };
}
/** Join the shot whose id starts with `id` to the one after it, in place. */
function joinAt(L: Shot[], id: string, at: number, blend = 0.9, lift = 0, turn = false) {
  const i = L.findIndex((x) => x.id.startsWith(id));
  if (i < 0 || i + 1 >= L.length) throw new Error(`doubted: no shot "${id}" with a shot after it to join`);
  L.splice(i, 2, join(L[i], L[i + 1], at, blend, lift, turn));
}

// ---------------------------------------------------------------- camera helpers. mill also has bez (a curved move),
// keyPath (one camera through many keyframes) and shake (impacts): copy them from films/mill/film.ts as you need them
/** A straight move from p0 to p1 between times a and b. */
function move(t: number, a: number, b: number, p0: THREE.Vector3, p1: THREE.Vector3, ease = easeInOutCubic) {
  return p0.clone().lerp(p1, ease(remap(t, a, b)));
}
/** A slow gimbal drift: a little life in a camera that would otherwise sit still. */
function drift(p: THREE.Vector3, t: number, k = 1) {
  return p.clone().add(V(noise1(t * 0.6, 11) * 0.03 * k, noise1(t * 0.5, 12) * 0.02 * k, noise1(t * 0.55, 13) * 0.03 * k));
}
/** Handheld: a small aim and roll wobble at 2 to 6 Hz, the same angle near or far. renderShot applies it to every
 *  shot at the shot's `hand` (mill: the reference's frame-to-frame jitter is 0.5 to 2.5% of the frame's width). */
function handheld(c: Cam, t: number, k = 1) {
  const d = c.pos.distanceTo(c.tgt);
  const a = 0.006 * k;
  const yaw = (noise1(t * 2.4, 21) + 0.6 * noise1(t * 5.5, 22)) * a;
  const pitch = (noise1(t * 2.2, 23) + 0.6 * noise1(t * 4.7, 24)) * a * 0.8;
  const fw = c.tgt.clone().sub(c.pos).normalize();
  const r = fw.clone().cross(V(0, 1, 0)).normalize();
  const u = r.clone().cross(fw).normalize();
  c.tgt = c.tgt.clone().addScaledVector(r, yaw * d).addScaledVector(u, pitch * d);
  c.roll = (c.roll ?? 0) + noise1(t * 1.2, 25) * 0.005 * k;
  return c;
}


function bez(t: number, a: number, b: number, p0: THREE.Vector3, c: THREE.Vector3, p1: THREE.Vector3, ease = easeFlight) {
  const f = ease(remap(t, a, b));
  return p0
    .clone()
    .multiplyScalar((1 - f) * (1 - f))
    .addScaledVector(c, 2 * f * (1 - f))
    .addScaledVector(p1, f * f);
}
function shake(c: Cam, t: number, t0: number, amp: number, decay = 5) {
  const a = t >= t0 ? amp * Math.exp(-(t - t0) * decay) : 0;
  c.pos.x += noise1(t * 26, 1) * a;
  c.pos.y += noise1(t * 26, 2) * a * 0.7;
  c.tgt.x += noise1(t * 22, 3) * a * 1.3;
  c.tgt.y += noise1(t * 22, 4) * a;
  return c;
}

// ---------------------------------------------------------------- the word times we cut on
const WORDS = words as Word[];
function at(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w === w)[n];
  if (!hit) throw new Error(`doubted: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const CUT = 0.06; // a cut lands a hair before its word
const W = {
  open: 0,
  laughed: at('laughed'), successful: at('successful'),
  but: at('But') - CUT, mistake: at('mistake'),
  when: at('When') - CUT, nobody: at('nobody'),
  ideas: at('His') - CUT, rejected: at('rejected'),
  plans: at('plans') - 0.24, failed: at('failed'),
  even: at('even') - 0.22, wasting: at('wasting'),
  everywhere: at('Everywhere') - CUT, notgood: at("You're"), give: at('Give') - CUT,
  instead: at('instead') - 0.24, kept: at('kept'),
  sleeping: at('While') - CUT, working: at('working') - 0.36,
  laughing: at('While', 1) - CUT, learning: at('learning') - 0.62,
  everyone: at('everyone') - 0.5, quietly: at('quietly'), change: at('change'),
  course: at('course') - 0.34, faced: at('faced') - 0.24, after: at('failure', 1) - 0.32,
  sometimes: at('Sometimes') - CUT, refusedB: at('But', 2) - CUT, refused: at('refused'),
  then: at('Then') - CUT, everything: at('everything'),
  opportunity: at('opportunity') - 0.24, finally: at('finally'), arrived: at('arrived'),
  hard: at('hard') - 0.24, paying: at('paying'), off: at('off'),
  same: at('same', 1) - 0.12, secret: at('secret'),
  biggest: at('biggest', 1) - 0.24, dream: at('dream'),
  it: at('It') - CUT, achieve: at('achieve'),
  end: WORDS[WORDS.length - 1].e + 0.5,
};
export const DURATION = W.end;

/** Lip sync for the lines he hears said out loud. */
function mouth(t: number) {
  for (const x of WORDS) {
    if (t < x.s - 0.03 || t >= x.e) continue;
    const k = Math.floor((t - x.s + 0.03) * 15);
    const h = Math.abs(Math.sin(k * 12.9898 + x.s * 78.233) * 43758.5453) % 1;
    return k === 0 ? 2 : h < 0.5 ? 4 : h < 0.85 ? 2 : 1; // no bared teeth: held, they read as a stitched mouth
  }
  return 1;
}
const S = (v: THREE.Vector3) => v.clone().add(STREET);
const B = (v: THREE.Vector3) => v.clone().add(BARN);
const Dk = (v: THREE.Vector3) => v.clone().add(DESK);
const P = (v: THREE.Vector3) => v.clone().add(PIER);
/** the ramp's deck height at z */
const rampY = (z: number) => lerp(0.14, 0.96, (6 - z) / 7.6);
const st = (t: number, a: number, d = 0.35) => smoothstep(a, a + d, t);

/** The crowd round the ramp on the cliff. k: 0 laughing, 1 staring up, 2 arms in the air */
type Mood = 'laugh' | 'stare' | 'cheer' | 'doubt';
const CROWD: [Who, number, number, number][] = [
  // who, x, z, phase
  ['mayor', -1.75, 3.1, 0.1], ['fisher', 1.7, 2.9, 0.5], ['lady', 2.5, 4.5, 0.3], ['baker', -2.75, 4.3, 0.8], ['kid', 1.45, 1.75, 0.2], ['dad', -1.55, 5.4, 0.6], ['mum', 1.5, 5.9, 0.9],
];
/** the same people up on the ramp itself, inside the narrow frame */
const ON_RAMP: typeof CROWD = [
  ['mayor', -0.66, 2.9, 0.1], ['fisher', 0.72, 2.6, 0.5], ['lady', 0.08, 4.0, 0.3], ['baker', -1.62, 3.9, 0.8], ['kid', 1.42, 1.9, 0.2], ['dad', 1.05, 4.9, 0.6], ['mum', -0.75, 5.2, 0.9],
];
function crowd(f: Film, t: number, mood: Mood, o: { dz?: number; t0?: number; ramp?: boolean } = {}) {
  for (const [who, x, z0, ph] of o.ramp ? ON_RAMP : CROWD) {
    const z = z0 + (o.dz ?? 0);
    const p = V(x, Math.abs(x) < 1.2 && z < 6 ? rampY(z) : 0, z);
    const late = (o.t0 ?? 0) + ph * 0.25;
    const j = Math.abs(Math.sin((t + ph) * 5.2));
    if (mood === 'laugh') f.put(who, p, { face: 'laugh', arms: who === 'fisher' || who === 'dad' ? 'point' : 'belly', bob: -9 * j, lean: 0.05 * Math.sin(t * 6 + ph * 9), turn: x > 0 ? -0.5 : 0.5 }, x > 0 && (who === 'fisher'));
    else if (mood === 'doubt') f.put(who, p, { face: ph > 0.4 ? 'smug' : 'smirk', arms: 'cross', turn: x > 0 ? -0.5 : 0.5 });
    else if (mood === 'stare') f.put(who, p, { face: t > late ? 'shock' : 'laugh', arms: t > late ? 'up' : 'belly', armsFrom: 'belly', armsK: st(t, late, 0.3), emanata: st(t, late, 0.2), bob: t > late ? 0 : -9 * j, tilt: t > late ? 0.05 : 0 });
    else f.put(who, p.clone().add(V(0, 0.22 * j, 0)), { face: 'laugh', arms: 'up', turn: x > 0 ? -0.3 : 0.3 });
  }
}

function shots(): Shot[] {
  const L: Shot[] = [
    // ---------------------------------------------------------------- the hook: strapped into home-made wings, and they laugh
    {
      id: 'hook: his face, then the whole laughing crowd', a: W.open, b: W.but, look: { ...DAY, shadow: [0, 2, 9] }, hand: 0.8, shutterMax: 0.3,
      cam: (t) => {
        const k = easeSnap(remap(t, W.laughed - 0.28, W.laughed + 0.42));
        const u = remap(t, W.laughed, W.but);
        const near = { pos: V(0.75 - 0.1 * t, 2.12, -1.55), tgt: V(0.04, 1.92, 0.5), fov: 40 };
        const far = { pos: V(lerp(1.5, -1.2, easeInOutSine(u)), lerp(3.9, 4.3, u), lerp(-5.0, -5.8, u)), tgt: V(0, 1.75, 1.7), fov: 37 };
        return { pos: near.pos.lerp(far.pos, k), tgt: near.tgt.lerp(far.tgt, k), fov: lerp(near.fov, far.fov, k) };
      },
      act: (t, f) => {
        const p = V(0, rampY(0.5), 0.5);
        const sad = st(t, W.successful - 0.5, 0.5);
        f.put('hero', p, { face: t < 1.5 ? 'determined' : t < W.successful - 0.4 ? 'neutral' : 'worried', arms: 'hips', armsFrom: 'up', armsK: st(t, 1.4, 0.5), turn: 0.25 - 0.4 * st(t, 2.6, 0.5), look: 0.3 });
        f.strap(p, 0.16 + 0.1 * Math.sin(t * 2.4) - 0.25 * sad, 0.55 * sad);
        crowd(f, t, 'laugh', { ramp: true });
      },
    },
    // ---------------------------------------------------------------- a glimpse of the end: a shadow over the crowd
    {
      id: 'tease: a shadow passes over them', a: W.but, b: W.when, look: { ...DAY, shadow: [0, 4, 11] }, hand: 1.1, shutterMax: 0.35,
      cam: (t) => {
        const k = easeInOutCubic(remap(t, W.mistake - 0.75, W.mistake + 0.35));
        return { pos: V(lerp(-0.35, 0.25, remap(t, W.but, W.when)), 1.3, -0.4), tgt: V(0, lerp(1.6, 3.5, k), 4.2), fov: lerp(48, 64, k) };
      },
      act: (t, f) => {
        const u = remap(t, W.mistake - 0.9, W.when + 0.1);
        crowd(f, t, t < W.mistake - 0.75 ? 'laugh' : 'stare', { t0: W.mistake - 0.7, dz: 0.5, ramp: true });
        f.fly(t, V(0.2 + 0.5 * Math.sin(u * 3), lerp(8.6, 4.6, u), lerp(26, 2.2, u)), { pitch: -0.05, roll: 0.16 * Math.sin(u * 5), flap: 0.12 * Math.sin(t * 9) });
      },
    },
    // ---------------------------------------------------------------- the workshop, and two who don't believe a word
    {
      id: 'workshop: he hammers, they smirk', a: W.when, b: W.ideas, dissolve: true, look: ROOM, hand: 0.8,
      cam: (t) => {
        const k = easeInOutCubic(remap(t, W.nobody - 0.45, W.nobody + 0.5));
        return { pos: B(V(1.0, 1.75, -0.7).lerp(V(1.0, 1.65, 1.3), k)), tgt: B(V(-0.35, 1.25, -3.5).lerp(V(0.3, 1.2, -2.8), k)), fov: lerp(48, 55, k) };
      },
      act: (t, f) => {
        f.world.toy.visible = true;
        f.put('hero', B(V(-0.62, 0, -3.1)), { face: 'determined', arms: 'hammer', phase: t * 2.1, turn: 0.55 });
        const come = easeOutCubic(remap(t, W.nobody - 0.65, W.nobody + 0.25)); // they stroll in from the right
        const wk = come > 0 && come < 0.97 ? t * 2 : undefined;
        f.put('fisher', B(V(lerp(2.6, 0.45, come), 0, -2.0)), { walk: wk, face: 'smug', arms: 'cross', turn: -0.6, tilt: 0.06 });
        f.put('lady', B(V(lerp(3.4, 1.2, come), 0, -2.5)), { walk: wk, face: 'smirk', arms: 'cross', turn: -0.6, bob: -4 * Math.abs(Math.sin(t * 7)) });
      },
    },
    // ---------------------------------------------------------------- the stamp
    {
      id: 'rejected: the stamp', a: W.ideas, b: W.plans, look: DESK_LOOK, hand: 0.6,
      cam: (t) => shake({ pos: Dk(V(0.12, 2.5, 0.95).lerp(V(0.06, 2.25, 0.82), remap(t, W.ideas, W.plans))), tgt: Dk(V(0, 0.02, 0.05)), fov: 46 }, t, W.rejected + 0.02, 0.05, 9),
      act: (t, f) => {
        const hit = W.rejected + 0.02;
        const y = t < hit ? lerp(1.0, 0, easeInCubic(remap(t, hit - 0.2, hit))) : 1.6 * easeInOutCubic(remap(t, hit + 0.1, hit + 0.42));
        f.world.stamp.position.set(1.7 * easeInOutCubic(remap(t, hit + 0.1, hit + 0.42)), y + 0.01, 0.05);
        f.world.stamp.rotation.x = -0.25 * remap(y, 0, 1.2);
        f.world.stampMark.visible = t >= hit;
      },
    },
    // ---------------------------------------------------------------- the plan fails: a wing drops off
    {
      id: 'plans failed: the wing falls off', a: W.plans, b: W.even, look: { ...DAY, shadow: [0, 1, 8] }, hand: 1.0,
      cam: (t) => ({ pos: V(0.9, 1.75, 4.6).lerp(V(0.6, 1.6, 3.9), remap(t, W.plans, W.even)), tgt: V(0, 1.55, 0.4), fov: 48 }),
      act: (t, f) => {
        const p = V(0, rampY(0.6), 0.6);
        const k = remap(t, W.failed - 0.05, W.failed + 0.45);
        f.put('hero', p, { face: k > 0 ? 'shock' : 'determined', arms: k > 0 ? 'shrug' : 'up', armsFrom: 'up', armsK: st(t, W.failed, 0.3), turn: -0.3, emanata: k });
        f.strap(p, 0.2, 1.9 * easeInCubic(k), -1.1 * easeInCubic(remap(k, 0.35, 1)));
      },
    },
    // ---------------------------------------------------------------- the people closest to him
    {
      id: 'even those closest to him', a: W.even, b: W.everywhere, dissolve: true, look: STREET_DUSK, hand: 0.6, aperture: 1.6,
      cam: (t) => ({ pos: S(move(t, W.even, W.everywhere, V(0.15, 1.72, 6.4), V(0.08, 1.6, 4.9), easeInOutSine)), tgt: S(V(0.05, 1.2, 0.6)), fov: 46 }),
      act: (t, f) => {
        const no = 0.75 * Math.sin((t - W.even) * 6.2);
        f.put('mum', S(V(-0.6, 0, 1.3)), { face: 'worried', arms: 'hips', turn: no, look: no });
        f.put('dad', S(V(0.68, 0, 1.2)), { face: 'sleepy', arms: 'cross', turn: -no * 0.9 });
        f.put('hero', S(V(0.04, 0, -1.2)), { face: 'worried', arms: 'down', turn: -0.2, tilt: 0.12 * st(t, W.wasting - 0.4, 0.6) });
        f.carry(S(V(0.04, 0, -1.2)), 0.5);
      },
    },
    // ---------------------------------------------------------------- the street: the same words everywhere
    {
      id: 'street: everywhere he went', a: W.everywhere, b: W.give, look: STREET_DAY, hand: 0.9, shutterMax: 0.3,
      cam: (t) => {
        const z = lerp(-5.0, -0.2, remap(t, W.everywhere, W.notgood));
        const k = easeSnap(remap(t, W.notgood - 0.32, W.notgood + 0.28));
        return { pos: S(V(lerp(0.5, 0.1, k), 1.62, z + 4.2).lerp(V(0.15, 1.5, 3.35), k)), tgt: S(V(0, 1.25, z).lerp(V(1.28, 1.42, 0.85), k)), fov: lerp(50, 34, k) };
      },
      act: (t, f) => {
        const z = lerp(-5.0, -0.2, remap(t, W.everywhere, W.notgood));
        const p = S(V(0, 0, z));
        f.put('hero', p, { face: 'worried', arms: 'down', walk: t < W.notgood ? t * 1.5 : undefined, turn: -0.2 });
        f.carry(p, 0.6);
        const said = t > W.notgood - 0.1;
        f.put('mayor', S(V(1.38, 0, 0.75)), { face: said ? 'angry' : 'smug', arms: said ? 'raise' : 'cross', armsFrom: 'cross', armsK: st(t, W.notgood - 0.1, 0.25), talk: said ? mouth(t) : undefined, turn: -0.45 });
        f.put('lady', S(V(-0.85, 0, -3.4)), { face: 'smirk', arms: 'point', turn: 0.5, talk: t < W.notgood ? 2 : undefined });
        f.put('baker', S(V(0.95, 0, -2.4)), { face: 'laugh', arms: 'belly', turn: -0.5, bob: -8 * Math.abs(Math.sin(t * 6)) });
        f.put('fisher', S(V(-0.98, 0, -1.0)), { face: 'smug', arms: 'cross', turn: 0.5 });
        f.put('kid', S(V(-0.72, 0, 0.75)), { face: 'laugh', arms: 'point', turn: 0.5 });
      },
    },
    {
      id: 'give up: they lean in over him', a: W.give, b: W.instead, look: STREET_DAY, hand: 1.5,
      cam: (t) => ({ pos: S(V(0, 0.7, 2.6)), tgt: S(V(0, 1.42 + 0.1 * remap(t, W.give, W.instead), 0.6)), fov: 68 - 9 * easeOutCubic(remap(t, W.give, W.give + 0.3)), roll: 0.05 }),
      act: (t, f) => {
        const k = easeOutBack(remap(t, W.give - 0.05, W.give + 0.3));
        const m = mouth(t);
        f.put('mayor', S(V(0, 0.02, 0.55 + 0.25 * k)), { face: 'angry', arms: 'point', talk: m, turn: -0.1, lean: 0.03 });
        f.put('fisher', S(V(-0.66, -0.05, 0.75 + 0.3 * k)), { face: 'angry', arms: 'hips', talk: m, turn: 0.5, lean: 0.12 * k });
        f.put('lady', S(V(0.68, -0.05, 0.7 + 0.3 * k)), { face: 'angry', arms: 'hips', talk: m, turn: -0.5, lean: -0.12 * k });
        f.put('baker', S(V(-0.62, 0.36, 0.0)), { face: 'angry', arms: 'down', talk: m, turn: 0.3 });
        f.put('dad', S(V(0.66, 0.34, 0.0)), { face: 'angry', arms: 'down', talk: m, turn: -0.3 });
      },
    },
    // ---------------------------------------------------------------- he keeps going
    {
      id: 'he kept going', a: W.instead, b: W.sleeping, look: STREET_DAY, hand: 0.9, aperture: 2.2,
      cam: (t) => {
        const z = lerp(0.4, 4.4, remap(t, W.instead, W.sleeping));
        return { pos: S(V(0.55 - 0.5 * remap(t, W.instead, W.sleeping), 1.25, z + 2.75)), tgt: S(V(0.02, 1.2, z)), fov: 47 };
      },
      act: (t, f) => {
        const z = lerp(0.4, 4.4, remap(t, W.instead, W.sleeping));
        const p = S(V(0, 0, z));
        f.put('hero', p, { face: 'determined', arms: 'down', walk: t * 1.7, turn: 0.15, lean: 0.03 });
        f.carry(p, 0.6);
        f.put('mayor', S(V(0.75, 0, -1.2)), { face: 'angry', arms: 'hips', turn: -0.3 });
        f.put('fisher', S(V(-0.8, 0, -1.2)), { face: 'smug', arms: 'shrug', turn: 0.3 });
        f.put('lady', S(V(0.2, 0, -2.2)), { face: 'smirk', arms: 'cross', turn: -0.3 });
      },
    },
    // ---------------------------------------------------------------- night: one lit window
    {
      id: 'night: the town asleep, one window lit', a: W.sleeping, b: W.working, look: NIGHT, dissolve: true, hand: 0.4,
      cam: (t) => {
        const f = easeInOutCubic(remap(t, W.sleeping - 0.6, W.working + 0.25));
        const win = BARN_OUT.clone().add(V(1.6, 2.25, -4));
        return { pos: bez(f, 0, 1, V(27, 5, -58), V(6, 6, -26), win.clone().add(V(0.05, 0.05, -2.3)), (x) => x), tgt: V(46, -9, -6).lerp(win, smoothstep(0.04, 0.62, f)), fov: 50 };
      },
    },
    {
      id: 'he was working', a: W.working, b: W.laughing, look: ROOM, dissolve: true, hand: 0.9,
      cam: (t) => ({ pos: B(V(0.55, 1.45, -0.55).lerp(V(0.4, 1.45, -0.95), remap(t, W.working, W.laughing))), tgt: B(V(-0.05, 1.3, -3.1)), fov: 44 }),
      act: (t, f) => {
        f.world.toy.visible = true;
        f.put('hero', B(V(-0.1, 0, -3.1)), { face: 'determined', arms: 'hammer', phase: t * 2.6, turn: 0.4 });
      },
    },
    {
      id: 'while others were laughing', a: W.laughing, b: W.learning, look: STREET_DAY, hand: 1.0,
      cam: (t) => ({ pos: S(move(t, W.laughing, W.learning, V(-0.7, 1.3, 4.6), V(0.5, 1.25, 3.7), easeInOutSine)), tgt: S(V(0.05, 1.18, 0.3)), fov: 48 }),
      act: (t, f) => {
        const j = (p: number) => -10 * Math.abs(Math.sin(t * 6 + p));
        f.put('mayor', S(V(0.05, 0, 0.25)), { face: 'laugh', arms: 'belly', bob: j(0), turn: 0.1 });
        f.put('baker', S(V(-0.8, 0, 0.0)), { face: 'laugh', arms: 'belly', bob: j(1), turn: 0.5, lean: 0.06 });
        f.put('fisher', S(V(0.86, 0, -0.1)), { face: 'laugh', arms: 'hips', bob: j(2), turn: -0.5, lean: -0.06 });
        f.put('lady', S(V(-0.45, 0, -1.4)), { face: 'laugh', arms: 'up', bob: j(3) });
        f.put('kid', S(V(0.55, 0, 0.8)), { face: 'laugh', arms: 'point', bob: j(4), turn: -0.4 });
      },
    },
    {
      id: 'he was learning: the gulls', a: W.learning, b: W.everyone, look: { ...SUNSET, shadow: [3, 3, 9] }, hand: 0.7,
      cam: (t) => ({ pos: move(t, W.learning, W.everyone + 0.2, V(1.1, 0.9, 6.2), V(1.6, 1.15, 5.2), easeOutCubic), tgt: move(t, W.learning, W.everyone + 0.2, V(2.6, 2.4, -2), V(2.7, 2.0, -2), easeOutCubic), fov: 52 }),
      act: (t, f) => {
        f.put('hero', V(2.45, 0, 1.5), { face: 'smirk', arms: 'raise', turn: -0.6, look: -0.8, tilt: -0.1 });
        f.gulls(V(0.6, 3.0, -7), t);
      },
    },
    // ---------------------------------------------------------------- something big under a sheet
    {
      id: 'building something: up and over the sheet', a: W.everyone, b: W.course, look: ROOM, dissolve: true, hand: 0.6,
      cam: (t) => {
        const k = easeInOutCubic(remap(t, W.quietly - 1.2, W.change + 0.2));
        const p0 = V(0.35, 1.5, -1.55 - 0.15 * remap(t, W.everyone, W.quietly));
        const q = p0.multiplyScalar((1 - k) * (1 - k)).addScaledVector(V(1.6, 5.0, 1.8), 2 * k * (1 - k)).addScaledVector(V(1.3, 4.95, 6.1), k * k);
        return { pos: B(q), tgt: B(V(-0.1, 1.4, -3.2).lerp(V(0.0, 1.35, 0.9), k)), fov: lerp(56, 60, k) };
      },
      act: (t, f) => {
        f.world.cover.visible = true;
        f.park(B(V(0.2, 0, 2.5)), Math.PI); // its tail stays behind the camera while we're on his face
        const w = t > W.quietly - 0.3;
        const side = easeInOutSine(remap(t, W.quietly, W.change - 0.2));
        f.put('hero', B(V(lerp(-0.15, 1.0, side), 0, -3.05)), { walk: side > 0 && side < 1 ? t * 1.6 : undefined, face: w ? 'smirk' : 'determined', arms: w ? 'hips' : 'hammer', phase: t * 2.4, turn: 0.35 });
      },
    },
    // ---------------------------------------------------------------- failure after failure
    {
      id: 'not easy: off the edge', a: W.course, b: W.faced, look: { ...DAY, shadow: [0, 0, 9] }, hand: 1.3, shutterMax: 0.35,
      cam: (t) => {
        const u = remap(t, W.course, W.faced);
        return { pos: V(4.6, lerp(1.9, 0.7, u), -5.4), tgt: V(0, lerp(1.7, -0.6, easeInCubic(remap(t, W.course + 0.9, W.faced))), lerp(1.8, -2.4, easeInOutSine(u))), fov: 48 };
      },
      act: (t, f) => {
        const j = W.course + 0.95;
        const z = lerp(4.2, -1.2, remap(t, W.course - 0.1, j));
        const a = Math.max(0, t - j);
        const p = a > 0 ? V(0, 0.98 + 1.5 * a - 6.2 * a * a, -1.2 - 2.4 * a) : V(0, rampY(z), z);
        f.put('hero', p, { face: a > 0.3 ? 'shock' : 'determined', arms: a > 0 ? 'flail' : 'up', phase: t * 1.2, walk: a > 0 ? t * 4 : t * 3, turn: 0.4, emanata: st(t, j + 0.3, 0.2) });
        f.strap(p, a > 0 ? 0.55 * Math.sin(t * 24) : 0.25, 0);
      },
    },
    {
      id: 'failure: the sea', a: W.faced, b: W.after, look: { ...DAY, shadow: [0, -8, 9] }, hand: 1.3,
      cam: (t) => shake({ pos: V(1.4, -11.5, -13.6), tgt: V(0, lerp(-10.9, -12.0, st(t, SPLASH, 0.4)), -8), fov: 50 }, t, SPLASH, 0.12, 5),
      act: (t, f) => {
        const a = t - SPLASH;
        if (a < 0) {
          const p = V(0, SEA_CLIFF - 0.4 - 11 * a, -8);
          f.put('hero', p, { face: 'shock', arms: 'flail', phase: t * 1.4, walk: t * 5 });
          f.strap(p, 0.5, 0.3);
        } else if (a > 0.2) {
          const y = SEA_CLIFF - 1.02 + 0.28 * easeOutBack(remap(a, 0.2, 0.45)) + 0.04 * Math.sin(t * 5);
          f.put('hero', V(0, y, -8), { face: 'sleepy', arms: 'down', tilt: 0.08, turn: 0.2 });
        }
      },
    },
    {
      id: 'after failure: the haystack', a: W.after, b: W.sometimes, look: { ...DAY, shadow: [8, 9, 7] }, hand: 1.3,
      cam: (t) => shake({ pos: V(6.6, 1.5, 15.2).lerp(V(6.9, 1.55, 14.4), remap(t, W.after, W.sometimes)), tgt: V(HAY.x - 0.1, 1.45, HAY.z), fov: 50 }, t, HAYHIT, 0.1, 6),
      act: (t, f) => {
        const a = t - HAYHIT;
        if (a < 0) {
          const p = V(HAY.x + a * 7, 2.3 - a * 8, HAY.z + 0.2);
          f.put('hero', p, { face: 'shock', arms: 'flail', phase: t * 1.4 });
          f.spin('hero', -1.9 - a * 3);
          f.strap(p.clone().add(V(0.7, -1.2, 0)), 0.5, 0.4);
        } else {
          // head first in the hay, boots in the air
          f.put('hero', V(HAY.x + 0.1, 3.1, HAY.z + 0.35), { face: 'shock', arms: 'down', walk: t * 2.2 });
          f.spin('hero', Math.PI + 0.12 * Math.sin(t * 9), 1.35);
        }
      },
    },
    // ---------------------------------------------------------------- the pier, alone in the rain
    {
      id: 'pier: should he go on', a: W.sometimes, b: W.refusedB, look: RAIN, dissolve: true, hand: 0.5,
      cam: (t) => ({ pos: P(move(t, W.sometimes, W.refusedB, V(1.0, 1.95, 1.9), V(0.65, 1.6, -0.6), easeInOutSine)), tgt: P(V(0.05, 1.25, -4.0)), fov: 46 }),
      act: (t, f) => {
        f.put('hero', P(V(0.12, 0.05, -4.0)), { face: 'worried', arms: 'down', turn: -0.25, look: -0.5, tilt: 0.12, lean: 0.02 });
        f.dropWing(P(V(0.85, 0.12, -3.0)));
        f.rain(t, P(V(0, 1.5, -2)));
      },
    },
    {
      id: 'he refused to quit', a: W.refusedB, b: W.then, look: RAIN, hand: 0.5, shutterMax: 0.3,
      cam: (t) => {
        const k = easeSnap(remap(t, W.refused - 0.12, W.refused + 0.42));
        return { pos: P(V(0.65, 1.6, -0.6).lerp(V(0.45, 1.45, -1.35), k)), tgt: P(V(0.05, 1.25, -4.0).lerp(V(0.1, 1.36, -4.0), k)), fov: lerp(46, 33, k) };
      },
      act: (t, f) => {
        const k = st(t, W.refused - 0.1, 0.3);
        f.put('hero', P(V(0.12, 0.05, -4.0)), { face: k > 0.4 ? 'determined' : 'worried', arms: 'hips', armsFrom: 'down', armsK: k, turn: lerp(-0.25, 0.1, k), tilt: 0.12 * (1 - k) });
        f.dropWing(P(V(0.85, 0.12, -3.0)));
        f.rain(t, P(V(0, 1.5, -2)));
      },
    },
    // ---------------------------------------------------------------- the poster
    {
      id: 'then one day: the poster', a: W.then, b: W.opportunity, look: { ...STREET_DUSK, tint: [1.0, 0.95, 0.91] }, dissolve: true, hand: 0.6, shutterMax: 0.3,
      cam: (t) => {
        const k = easeInOutCubic(remap(t, W.then - 0.1, W.everything - 0.2));
        const m = easeInOutCubic(remap(t, W.everything + 0.1, W.everything + 0.9));
        const p = V(0.7, 2.4, 4.6).lerp(V(-0.86, 1.5, -0.3), k).lerp(V(-0.2, 1.6, 1.5), m);
        return { pos: S(p), tgt: S(V(-0.7, 1.7, -4.0).lerp(V(-1.9, 1.19, -3.2), k) /* the poster sits above the captions */.lerp(V(-1.2, 1.4, -3.0), m)), fov: 46 };
      },
      act: (t, f) => {
        const k = st(t, W.everything + 0.25, 0.3);
        f.world.poster.visible = true;
        f.put('hero', S(V(-0.68, 0, -2.5)), { face: k > 0.5 ? 'laugh' : 'shock', arms: 'up', armsFrom: 'down', armsK: k, turn: -0.4, bob: -14 * k * Math.abs(Math.sin(t * 7)) });
      },
    },
    // ---------------------------------------------------------------- the machine
    {
      id: 'the machine on the ramp', a: W.opportunity, b: W.hard, look: { ...SUNSET, shadow: [0, 2, 9] }, dissolve: true, hand: 0.5,
      cam: (t) => {
        const k = easeInOutSine(remap(t, W.opportunity, W.hard));
        const a = lerp(0.95, 0.22, k);
        const r = lerp(6.6, 8.6, k);
        return { pos: V(Math.sin(a) * r, lerp(1.2, 1.9, k), 2.6 - Math.cos(a) * r), tgt: V(0, 1.9, 2.4), fov: 50 };
      },
      act: (t, f) => {
        const go = st(t, W.finally, 0.4);
        f.fly(t, V(0, rampY(2.9), 2.9), { pitch: 0.1, flap: 0.05 * Math.sin(t * 3), spin: 4 + 26 * go, pose: { face: 'determined', arms: 'down', armsFrom: 'up', armsK: go, turn: 0.2 } });
        crowd(f, t, 'doubt', { dz: 1.6 });
      },
    },
    {
      id: 'it flies', a: W.hard, b: W.same, look: { ...SUNSET, shadow: [0, -4, 13] }, hand: 0.8, shutterMax: 0.35,
      cam: (t) => {
        const p = launch(t).p;
        const k = easeInOutSine(remap(t, W.hard, W.same));
        return { pos: V(lerp(3.6, 8.2, k), lerp(1.9, 0.4, k), lerp(-6.6, -11.5, k)), tgt: p.clone().add(V(0, 1.4, 0)), fov: 52 };
      },
      act: (t, f) => {
        const l = launch(t);
        const up = t > W.off - 0.1;
        f.fly(t, l.p, { pitch: l.pitch, roll: l.roll, flap: 0.16 * Math.sin(t * 8), spin: 32, pose: { face: up ? 'laugh' : 'determined', arms: up ? 'up' : 'down', armsFrom: 'down', armsK: st(t, W.off - 0.1, 0.3), turn: 0.2 } });
        crowd(f, t, 'stare', { dz: 1.6, t0: W.paying - 0.4 });
      },
    },
    // ---------------------------------------------------------------- now they all want to know
    {
      id: 'they want his secret', a: W.same, b: W.biggest, look: { ...SUNSET, shadow: [0, 2, 9] }, hand: 1.1, shutterMax: 0.3,
      cam: (t) => {
        const k = easeSnap(remap(t, W.secret - 0.75, W.secret - 0.1));
        const u = remap(t, W.same, W.biggest);
        return { pos: V(lerp(1.2, 0.3, u), 2.9, -5.0).lerp(V(-0.35, 2.15, -2.3), k), tgt: V(0, 1.75, 1.5).lerp(V(-0.5, 1.98, 1.0), k), fov: lerp(48, 40, k) };
      },
      act: (t, f) => {
        const run = easeOutCubic(remap(t, W.same - 0.3, W.same + 1.0));
        crowd(f, t, 'cheer', { dz: lerp(1.4, -1.3, run), ramp: true });
        const ask = t > W.secret - 1.0;
        f.put('mayor', V(-0.66, rampY(lerp(4.2, 0.9, run)), lerp(4.2, 0.9, run)), { face: ask ? 'worried' : 'shock', arms: ask ? 'shrug' : 'up', armsFrom: 'up', armsK: st(t, W.secret - 1.0, 0.3), talk: ask ? mouth(t) : undefined, turn: 0.2 });
      },
    },
    // ---------------------------------------------------------------- over the town
    {
      id: 'over the town', a: W.biggest, b: W.it, look: { ...SUNSET, shadow: [52, -14, 34] }, dissolve: true, hand: 0.5,
      cam: (t) => {
        const c = cruise(t);
        const k = easeInOutSine(remap(t, W.biggest, W.it));
        return { pos: c.clone().add(V(lerp(2.6, -2.0, k), lerp(2.5, 1.0, k), -5.6)), tgt: c.clone().add(V(0, lerp(0.7, 1.5, k), 0)), fov: 52 };
      },
      act: (t, f) => {
        f.fly(t, cruise(t), { pitch: 0.04, roll: 0.1 * Math.sin(t * 1.7), flap: 0.14 * Math.sin(t * 6), spin: 32, pose: { face: t > W.dream - 0.3 ? 'laugh' : 'smirk', arms: 'down', turn: 0.3 * Math.sin(t * 1.2) } });
        f.gulls(cruise(t).add(V(0, -1, 6)), t);
      },
    },
    {
      id: 'end: into the sun', a: W.it, b: W.end, look: { ...SUNSET, shadow: [0, 0, 10] }, hand: 0.4,
      cam: (t) => {
        const k = easeInOutSine(remap(t, W.it - 0.3, W.end + 0.3));
        return { pos: V(lerp(1.6, 0.4, k), lerp(5.4, 6.6, k), lerp(-16, -14, k)), tgt: V(-3.5, 6.4, -30), fov: lerp(50, 46, k) };
      },
      act: (t, f) => {
        const u = remap(t, W.it - 0.3, W.end + 0.3);
        const p = V(lerp(0.3, -9.5, u), lerp(4.6, 10.5, u), lerp(-22, -58, u));
        f.fly(t, p, { yaw: 0.27, pitch: 0.12, roll: 0.16 * Math.sin(t * 1.5), flap: 0.2 * Math.sin(t * 6), spin: 32, pose: { face: 'laugh', arms: 'up', turn: 0.1 } });
        f.gulls(V(-4, 6.5, -32), t);
      },
    },
  ];
  // places that flow into each other instead of cutting
  joinAt(L, 'pier', W.refusedB, 0.8);
  joinAt(L, 'the machine', W.hard, 1.0);
  return L;
}
const SPLASH = W.faced + 0.3;
const HAYHIT = W.after + 0.32;
/** The take-off: down the ramp, a dip below the edge, then up. */
function launch(t: number) {
  const t0 = W.hard - 0.25;
  const edge = W.paying - 0.12;
  const k = remap(t, t0, edge);
  const z = lerp(2.9, -1.7, k * k);
  if (t < edge) return { p: V(0, rampY(z), z), pitch: 0.1, roll: 0 };
  const a = t - edge;
  const y = keyed(a, [[0, rampY(-1.7)], [0.42, -1.5], [1.0, 1.2], [2.3, 6.5]], easeInOutSine);
  return { p: V(-0.2 * a * a, y, -1.7 - 4.6 * a - 0.4 * a * a), pitch: keyed(a, [[0, 0.1], [0.25, -0.4], [0.75, 0.42], [1.8, 0.2]], easeInOutSine), roll: -0.22 * smoothstep(0.7, 1.5, a) };
}
/** Over the rooftops, from the lighthouse towards the cliff. */
function cruise(t: number) {
  const a = t - W.biggest;
  return V(56 - 2.4 * a, 0.5 + 0.3 * Math.sin(t * 1.6), 2 - 5.5 * a);
}

/** Blend two looks (or grades) k of the way from a to b: numbers, number arrays, '#rrggbb' colours and Vector3s blend,
 *  plain objects (the sky) blend field by field, everything else (envKind, the shadow box) switches at halfway. */
function blendObj(a: object, b: object, k: number): object {
  const A = a as Record<string, unknown>;
  const B = b as Record<string, unknown>;
  const o: Record<string, unknown> = { ...(k < 0.5 ? A : B) };
  for (const key of Object.keys(B)) {
    if (key === 'sets') {
      o.sets = [...new Set([...(A.sets as string[]), ...(B.sets as string[])])]; // inside a move both places are up
      continue;
    }
    const x = A[key];
    const y = B[key];
    if (typeof x === 'number' && typeof y === 'number') o[key] = lerp(x, y, k);
    else if (Array.isArray(x) && Array.isArray(y) && key !== 'shadow') o[key] = y.map((v: number, i: number) => lerp(x[i] as number, v, k));
    else if (typeof x === 'string' && typeof y === 'string' && /^#[0-9a-f]{6}$/i.test(x) && /^#[0-9a-f]{6}$/i.test(y)) o[key] = '#' + new THREE.Color(x).lerp(new THREE.Color(y), k).getHexString();
    else if (x instanceof THREE.Vector3 && y instanceof THREE.Vector3) o[key] = x.clone().lerp(y, k).normalize();
    else if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !(x instanceof THREE.Vector3)) o[key] = blendObj(x, y, k);
  }
  return o;
}

// ---------------------------------------------------------------- the film
type Who = 'hero' | 'mayor' | 'fisher' | 'lady' | 'baker' | 'kid' | 'mum' | 'dad';

export class Film {
  core: Core;
  scene = new THREE.Scene();
  world: World;
  sky = new Sky();
  cast: Record<Who, Actor>;
  hemi = new THREE.HemisphereLight();
  key = new THREE.DirectionalLight('#ffffff', 1);
  fog = new THREE.FogExp2('#000000', 0.01);
  env: Record<EnvKind, THREE.Texture>;
  readonly shots: Shot[];
  private trim: Partial<Grade>;
  private puffs: PuffSystem[];
  private bits: Bits[];
  private placed = new Set<Who>();
  private redraw = true;
  private curT = 0;
  private probeCams = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];

  static create(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    return new Film(canvas, o);
  }

  private constructor(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    this.core = new Core(canvas, o);
    this.shots = shots();
    this.trim = TRIM;
    this.env = skyLight(this.core.renderer);
    const s = this.scene;
    s.fog = this.fog;
    s.add(this.hemi, this.key, this.key.target, this.sky.mesh);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0003;
    this.key.shadow.normalBias = 0.025;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 140;
    this.sky.mat.uniforms.uMoonDir.value.copy(MOON_DIR);
    this.world = buildWorld(s);
    this.cast = {
      hero: new Actor({ body: '#f0ae34', shirt: '#fbf6ea', hat: 'aviator', hatColor: '#8a5230', hair: '#7a4426', scarf: '#d8402f', scarfDots: '#fff2dc', blush: true, height: 1.5, seed: 31 }),
      mayor: new Actor({ body: '#6a4a9c', shirt: '#fbf6ea', hat: 'tophat', hatColor: '#33284e', hair: '#8f8a94', mustache: true, waistcoat: true, belly: 0.9, height: 1.62, seed: 32 }),
      fisher: new Actor({ body: '#2c5f86', shirt: '#f3efe6', hat: 'beanie', hatColor: '#d8573a', hair: '#c9844a', height: 1.58, seed: 33 }),
      lady: new Actor({ body: '#d86a8c', shirt: '#fbf6ea', hat: 'bun', hatColor: '#000000', hair: '#b5502c', blush: true, height: 1.5, seed: 34 }),
      baker: new Actor({ body: '#5b9a86', shirt: '#fbf6ea', hat: 'boater', hatColor: '#f2d48a', hatStripes: '#2c5f86', hair: '#4a3026', apron: '#f6eede', belly: 0.7, height: 1.52, seed: 35 }),
      kid: new Actor({ body: '#48a0b4', shirt: '#fbf6ea', hat: 'cap', hatColor: '#e2543a', hatStripes: '#fbf1dc', hair: '#e0a040', blush: true, height: 1.08, seed: 36 }),
      mum: new Actor({ body: '#4f8a5c', shirt: '#fbf6ea', hat: 'bun', hatColor: '#000000', hair: '#a39ca8', blush: true, scarf: '#f3e3b8', height: 1.42, seed: 37 }),
      dad: new Actor({ body: '#a8583a', shirt: '#fbf6ea', hat: 'flatcap', hatColor: '#5c6a50', hair: '#a39ca8', mustache: true, belly: 0.4, height: 1.55, seed: 38 }),
    };
    for (const a of Object.values(this.cast)) {
      s.add(a.mesh, a.blob);
      a.hide();
    }
    // one-off effects, timed from the words: the splash, the straw, the stamp's thump
    this.puffs = [
      puffBurst(SPLASH, V(0, SEA_CLIFF, -8), 46, '#e4fbfb', { size: 0.17, dist: 1.5, up: 2.2, life: 0.45, fall: 7, seed: 3 }),
      puffBurst(HAYHIT, HAY.clone().add(V(0, 1.5, 0.6)), 26, '#f0cf78', { size: 0.13, dist: 1.5, up: 1.2, life: 0.6, seed: 4 }),
    ];
    this.bits = [
      new Bits(SPLASH, V(0, SEA_CLIFF, -8), 60, '#dff8fa', [0.05, 0.05, 0.05], 6.2, SEA_CLIFF - 0.3, 5),
      new Bits(HAYHIT, HAY.clone().add(V(0, 1.6, 0.4)), 90, '#f2cf62', [0.03, 0.03, 0.4], 4.6, 0.03, 6),
      new Bits(W.failed, V(-0.6, 1.5, 0.5), 9, '#8a5a30', [0.03, 0.03, 0.16], 2.4, 0.9, 7),
    ];
    for (const p of this.puffs) s.add(p.mesh);
    for (const b of this.bits) s.add(b.mesh);
    this.core.collect(s); // last: every mesh built so far gets its normal material for the ink pass
  }

  /** Place a character with its feet at p, facing the camera, in a Pose (engine/cast.ts: face, arms, turn, walk, talk). */
  put(who: Who, p: THREE.Vector3, pose: Pose, flip = false) {
    const a = this.cast[who];
    a.mesh.scale.set(1, 1, 1); // spin() may have grown it in an earlier shot
    a.place(p.x, p.y, p.z, this.core.camera, flip);
    if (this.redraw) a.draw(this.alive(who, pose)); // drawn once a frame, not per motion-blur subframe
    this.placed.add(who);
  }

  /** Turn a placed character about its feet (upside down in the hay); `turn` tips it out of the facing plane. */
  spin(who: Who, a: number, size = 1) {
    const m = this.cast[who].mesh;
    m.rotation.order = 'YXZ';
    m.rotation.z = a;
    m.scale.multiplyScalar(size);
    this.cast[who].blob.visible = false;
  }
  /** The first wings, worn like a rucksack: behind him, facing the camera. droop lowers the left one. */
  strap(p: THREE.Vector3, flap: number, droop = 0, fall = 0) {
    const g = this.world.wings1;
    const c = this.core.camera.position;
    const away = V(p.x - c.x, 0, p.z - c.z).normalize();
    g.root.visible = true;
    g.root.position.copy(p).addScaledVector(away, 0.16).add(V(0, 0.92, 0));
    // the cloth hangs down his back: the wing's trailing edge points at the ground
    g.root.rotation.set(1.95, Math.atan2(-away.x, -away.z), 0, 'YXZ');
    g.Rt.rotation.set(0, flap, 0);
    g.L.rotation.set(0, -flap + droop, 0);
    g.L.position.set(0, 0, -fall);
  }
  /** The broken wing under his arm. */
  carry(p: THREE.Vector3, tilt: number) {
    const g = this.world.carried;
    const c = this.core.camera.position;
    const away = V(p.x - c.x, 0, p.z - c.z).normalize();
    g.visible = true;
    g.position.copy(p).addScaledVector(away, 0.12).add(V(0.1, 0.72, 0));
    g.rotation.set(1.95, Math.atan2(-away.x, -away.z), 0, 'YXZ');
    g.rotateY(-0.2 - tilt * 0.4);
  }
  dropWing(p: THREE.Vector3) {
    const g = this.world.carried;
    g.visible = true;
    g.position.copy(p);
    g.rotation.set(0.12, 2.3, 0.05, 'YXZ');
  }
  /** The finished machine at p (nose to -z, turned by yaw), its pilot in the seat. */
  fly(t: number, p: THREE.Vector3, o: { yaw?: number; pitch?: number; roll?: number; flap?: number; spin?: number; pose?: Pose } = {}) {
    const m = this.world.flyer;
    m.root.visible = true;
    m.wings.root.visible = true;
    m.root.position.copy(p);
    m.root.rotation.set(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ');
    m.update(t, o.spin ?? 30, -p.z / 0.32, o.flap ?? 0);
    const seat = m.root.localToWorld(m.seat.clone());
    this.put('hero', seat, o.pose ?? { face: 'laugh', arms: 'down' });
    this.cast.hero.blob.visible = false;
  }
  /** The machine standing still, nobody in it. */
  park(p: THREE.Vector3, yaw: number) {
    const m = this.world.flyer;
    m.root.visible = true;
    m.root.position.copy(p);
    m.root.rotation.set(0, yaw, 0, 'YXZ');
    m.update(0.4, 1, 0, -0.03);
    m.wings.root.visible = false; // under the sheet: they would poke through it
  }
  gulls(p: THREE.Vector3, t: number) {
    this.world.gulls.root.visible = true;
    this.world.gulls.root.position.copy(p);
    this.world.gulls.update(t);
  }
  rain(t: number, c: THREE.Vector3) {
    const r = this.world.rain;
    r.mesh.visible = true;
    r.mat.uniforms.uTime.value = t;
    r.mat.uniforms.uCenter.value.copy(c);
    r.mat.uniforms.uAmount.value = 0.4;
  }
  /** Everything a shot may bring in starts each frame put away. */
  private reset(sets: SetName[]) {
    const w = this.world;
    for (const k of Object.keys(w.sets) as SetName[]) w.sets[k].visible = sets.includes(k);
    for (const o of [w.flyer.root, w.wings1.root, w.carried, w.gulls.root, w.rain.mesh, w.cover, w.toy, w.stampMark, w.poster]) o.visible = false;
  }

  /** Nobody is ever still: a slow sway, breathing and a blink every 3.2 s, each actor on his own phase. */
  private alive(who: Who, pose: Pose): Pose {
    const T = this.curT;
    const ph = 1.7 * (Object.keys(this.cast).indexOf(who) + 1);
    const closed = pose.face === 'laugh' || pose.face === 'sleepy' || pose.face === 'blow';
    return {
      ...pose,
      tilt: (pose.tilt ?? 0) + 0.05 * Math.sin(T * 1.6 + ph) + 0.02 * Math.sin(T * 3.3 + 2 * ph),
      lean: (pose.lean ?? 0) + 0.02 * Math.sin(T * 1.05 + 3 * ph),
      bob: (pose.bob ?? 0) + 2.5 * Math.sin(T * 2.3 + ph),
      blink: pose.blink || (!closed && (T + ph * 0.61) % 3.2 < 0.09),
    };
  }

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

  private setLook(look: Look, cam: Cam) {
    const s = this.scene;
    this.hemi.color.set(look.hemiSky);
    this.hemi.groundColor.set(look.hemiGround);
    this.hemi.intensity = look.hemi;
    s.environment = this.env[look.envKind];
    s.environmentIntensity = look.env;
    this.key.color.set(look.keyColor);
    this.key.intensity = look.key;
    const [cx, cz, half] = look.shadow;
    this.key.target.position.set(cx, 0, cz);
    this.key.position.set(cx, 0, cz).addScaledVector(look.keyDir, 60);
    const sc = this.key.shadow.camera;
    if (sc.right !== half) {
      sc.left = sc.bottom = -half;
      sc.right = sc.top = half;
      sc.updateProjectionMatrix();
    }
    this.fog.color.set(look.fog);
    this.fog.density = look.fogDensity;
    const u = this.sky.mat.uniforms;
    const k = look.sky;
    u.uTop.value.set(k.top);
    u.uHorizon.value.set(k.horizon);
    u.uBottom.value.set(k.bottom);
    u.uCloudCol.value.set(k.cloudCol);
    [u.uClouds.value, u.uStars.value, u.uMoon.value, u.uBands.value, u.uRanges.value] = [k.clouds, k.stars, k.moon, k.bands, 0];
    this.sky.mesh.position.copy(cam.pos); // the dome follows the camera: it's at infinity
    const w = this.world;
    w.barnWindow.emissiveIntensity = 1.9 * look.lamp;
    w.townWindows.emissiveIntensity = 0;
    w.streetGlass.emissiveIntensity = 0.9 * look.lamp;
    const sea = look.sea;
    w.sea.mesh.visible = !!sea;
    if (sea) {
      const q = w.sea.mat.uniforms;
      w.sea.mesh.position.set(cam.pos.x, sea.y, cam.pos.z);
      q.uT.value = this.curT;
      q.uDeep.value.set(sea.deep);
      q.uShallow.value.set(sea.shallow);
      q.uFoam.value.set(sea.foam);
      q.uFog.value.set(look.fog);
      q.uFogD.value = look.fogDensity;
      q.uSun.value.copy(look.sun ?? look.keyDir);
      q.uGlow.value.set(sea.glow);
      q.uGlowK.value = sea.glowK;
    }
    w.sun.visible = !!look.sun;
    if (look.sun) {
      w.sun.position.copy(cam.pos).addScaledVector(look.sun, 420);
      w.sun.lookAt(cam.pos);
    }
    for (const a of Object.values(this.cast)) {
      (a.colorMat.uniforms.uTint.value as THREE.Color).setRGB(...look.tint);
      (a.colorMat.uniforms.uRim.value as THREE.Color).setRGB(0, 0, 0); // a warm rim from a fire (mill's blast): off
    }
  }

  /** Point a camera along a Cam (the film's camera, or a probe for the shutter). */
  private aim(q: THREE.PerspectiveCamera, c: Cam) {
    q.fov = c.fov ?? 50;
    q.updateProjectionMatrix();
    q.position.copy(c.pos);
    q.up.set(0, 1, 0);
    q.lookAt(c.tgt);
    if (c.roll) q.rotateZ(c.roll);
    q.updateMatrixWorld();
  }

  /** How far the picture moves over the shutter, in output pixels: the most-moving of 27 probe points 2.5, 5 and 15 m
   *  out along the frame's rays (mill round 64). Drives the adaptive shutter and the number of subframes. */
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
        for (const d of [2.5, 5, 15]) {
          const v = V(nx, ny, 0.5).unproject(a).sub(a.position).normalize().multiplyScalar(d).add(a.position);
          const p0 = v.clone().project(a);
          const p1 = v.clone().project(b);
          if (Math.abs(p1.z) <= 1) px = Math.max(px, Math.hypot(((p1.x - p0.x) * w) / 2, ((p1.y - p0.y) * H) / 2));
        }
    return px;
  }

  private renderShot(shot: Shot, t: number, weight: number) {
    // a thumbnail can set its own fixed camera (Film.tsx's `thumbCam` prop); unset for the film
    const tc = (globalThis as { __thumbCam?: { pos: number[]; tgt: number[]; fov: number } | null }).__thumbCam;
    // a joined shot: the part on screen for the action, lens and handheld; inside the move, the two looks blended
    const bl = this.blendAt(shot, t);
    const p: Shot = { ...(shot.part ? shot.part(t) : shot), look: bl.look, aperture: bl.aperture };
    const cam = tc ? { pos: V(tc.pos[0], tc.pos[1], tc.pos[2]), tgt: V(tc.tgt[0], tc.tgt[1], tc.tgt[2]), fov: tc.fov } : handheld(shot.cam(t), t, p.hand ?? 1);
    this.aim(this.core.camera, cam); // before act: put() turns the cast to face this camera
    this.placed.clear();
    this.curT = t;
    this.reset(p.look.sets);
    for (const x of this.puffs) x.update(t);
    for (const x of this.bits) x.update(t);
    p.act?.(t, this);
    for (const k of Object.keys(this.cast) as Who[]) if (!this.placed.has(k)) this.cast[k].hide();
    this.sky.mat.uniforms.uTime.value = t; // the clouds drift
    this.setLook(p.look, cam);
    this.scene.updateMatrixWorld();
    this.core.view(this.scene, weight, {
      clear: new THREE.Color(p.look.clear),
      ink: p.look.ink,
      inkFar: 90,
      bloom: p.look.bloom,
      bloomThreshold: p.look.bloomThreshold,
      focus: p.focus ? p.focus(t) : cam.pos.distanceTo(cam.tgt),
      aperture: p.aperture ?? 0,
    });
  }

  /** The look at t: a plain shot's own; inside a join's move, the two parts' looks blended (numbers, colours,
   *  directions and the sky), so the light never switches in one frame (the detector counts that as a cut). */
  private blendAt(s0: Shot, t: number): { look: Look; aperture: number } {
    const m = s0.mix ? s0.mix(t) : null;
    if (!m) {
      const x = s0.part ? s0.part(t) : s0;
      return { look: x.look, aperture: x.aperture ?? 0 };
    }
    const a = this.blendAt(m.A, t);
    const b = this.blendAt(m.B, t);
    return { look: blendObj(a.look, b.look, m.k) as Look, aperture: lerp(a.aperture, b.aperture, m.k) };
  }

  /** Draw the frame at t seconds. quality 0: one subframe (stills, previews); 1: each shot's motion blur. */
  frame(t: number, fps: number, quality: number) {
    const shots = this.shotsAt(t);
    // a dissolve's two shots go into two accumulators, are graded on their own and mixed on screen (mill round 79)
    const two = shots.length === 2;
    this.core.begin();
    shots.forEach(([shot, w], li) => {
      this.core.setLayer(two ? li : 0);
      let n = quality > 0 ? shot.blur ?? 2 : 1;
      // the adaptive shutter (mill rounds 91 and 109): 0.15 of a frame on slow moves rising to 0.3 on fast ones (25 to
      // 70 px a frame), so drifts stay crisp and whips streak; enough subframes to sit at most 5 px apart (up to 24)
      const fast = shot.shutter === undefined && quality > 0 ? smoothstep(25, 70, this.shutterPx(shot, t - 0.5 / fps, t + 0.5 / fps)) : 0;
      const shutter = Math.min(shot.shutterMax ?? 1, shot.shutter ?? lerp(0.15, 0.3, fast)) / fps;
      if (n > 1) n = Math.max(n, Math.min(24, Math.ceil(this.shutterPx(shot, t - shutter / 2, t + shutter / 2) / 5)));
      for (let s = 0; s < n; s++) {
        this.redraw = s === 0;
        this.renderShot(shot, n > 1 ? t + ((s + 0.5) / n - 0.5) * shutter : t, (two ? 1 : w) / n);
      }
    });
    this.core.setLayer(0);
    const gradeOf = (s0: Shot): Grade => {
      const m = s0.mix ? s0.mix(t) : null;
      if (m) return blendObj(gradeOf(m.A), gradeOf(m.B), m.k) as Grade; // inside a join's move the grade travels too
      const s = s0.part ? s0.part(t) : s0;
      const g: Grade = { ...DEFAULT_GRADE, ...s.look.grade, ...(s.grade ? s.grade(t) : {}) };
      for (const k of ['exposure', 'gamma', 'lift', 'contrast', 'sat'] as const) g[k] = (g[k] ?? 1) * (this.trim[k] ?? 1);
      return g;
    };
    if (two) {
      const [[s0, w0], [s1, w1]] = shots;
      this.core.finish(gradeOf(s0), gradeOf(s1), w1 / Math.max(1e-6, w0 + w1));
    } else this.core.finish(gradeOf(shots[0][0]));
  }

  dispose() {
    this.core.dispose();
  }
}

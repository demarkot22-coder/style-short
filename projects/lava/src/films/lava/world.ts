// The island, in metres. The camera mostly looks to -z.
//   the volcano        at (16, 0, -132), its rim 76 m up, a notch in front where the lava leaves it
//   the lava           a river to a field to one broad front whose nose is at z -9, x -13 to 13
//   the harbour        water left of x -12; the way out runs back between the lava's left edge and a green cliff
//   the quay           along x -12; the town behind it (z 8 and up), the hero's spot at the origin
//   the mayor's wall   the dirt wall, same line as the lava's front, x 17 to 52
//   the street, the doorstep and the candle table are sets of their own (the street borrows the volcano)
import * as THREE from 'three';
import { Batch, corrugated, fbm3, flat, noise3, painted, signMat, V } from './build';
import { LavaBody, lavaMaterial, LavaRibbon } from './lava';
import { ash, dirt, planks, rock, setts, turf } from './paints';
import { boat, cannon, CANNON, church, Colour, COLOURS, crate, dozer, glass, house, mound, pump, tufts, WHITE } from './props';
import { canvasTexture } from '../../engine/paint';
import { clamp01, lerp, rng, smoothstep } from '../../engine/util';
import { seaMaterial } from './fx';

export const VOLCANO = V(16, 0, -132);
export const CRATER = V(16, 74, -132);
export const SEA_Y = -1.5;
const RIM_R = 12;
const RIM_Y = 76;
const BASE_R = 86;

/** The volcano's surface at angle a (0 = towards the camera, +z) and height share u (0 foot .. 1 rim). */
function slope(a: number, u: number) {
  const r0 = lerp(BASE_R, RIM_R, Math.pow(u, 0.72));
  const y0 = RIM_Y * Math.pow(u, 1.28);
  const dir = V(Math.sin(a), 0, Math.cos(a));
  const ridge = Math.pow(Math.abs(Math.sin(a * 6.5 + 1.7 * noise3(Math.sin(a) * 2, u * 2, Math.cos(a) * 2))), 0.7) - 0.5;
  const n = fbm3(dir.x * 3.1 + 5, u * 5.2, dir.z * 3.1) - 0.5;
  // the notch in the rim, in front
  let d = Math.abs(Math.atan2(Math.sin(a + 0.12), Math.cos(a + 0.12)));
  d = 1 - smoothstep(0.1, 0.42, d);
  const r = r0 + (1 - 0.6 * u) * (ridge * 7 + n * 13) * smoothstep(0, 0.14, u) - d * 1.6;
  return VOLCANO.clone().add(V(dir.x * r, y0 + n * 3 * (1 - u) - d * 9 * smoothstep(0.72, 1, u), dir.z * r));
}

export class Volcano {
  readonly group = new THREE.Group();
  readonly rivers: LavaRibbon[] = [];
  readonly glow: THREE.MeshBasicMaterial;
  /** the piece that breaks off: a hole appears in the rim when it's gone */
  readonly plug: THREE.Mesh;
  main: THREE.Vector3[] = [];
  constructor() {
    const NR = 44;
    const NA = 150;
    const pos: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const lo = new THREE.Color('#8a6f86');
    const hi = new THREE.Color('#5a3f52');
    const red = new THREE.Color('#a4504a');
    const c = new THREE.Color();
    for (let i = 0; i <= NR; i++)
      for (let j = 0; j <= NA; j++) {
        const u = i / NR;
        const a = (j / NA) * Math.PI * 2;
        const p = slope(a, u);
        pos.push(p.x, p.y, p.z);
        uv.push((a / 6.28318) * 340, u * 95);
        const n = noise3(Math.sin(a) * 6, u * 9, Math.cos(a) * 6);
        c.copy(lo).lerp(hi, smoothstep(0.1, 0.9, u)).lerp(red, smoothstep(0.55, 0.75, n) * 0.6);
        col.push(c.r, c.g, c.b);
        if (i < NR && j < NA) {
          const q = i * (NA + 1) + j;
          const b = q + NA + 1;
          idx.push(q, q + 1, b, b, q + 1, b + 1);
        }
      }
    // down into the crater
    const base = NR * (NA + 1);
    const n0 = pos.length / 3;
    for (let j = 0; j <= NA; j++) {
      const k = (base + j) * 3;
      const a = (j / NA) * Math.PI * 2;
      pos.push(VOLCANO.x + Math.sin(a) * RIM_R * 0.55, pos[k + 1] - 9, VOLCANO.z + Math.cos(a) * RIM_R * 0.55);
      uv.push((a / 6.28318) * 340, 108);
      col.push(1.6, 0.5, 0.12);
      if (j < NA) idx.push(base + j, base + j + 1, n0 + j, n0 + j, base + j + 1, n0 + j + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: (rock().map as THREE.Texture), vertexColors: true, side: THREE.DoubleSide }));
    this.group.add(m);
    // the melt in the crater
    this.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.1, 0.18), fog: false });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(RIM_R * 0.95, 28), this.glow);
    pool.rotation.x = -Math.PI / 2;
    pool.position.copy(VOLCANO).setY(RIM_Y - 10.5);
    this.group.add(pool);
    // rivers: one big one out of the notch, two thin ones beside it
    const path = (a0: number, a1: number, wig: number, u0: number, seed: number) => {
      const p: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const k = i / 16;
        const u = lerp(u0, 0.02, k);
        const a = lerp(a0, a1, k) + wig * Math.sin(k * 7 + seed) * k;
        p.push(slope(a, u).add(V(0, 0.9, 0.9)));
      }
      const foot = p[p.length - 1];
      if (a1 > 0) p.push(V(42.6, 5.6, -61), V(41.5, 5.2, -53), V(40, 4.4, -44)); // over the ground, in behind the mayor's wall
      else if (a1 !== -0.3) p.push(foot.clone().add(V(0, -2.2, 3.4)), foot.clone().add(V(0, -7, 6)));
      return p;
    };
    // the big one runs out onto the lava field at the foot, never under it
    const main = path(-0.12, -0.3, 0.05, 0.995, 1).filter((p) => p.z < -78.5);
    main.push(V(1.9, 14.2, -73), V(0.6, 11.4, -62), V(-0.6, 9.4, -47));
    this.main = main;
    this.rivers.push(new LavaRibbon(main, (u) => lerp(2.4, 7.5, Math.pow(u, 1.2)), 1.0, 0.1, 110, 8, 1.4));
    this.rivers.push(new LavaRibbon(path(0.16, 0.42, 0.07, 0.95, 3), (u) => lerp(1.0, 2.6, u), 0.95, 0.12, 80, 6, 0.8));
    this.rivers.push(new LavaRibbon(path(-0.42, -0.86, 0.06, 0.93, 5), (u) => lerp(0.8, 2.2, u), 0.95, 0.12, 80, 6, 0.8));
    for (const r of this.rivers) this.group.add(r.mesh);
    this.plug = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
  }
  update(t: number, flow: number) {
    this.rivers.forEach((r, i) => r.update(t, flow * (i ? 1.4 : 2.2)));
  }
}

/** The lava field between the volcano's foot and the front: static lumps, the crust sliding over them. */
function lavaField(mat: THREE.ShaderMaterial) {
  const NX = 60;
  const NZ = 46;
  const pos: number[] = [];
  const heat: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const k = j / NZ;
      const z = lerp(-29, -84, k);
      const w = lerp(15, 30, k);
      const x = lerp(-w, w, i / NX) + lerp(1, 8, k);
      const e = 1 - Math.pow(Math.abs((i / NX) * 2 - 1), 5);
      const q = Math.pow(Math.abs(noise3(x * 0.16 + 3, 1.7, z * 0.16) * 2 - 1), 0.6);
      const q2 = Math.pow(Math.abs(noise3(x * 0.42, 4.7, z * 0.42) * 2 - 1), 0.7);
      const y = lerp(6.4, 15, Math.pow(k, 1.5)) * e + (q * 2.0 + q2 * 0.7 - 1) * e;
      pos.push(x, y - (1 - e) * 1.5, z);
      heat.push(clamp01(0.2 + 0.75 * Math.pow(1 - q, 1.3)));
      uv.push(x, z);
      if (i < NX && j < NZ) {
        const a = j * (NX + 1) + i;
        const b = a + NX + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  const n = pos.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aHeat', new THREE.Float32BufferAttribute(heat, 1));
  g.setAttribute('aCool', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return m;
}

function meshes(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

/** The town's flag: a fat gold fish over two waves. */
function fishFlag(field: string) {
  const map = canvasTexture(256, 160, (c) => {
    c.fillStyle = field;
    c.fillRect(0, 0, 256, 160);
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.strokeStyle = '#fbf4e6';
    for (const y of [124, 144]) {
      c.beginPath();
      for (let x = 0; x <= 256; x += 8) c.lineTo(x, y + 6 * Math.sin(x * 0.1 + y));
      c.stroke();
    }
    c.fillStyle = '#ffd24a';
    c.strokeStyle = '#3a2430';
    c.lineWidth = 7;
    c.beginPath();
    c.ellipse(118, 62, 58, 32, 0, 0, 7);
    c.moveTo(170, 62);
    c.lineTo(214, 34);
    c.lineTo(206, 62);
    c.lineTo(214, 92);
    c.closePath();
    c.stroke();
    c.fill();
    c.fillStyle = '#3a2430';
    c.beginPath();
    c.arc(84, 54, 6, 0, 7);
    c.fill();
  });
  return new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
}

/** A line of bunting flags between two points, sagging. */
export function bunting(b: Batch, p0: THREE.Vector3, p1: THREE.Vector3, n: number, sag: number, s = 0.5) {
  const cols = [COLOURS.red, COLOURS.yellow, COLOURS.blue, WHITE, COLOURS.green];
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, -1.1, 0, 0.5, 0, 0], 3));
  tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0.5, 0, 1, 1], 2));
  const ry = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);
  const at = (u: number) => p0.clone().lerp(p1, u).add(V(0, -sag * 4 * u * (1 - u), 0));
  b.origin(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const a = at(i / n);
    const c = at((i + 1) / n);
    const d = c.clone().sub(a);
    b.add(new THREE.CylinderGeometry(0.02 * (s / 0.5), 0.02 * (s / 0.5), 1, 4), flat('#2a1c28'), (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2, 0, ry, Math.atan2(d.y, Math.hypot(d.x, d.z)) - Math.PI / 2, 1, d.length(), 1);
    b.add(tri, flat(cols[i % 5], { side: THREE.DoubleSide }), (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2, 0.12 * Math.sin(i * 1.7), ry, 0, s, s, s);
  }
}

/** The land, the sea, the cliff, the quay, the town and the lava's front: the film's main place. */
export class Harbour {
  readonly group = new THREE.Group();
  readonly sea: THREE.Mesh;
  readonly seaMat = seaMaterial();
  readonly lava: LavaBody;
  readonly fieldMat: THREE.ShaderMaterial;
  readonly boats: { g: THREE.Group; x: number; z: number; ry: number; ph: number }[] = [];
  readonly sailor: THREE.Group;
  readonly town = new THREE.Group();
  readonly crates = new THREE.Group();
  readonly single = new THREE.Group(); // the pumps one by one
  readonly pumps = new THREE.Group();
  readonly cannons = Array.from({ length: 5 }, () => cannon()); // what the pumps' water comes out of
  readonly cannonRow = new THREE.Group();
  readonly near = new THREE.Group(); // houses beside the front in the first act
  readonly glowLight = new THREE.PointLight('#ff6a1c', 0, 60, 1.4);
  constructor() {
    const g = this.group;
    const b = new Batch();
    // land: ash by the lava, turf further back, a stone quay wall down into the water
    const land = new THREE.PlaneGeometry(150, 150, 60, 60).rotateX(-Math.PI / 2).translate(75 - 12, 0, -5);
    const lp = land.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i);
      const z = lp.getZ(i);
      const e = smoothstep(-11.9, -8, x);
      lp.setY(i, (fbm3(x * 0.13, 0.3, z * 0.13) - 0.5) * 0.5 * e + smoothstep(24, 60, x) * 5 + smoothstep(34, 70, z) * 7 * e);
    }
    land.computeVertexNormals();
    const luv = land.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < luv.count; i++) luv.setXY(i, lp.getX(i), -lp.getZ(i));
    meshes(g, land, ash(), false);
    // the quay: a stone edge, a plank deck, bollards
    b.box(1.0, 4.2, 96, painted('stone', { base: '#8c8094', seed: 6 }), -12.1, -2.05, 24);
    b.box(1.5, 0.22, 96, flat('#a99cb0'), -12.0, 0.08, 24);
    b.box(4.2, 0.1, 58, planks(), -9.2, 0.06, 36);
    for (let z = 9; z < 66; z += 4.5) {
      b.cyl(0.2, 0.26, 0.7, flat('#3a3044'), -11.7, 0.45, z, 12);
      b.cyl(0.32, 0.32, 0.16, flat('#3a3044'), -11.7, 0.8, z, 12);
    }
    // the sea
    this.sea = meshes(g, new THREE.PlaneGeometry(520, 420).rotateX(-Math.PI / 2).translate(-262, SEA_Y, -40), this.seaMat, false, false);
    // open sea beyond the town, so the horizon is one line when we look back over it
    meshes(g, new THREE.PlaneGeometry(420, 130).rotateX(-Math.PI / 2).translate(208, SEA_Y, 105), this.seaMat, false, false);
    // the cliff on the other side of the way in, turf on top
    const cl = mound({
      outline: [[-38, 34], [-37, 16], [-39, -2], [-38, -20], [-41, -38], [-46, -56], [-58, -74]],
      H: (s) => 21 + 9 * Math.sin(s * 3.1) + 3 * Math.sin(s * 11),
      R: 6,
      spine: (x, z) => [x - 44, z - 4],
      back: 7,
      amp: 3.4,
      freq: 0.17,
      Ns: 84,
      Nk: 30,
      sharp: 4,
      yFreq: 0.6,
    });
    // (the face looks to +x: the outline runs so that outward is towards the water)
    meshes(g, cl.face, new THREE.MeshLambertMaterial({ map: rock().map, color: '#c9b4bd', side: THREE.DoubleSide }), true);
    meshes(g, cl.top, new THREE.MeshLambertMaterial({ map: turf().map, color: '#ffffff', side: THREE.DoubleSide }), true);
    // a lighthouse on the cliff's end
    b.origin(-45, 24, -26);
    b.cyl(1.3, 1.9, 8, flat(WHITE), 0, 4, 0, 18);
    b.cyl(1.52, 1.68, 1.7, flat(COLOURS.red), 0, 3.2, 0, 18);
    b.cyl(1.34, 1.42, 1.5, flat(COLOURS.red), 0, 6.6, 0, 18);
    b.cyl(1.7, 1.7, 0.25, flat('#3a3044'), 0, 8.1, 0, 18);
    b.cyl(0.9, 0.9, 1.5, flat('#ffe9a0', { emissive: '#ffb640', emissiveIntensity: 0.6 }), 0, 9, 0, 12);
    b.add(new THREE.ConeGeometry(1.35, 1.3, 18), flat(COLOURS.red), 0, 10.3, 0);
    b.origin(0, 0, 0);
    // the lava: the front's body and the field behind it, one material
    this.lava = new LavaBody(156, 46, { R: 3.4, amp: 1.5, freq: 0.3, mat: lavaMaterial(0.13), faceK: 0.6 });
    this.fieldMat = lavaMaterial(0.1);
    g.add(this.lava.mesh, lavaField(this.fieldMat));
    this.glowLight.position.set(-1, 6, -3);
    g.add(this.glowLight);
    // rubble and cinders at the lava's foot and over the ash
    const r = rng(404);
    const stones = [new THREE.IcosahedronGeometry(1, 0), new THREE.DodecahedronGeometry(1, 0)];
    for (let i = 0; i < 130; i++) {
      const x = -11 + r() * 30;
      const z = -7.4 + Math.pow(r(), 1.8) * 12;
      const s = 0.06 + Math.pow(r(), 4) * 0.42;
      if (Math.abs(x) < 3.4 && z > -3) continue;
      b.add(stones[i % 2], flat(['#5b4c64', '#6f5d74', '#483a52'][i % 3]), x, s * 0.4, z, r() * 3, r() * 3, 0, s, s * 0.8, s);
    }
    b.flush(g);
    this.buildTown();
    this.buildPumps();
    // boats at their moorings
    const cols: Colour[] = ['blue', 'red', 'yellow', 'teal', 'orange', 'green', 'navy', 'red', 'blue', 'yellow'];
    const spots: [number, number, number][] = [[-15.4, 14, 1.5], [-15.6, 25, 1.62], [-19.8, 21, 1.4], [-30.5, 15, 0.9], [-30.8, 31, 1.9], [-32.5, 23, 1.2], [-15.3, 36, 1.5], [-19.8, 43, 1.3], [-29.5, 43, 2.2]];
    spots.forEach(([x, z, ry], i) => {
      const bt = boat(cols[i], i + 1, 8.4 + (i % 3));
      this.boats.push({ g: bt, x, z, ry, ph: i * 1.9 });
      g.add(bt);
    });
    this.sailor = boat('red', 21, 11);
    g.add(this.sailor);
    g.add(this.town, this.pumps, this.near);
  }

  private buildTown() {
    const b = new Batch();
    const cs: [Colour, Colour, Colour][] = [['red', 'white', 'navy'], ['yellow', 'red', 'green'], ['blue', 'red', 'yellow'], ['white', 'green', 'red'], ['teal', 'navy', 'orange'], ['orange', 'white', 'blue'], ['green', 'red', 'yellow'], ['pink', 'blue', 'navy']];
    const r = rng(55);
    // the harbour street, gables and doors to the water
    let k = 0;
    for (let z = 13; z < 62; z += 8) {
      const [w, rf, d] = cs[k % 8];
      house(b, -1.6 + r() * 0.8, 0, z, -Math.PI / 2, { wall: w, roof: rf, door: d, w: 6 + r(), h: 3 + (k % 3) * 0.9, rise: 2.2 + r() * 0.5 });
      const [w2, rf2, d2] = cs[(k + 3) % 8];
      house(b, 9.5 + r() * 2, 0.4, z + 3 + r() * 2, -Math.PI / 2 + (r() - 0.5) * 0.2, { wall: w2, roof: rf2, door: d2, w: 6 + r(), h: 3 + ((k + 1) % 3) * 0.8 });
      const [w3, rf3, d3] = cs[(k + 5) % 8];
      house(b, 21 + r() * 3, 1.4, z + r() * 5, -Math.PI / 2 + (r() - 0.5) * 0.4, { wall: w3, roof: rf3, door: d3, w: 6 + r(), h: 3 + ((k + 2) % 2) * 0.8 });
      k++;
    }
    church(b, 33, 2.8, 26, -Math.PI / 2, 1.15);
    b.origin(0, 0, 0);
    const cr = new Batch();
    for (let i = 0; i < 26; i++) crate(cr, -8.6 + r() * 3.2, 0.1 + (i % 4 === 0 ? 0.7 : 0), 9 + r() * 50, r(), 0.75 + r() * 0.35, [undefined, COLOURS.teal, COLOURS.yellow, undefined, '#e8eef6'][i % 5]);
    b.origin(0, 0, 0);
    b.flush(this.town);
    cr.flush(this.crates);
    this.group.add(this.crates);
    // three houses right beside the lava's front in the first act
    const n = new Batch();
    house(n, 12.6, 0, 0.5, -0.5, { wall: 'red', roof: 'white', door: 'navy', w: 5.6, h: 3 });
    house(n, 18.4, 0, -4.5, -0.35, { wall: 'yellow', roof: 'blue', door: 'red', w: 5.6, h: 3.4 });
    house(n, 19.5, 0, 6.5, -0.7, { wall: 'white', roof: 'red', door: 'green', w: 6 });
    n.origin(0, 0, 0);
    for (let i = 0; i < 9; i++) crate(n, 8.4 + (i % 3) * 1.1, i > 5 ? 0.7 : 0, 2.4 + Math.floor(i / 3) * 0.2 - (i > 5 ? 0 : 0) + (i % 2) * 0.2, 0.2 * i, 0.95, [COLOURS.teal, undefined, COLOURS.yellow][i % 3]);
    n.flush(this.near);
  }

  private buildPumps() {
    const b = new Batch();
    const cols: Colour[] = ['red', 'blue', 'green', 'orange', 'teal', 'yellow'];
    // the same pumps one at a time, for the shot where they pop into place
    for (let i = 0; i < 43; i++) {
      const [x, z] = pumpAt(i);
      const o = new Batch();
      pump(o, 0, 0.06, 0, Math.PI + (i % 2 ? 0.05 : -0.05), cols[(i * 7) % 6], 1.0);
      o.origin(-x, 0, -z);
      this.pumpHoses(o, x, z);
      const g = new THREE.Group();
      o.flush(g);
      g.position.set(x, 0, z);
      this.single.add(g);
    }
    const p = new Batch();
    this.manifold(p);
    p.flush(this.single);
    this.single.visible = false;
    this.group.add(this.single);
    for (let i = 0; i < 43; i++) {
      const [x, z] = pumpAt(i);
      pump(b, x, 0.06, z, Math.PI + (i % 2 ? 0.05 : -0.05), cols[(i * 7) % 6], 1.0);
    }
    b.origin(0, 0, 0);
    // hoses down into the harbour, one a pump, and the manifold they feed
    for (let i = 0; i < 43; i++) this.pumpHoses(b, ...pumpAt(i));
    this.manifold(b);
    b.flush(this.pumps);
    // the water cannons, each on its own hose off the big pipe
    const h = new Batch();
    this.cannons.forEach((c, i) => {
      const [x, z] = cannonAt(i);
      c.group.position.set(x, 0, z);
      this.cannonRow.add(c.group);
      const z0 = 1.1 + i * 0.9;
      const s = x < -5.4 ? -1 : 1;
      const o = new THREE.CatmullRomCurve3([V(-5.4 + s * 0.2, 0.3, z0), V(-5.4 + s * 0.75, 0.13, z0 - 0.15), V(lerp(-5.4 + s * 0.75, x, 0.6), 0.1, lerp(z0, z, 0.35)), V(x + 0.05, 0.12, z + 0.55), V(x, CANNON.pivot - 0.1, z + 0.08)]);
      h.add(new THREE.TubeGeometry(o, 22, 0.1, 7), flat('#e6d6ac'));
    });
    h.flush(this.cannonRow);
    this.cannonRow.visible = false;
    this.group.add(this.cannonRow);
  }
  private pumpHoses(b: Batch, x: number, z: number) {
    if (x < -9) {
      const c = new THREE.CatmullRomCurve3([V(x - 0.5, 0.85, z), V(x - 1.2, 1.05, z + 0.05), V(-12.9, 0.55, z + 0.1), V(-13.3, -0.8, z + 0.12), V(-13.4, -2.4, z + 0.1)]);
      b.add(new THREE.TubeGeometry(c, 16, 0.11, 7), flat('#2f2a3c'));
    }
    const o = new THREE.CatmullRomCurve3([V(x + 0.5, 0.8, z), V(x + 1.1, 0.7, z), V(-6.5, 0.2, z - 0.3), V(-5.6, 0.22, z - 1.4)]);
    b.add(new THREE.TubeGeometry(o, 14, 0.1, 7), flat('#e6d6ac'));
  }
  private manifold(b: Batch) {
    b.cyl(0.24, 0.24, 60, flat('#c8ccd8'), -5.4, 0.3, 24, 14, Math.PI / 2);
    for (let z = -4; z < 54; z += 4) b.cyl(0.32, 0.32, 0.3, flat(COLOURS.red), -5.4, 0.3, z, 14, Math.PI / 2);
  }

  /** boats bob; `drop` lowers the sea (metres) */
  update(t: number, drop = 0) {
    this.seaMat.uniforms.uTime.value = t;
    this.sea.position.y = -drop;
    for (const q of this.boats) {
      q.g.position.set(q.x, SEA_Y - drop + 0.62 + 0.1 * Math.sin(t * 1.3 + q.ph), q.z);
      q.g.rotation.set(0.045 * Math.sin(t * 1.1 + q.ph), q.ry + 0.02 * Math.sin(t * 0.4 + q.ph), 0.03 * Math.sin(t * 1.5 + q.ph * 2), 'YXZ');
    }
  }
}
/** The water cannons' places, in front of his wall. */
export const cannonAt = (i: number): [number, number] => [-6.6 + i * 1.7, -0.3 + 0.5 * (i % 2)];
/** The pumps' places: two rows along the quay, 22 and 21. */
export function pumpAt(i: number): [number, number] {
  const row = i % 2;
  const k = Math.floor(i / 2);
  return [row ? -8.2 : -10.4, -2.5 + k * 1.75 + row * 0.85];
}

/** The mayor's dirt wall, with everything for its opening day. */
export class MayorWall {
  readonly group = new THREE.Group();
  readonly party = new THREE.Group();
  readonly ribbon: THREE.Mesh[] = [];
  readonly H = 13.6;
  readonly pole = new THREE.Group();
  readonly digger = new THREE.Group();
  private skins: { p: THREE.BufferAttribute; base: Float32Array; g: THREE.BufferGeometry }[] = [];
  private broken = 0;
  constructor() {
    const g = this.group;
    const w = mound({
      outline: [[15.5, -44], [16.5, -24], [18.5, -13], [24, -8.6], [34, -7.8], [45, -8.4], [53, -13], [56, -26], [57, -44]],
      H: () => this.H,
      R: 6.4,
      spine: (x, z) => [lerp(x, 35, 0.55), Math.min(z - 6, -24)],
      back: 0,
      amp: 0.95,
      freq: 0.42,
      Ns: 130,
      Nk: 34,
      sharp: 3.8,
      kf: 0.66,
      seed: 3,
    });
    for (const q of [w.face, w.top]) {
      const p = q.attributes.position as THREE.BufferAttribute;
      this.skins.push({ p, base: new Float32Array(p.array as Float32Array), g: q });
    }
    meshes(g, w.face, new THREE.MeshLambertMaterial({ map: dirt().map, side: THREE.DoubleSide }));
    meshes(g, w.top, new THREE.MeshLambertMaterial({ map: dirt().map, color: '#f0dcc8', side: THREE.DoubleSide }));
    const b = new Batch();
    // the measuring pole: eight storeys, one number each, on its own foot so it can topple
    const pl = new Batch();
    const px = 0;
    const pz = 0;
    for (let i = 0; i < 8; i++) {
      const m = signMat(128, 256, [{ t: String(i + 1), c: i % 2 ? '#fbf4e6' : '#d8382e' }], i % 2 ? '#d8382e' : '#fbf4e6', { seed: i });
      pl.box(1.15, 1.72, 0.3, flat(i % 2 ? '#d8382e' : '#fbf4e6'), px, 0.86 + i * 1.72, pz);
      pl.add(new THREE.PlaneGeometry(1.0, 1.6), m, px, 0.86 + i * 1.72, pz + 0.17, 0, 0, 0, 1, 1, 1, false);
    }
    pl.flush(this.pole);
    this.pole.position.set(29.2, 0, -5.6);
    g.add(this.pole);
    // dozers on the slope and at its foot
    b.origin(0, 0, 0);
    dozer(b, 39.2, 0.05, -2.8, 2.45, 1.25);
    dozer(b, 41.5, this.H + 0.1, -16, 0.4, 1.15);
    b.origin(0, 0, 0);
    // piles of dirt
    const r = rng(77);
    const lump = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 110; i++) {
      const x = 18 + r() * 34;
      const z = -7 + Math.pow(r(), 1.6) * 6;
      const s = 0.1 + Math.pow(r(), 3) * 0.6;
      b.add(lump, dirt(['#ffffff', '#e8cdb4', '#d8b89a'][i % 3]), x, s * 0.35, z, r() * 3, r() * 3, 0, s, s * 0.75, s);
    }
    b.flush(g);
    // the one the mayor rides, with its heap of dirt ahead of the blade
    const dg = new Batch();
    dozer(dg, 0, 0, 0, 0, 1.2);
    dg.origin(0, 0, 0);
    for (let i = 0; i < 26; i++) {
      const s = 0.16 + 0.42 * Math.pow(r(), 1.6);
      dg.add(lump, dirt(['#ffffff', '#e8cdb4', '#d8b89a'][i % 3]), 2.15 + 0.75 * r(), s * 0.4 + 0.5 * r() * r(), (r() - 0.5) * 2.9, r() * 3, r() * 3, 0, s, s * 0.8, s);
    }
    // the man who actually drives it, painted on the cab's glass
    const pane = canvasTexture(256, 280, (c) => {
      c.fillStyle = '#a9cbe8';
      c.fillRect(0, 0, 256, 280);
      c.fillStyle = '#cfe4f5';
      for (const [x, w] of [[30, 34], [80, 14]]) {
        c.beginPath();
        c.moveTo(x + 60, 0);
        c.lineTo(x + 60 + w, 0);
        c.lineTo(x + w - 60, 280);
        c.lineTo(x - 60, 280);
        c.fill();
      }
      c.lineWidth = 9;
      c.strokeStyle = '#141018';
      c.lineJoin = c.lineCap = 'round';
      const shape = (fill: string, f: () => void) => {
        c.beginPath();
        f();
        c.fillStyle = fill;
        c.fill();
        c.stroke();
      };
      shape('#ee7a2c', () => c.roundRect(82, 208, 104, 110, 26));
      shape('#fbf7ee', () => c.ellipse(136, 158, 64, 62, 0, 0, 7));
      shape('#f7bd22', () => { c.moveTo(66, 132); c.bezierCurveTo(70, 44, 202, 44, 206, 132); c.closePath(); });
      shape('#f7bd22', () => c.roundRect(54, 124, 172, 18, 9));
      c.fillStyle = '#141018';
      for (const x of [136, 176]) { c.beginPath(); c.ellipse(x, 166, 6, 9, 0, 0, 7); c.fill(); }
      c.beginPath();
      c.moveTo(136, 196);
      c.quadraticCurveTo(156, 204, 176, 194);
      c.stroke();
    });
    dg.add(new THREE.PlaneGeometry(1.0, 1.12), new THREE.MeshBasicMaterial({ map: pane }), -0.62 * 1.2, 1.72 * 1.2, 0.57 * 1.2, 0, 0, 0, 1, 1, 1, false);
    dg.flush(this.digger);
    this.park();
    g.add(this.digger);
    // opening day: bunting, a banner, a podium, flags
    const p = new Batch();
    bunting(p, V(22, 10.4, -8.0), V(36.4, 12.2, -9.2), 26, 1.3, 0.75);
    bunting(p, V(29.2, 14.2, -5.5), V(47, 11, -8.4), 30, 1.5, 0.75);
    bunting(p, V(29.2, 14.2, -5.5), V(18, 6, -2), 24, 1.0, 0.7);
    for (const [x, z, c] of [[30.4, -12, COLOURS.teal], [37.4, -12, COLOURS.red]] as [number, number, string][]) {
      p.cyl(0.07, 0.07, 4, flat('#f0c452'), x, this.H + 2, z, 8);
      p.add(new THREE.PlaneGeometry(1.9, 1.2), fishFlag(c), x + 1.02, this.H + 3.35, z);
    }
    p.flush(this.party);
    for (const m of this.party.children) m.position.z += 5.6;
    this.party.position.z = -5.6; // it hangs from the pole and falls with it
    g.add(this.party);
    // the ribbon he cuts: two halves that fall away
    const red = new THREE.MeshLambertMaterial({ color: COLOURS.red, side: THREE.DoubleSide });
    for (const sd of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(3.2, 0.34, 16, 1);
      geo.translate(sd * -1.6 + 0, 0, 0);
      const m = new THREE.Mesh(geo, red);
      m.position.set(34 + sd * 3.2, this.H + 0.42, -10.5 + 5.6);
      m.castShadow = true;
      this.ribbon.push(m);
      this.party.add(m);
    }
  }
  /** the bulldozer where it stands when nobody is driving it */
  park() {
    this.digger.position.set(24.2, 0.05, -3.2);
    this.digger.rotation.set(0, 0.7, 0);
  }
  /** how high its top is at a place */
  ground(x: number, z: number) {
    const b = this.skins[1].base;
    let best = 1e9;
    let y = 0;
    for (let i = 0; i < b.length; i += 3) {
      const d = (b[i] - x) ** 2 + (b[i + 2] - z) ** 2 - b[i + 1] * 0.02;
      if (d < best) {
        best = d;
        y = b[i + 1];
      }
    }
    return y;
  }
  /** 0: whole. 1: the middle has slumped forward and out, the pole and the bunting have come down with it. */
  breach(k: number, x0 = 32.6) {
    this.pole.rotation.set(1.35 * k * k, 0, 0.22 * k);
    this.party.rotation.x = 1.35 * k * k;
    if (k === this.broken) return;
    this.broken = k;
    for (const s of this.skins) {
      const a = s.p.array as Float32Array;
      for (let i = 0; i < a.length; i += 3) {
        const x = s.base[i];
        const y = s.base[i + 1];
        const w = Math.exp(-Math.pow((x - x0 + 0.8 * noise3(x * 0.5, y * 0.4, 2)) / 6.2, 4));
        const h = Math.max(0, y) / this.H;
        a[i] = x + (x - x0) * 0.1 * k * w * h;
        a[i + 1] = y * (1 - 0.8 * k * w);
        a[i + 2] = s.base[i + 2] + 7 * k * w * h * (1 - 0.4 * h);
      }
      s.p.needsUpdate = true;
      s.g.computeVertexNormals();
    }
  }
}

/** The street the lava takes: twelve houses, each its own group so it can lean, sink and burn. */
export class Street {
  readonly group = new THREE.Group();
  readonly houses: { g: THREE.Group; x: number; z: number; side: number }[] = [];
  readonly lava: LavaBody;
  constructor() {
    const ground = new THREE.PlaneGeometry(160, 150, 40, 40).rotateX(-Math.PI / 2).translate(0, 0, -10);
    const p = ground.attributes.position as THREE.BufferAttribute;
    const uv = ground.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
    meshes(this.group, ground, turf('#d8e0c8'), false);
    const road = new THREE.PlaneGeometry(7.4, 110, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.03, -4);
    const rp = road.attributes.position as THREE.BufferAttribute;
    const ru = road.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < rp.count; i++) ru.setXY(i, rp.getX(i), -rp.getZ(i));
    meshes(this.group, road, setts(), false);
    const cs: [Colour, Colour, Colour][] = [['red', 'white', 'navy'], ['yellow', 'blue', 'red'], ['teal', 'red', 'yellow'], ['white', 'green', 'red'], ['blue', 'orange', 'yellow'], ['orange', 'navy', 'white'], ['pink', 'teal', 'navy'], ['green', 'red', 'orange'], ['yellow', 'red', 'navy'], ['red', 'blue', 'yellow'], ['blue', 'white', 'red'], ['white', 'red', 'blue']];
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const z = 7 - Math.floor(i / 2) * 7.6;
      const x = side * 7.6;
      const b = new Batch();
      const [w, rf, d] = cs[i % 12];
      house(b, 0, 0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2, { wall: w, roof: rf, door: d, w: 5.8, h: 3 + (i % 3) * 0.7 });
      const g = new THREE.Group();
      b.flush(g);
      g.position.set(x, 0, z);
      this.group.add(g);
      this.houses.push({ g, x, z, side });
    }
    const b = new Batch();
    for (let i = 0; i < 8; i++) {
      const sd = i % 2 ? 1 : -1;
      const z = 10 - i * 5.2;
      b.cyl(0.07, 0.09, 4.4, flat('#3a3044'), sd * 3.9, 2.2, z, 10);
      b.cyl(0.26, 0.16, 0.5, flat('#ffe2a0', { emissive: '#ffa030', emissiveIntensity: 0.8 }), sd * 3.9, 4.6, z, 10);
      b.cyl(0.04, 0.32, 0.22, flat('#3a3044'), sd * 3.9, 4.96, z, 10);
    }
    b.flush(this.group);
    this.lava = new LavaBody(120, 44, { R: 2.6, amp: 1.25, freq: 0.36, mat: lavaMaterial(0.16), faceK: 0.6 });
    this.group.add(this.lava.mesh);
  }
}

/** The hero's doorstep, close: his front wall, the door (it opens), the step, boots, a lamp, a window box. */
export class Doorstep {
  readonly group = new THREE.Group();
  readonly door = new THREE.Group();
  readonly can = new THREE.Group();
  constructor() {
    const b = new Batch();
    const wall = corrugated(COLOURS.blue);
    const trim = flat(WHITE);
    b.box(12, 6, 0.3, wall, 0, 3.0, -0.15);
    b.box(12, 0.6, 0.5, painted('stone', { base: '#8c8094', seed: 6 }), 0, 0.3, -0.05);
    for (const e of [-1, 1]) b.box(0.2, 2.6, 0.22, trim, e * 0.72, 1.55, 0.06);
    b.box(1.64, 0.24, 0.26, trim, 0, 2.9, 0.06);
    const hall = canvasTexture(320, 600, (c) => {
      const g = c.createRadialGradient(190, 170, 20, 170, 260, 430);
      g.addColorStop(0, '#f2a65a');
      g.addColorStop(0.45, '#a8553e');
      g.addColorStop(1, '#4a2438');
      c.fillStyle = g;
      c.fillRect(0, 0, 320, 600);
      c.fillStyle = 'rgba(60,20,40,0.22)';
      for (let x = 0; x < 320; x += 40) c.fillRect(x, 0, 18, 600);
      c.fillStyle = 'rgba(40,14,30,0.55)';
      c.fillRect(0, 430, 320, 170);
      c.fillStyle = 'rgba(40,14,30,0.8)';
      c.fillRect(0, 424, 320, 9);
      // a lamp, a picture of a boat
      c.fillStyle = '#ffe9b0';
      c.beginPath();
      c.moveTo(168, 60);
      c.lineTo(212, 60);
      c.lineTo(232, 112);
      c.lineTo(148, 112);
      c.fill();
      c.fillStyle = '#3a1c2c';
      c.fillRect(187, 0, 6, 60);
      c.fillRect(38, 130, 78, 66);
      c.fillStyle = '#7fc4e0';
      c.fillRect(46, 138, 62, 50);
      c.fillStyle = '#d8382e';
      c.beginPath();
      c.moveTo(56, 168);
      c.lineTo(98, 168);
      c.lineTo(88, 182);
      c.lineTo(66, 182);
      c.fill();
      c.fillStyle = '#fff';
      c.fillRect(75, 146, 5, 22);
    });
    b.add(new THREE.PlaneGeometry(1.3, 2.44), new THREE.MeshBasicMaterial({ map: hall, color: new THREE.Color(0.72, 0.66, 0.66) }), 0, 1.52, 0.012, 0, 0, 0, 1, 1, 1, false);
    // steps and a mat
    b.box(2.4, 0.3, 1.2, painted('stone', { base: '#b3a6b4', seed: 9 }), 0, 0.15, 0.6);
    b.box(3.2, 0.12, 1.9, painted('stone', { base: '#a3969f', seed: 10 }), 0, 0.02, 1.0);
    // windows with boxes
    for (const e of [-1, 1]) {
      const x = e * 2.7;
      b.add(new THREE.PlaneGeometry(1.35, 1.5), glass(), x, 1.95, 0.02, 0, 0, 0, 1, 1, 1, false);
      b.box(1.7, 0.18, 0.18, trim, x, 2.78, 0.08);
      b.box(1.8, 0.16, 0.3, trim, x, 1.14, 0.12);
      for (const f of [-1, 1]) b.box(0.16, 1.62, 0.16, trim, x + f * 0.74, 1.96, 0.07);
      b.box(0.07, 1.5, 0.08, trim, x, 1.95, 0.06);
      b.box(1.36, 0.07, 0.08, trim, x, 2.1, 0.06);
      b.box(1.5, 0.3, 0.34, flat(COLOURS.red), x, 0.92, 0.24);
      const r = rng(9 + e);
      for (let i = 0; i < 12; i++) {
        const fx = x - 0.62 + (i / 11) * 1.24;
        const fy = 1.2 + r() * 0.16;
        b.add(new THREE.SphereGeometry(0.075, 8, 6), flat([COLOURS.yellow, WHITE, COLOURS.pink][i % 3]), fx, fy, 0.26 + r() * 0.1);
        b.cyl(0.02, 0.02, 0.22, flat('#3f8a35'), fx, fy - 0.12, 0.28, 5);
      }
    }
    // a lamp by the door, an anchor, a lifebuoy
    b.box(0.08, 0.08, 0.4, flat('#3a3044'), 1.12, 2.5, 0.2);
    b.cyl(0.14, 0.1, 0.3, flat('#ffe2a0', { emissive: '#ffa030', emissiveIntensity: 0.9 }), 1.12, 2.3, 0.4, 10);
    b.cyl(0.03, 0.18, 0.12, flat('#3a3044'), 1.12, 2.5, 0.4, 10);
    b.add(new THREE.TorusGeometry(0.34, 0.1, 10, 24), flat(COLOURS.orange), -1.3, 2.0, 0.1);
    for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.34, 0.108, 10, 8, 0.5), flat(WHITE), -1.3, 2.0, 0.1, 0, 0, i * 1.5708 + 0.5);
    // his boots, a coil of hose
    for (const e of [0, 1]) {
      b.cyl(0.11, 0.12, 0.42, flat('#f2b632'), -0.98 + e * 0.27, 0.52, 0.72 + e * 0.05, 12);
      b.box(0.22, 0.14, 0.4, flat('#f2b632'), -0.98 + e * 0.27, 0.38, 0.84 + e * 0.05);
      b.box(0.24, 0.05, 0.42, flat('#6a3a2a'), -0.98 + e * 0.27, 0.32, 0.84 + e * 0.05);
    }
    for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.42 - i * 0.02, 0.07, 8, 26), flat('#e6d6ac'), 1.75, 0.16 + i * 0.12, 0.9, Math.PI / 2, 0, i);
    b.flush(this.group);
    // the door: hinged on its left
    const d = new Batch();
    d.box(1.24, 2.4, 0.1, flat(COLOURS.red), 0.62, 0, 0);
    for (const y of [-0.62, 0.42]) for (const x of [0.34, 0.9]) d.box(0.42, 0.72, 0.03, flat('#b32c26'), x, y, 0.06);
    d.add(new THREE.SphereGeometry(0.06, 10, 8), flat('#f0c452'), 1.1, -0.1, 0.1);
    d.flush(this.door);
    this.door.position.set(-0.62, 1.5, 0.05);
    this.group.add(this.door);
    // the watering can, with its tag
    buildCan(this.can);
    this.group.add(this.can);
    const lawn = new THREE.PlaneGeometry(30, 16).rotateX(-Math.PI / 2).translate(0, -0.04, 8);
    const lp = lawn.attributes.position as THREE.BufferAttribute;
    const lu = lawn.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < lp.count; i++) lu.setXY(i, lp.getX(i), -lp.getZ(i));
    meshes(this.group, lawn, turf(), false);
    const t = new Batch();
    const r = rng(31);
    const sp: [number, number, number, number][] = [];
    for (let i = 0; i < 60; i++) {
      const x = -5 + r() * 10;
      const z = 0.4 + r() * 4;
      if (Math.abs(x) < 1.9 && z < 2.6) continue;
      sp.push([x, -0.05, z, 0.35 + r() * 0.35]);
    }
    tufts(t, sp);
    t.flush(this.group);
    this.group.position.set(-300, 0, 0);
  }
}

/** The tin watering can in the round: teal, a painted flower, a brass rose, a paper tag on a string. */
export function buildCan(g: THREE.Group, tag = true) {
  const b = new Batch();
  const tin = flat('#35b3c2');
  const lite = flat('#7fdbe4');
  const brass = flat('#f0c452');
  b.cyl(0.2, 0.24, 0.42, tin, 0, 0.21, 0, 24);
  b.cyl(0.215, 0.215, 0.05, lite, 0, 0.42, 0, 24);
  b.cyl(0.25, 0.25, 0.05, lite, 0, 0.03, 0, 24);
  b.cyl(0.17, 0.17, 0.01, flat('#16323c'), 0, 0.448, 0, 20);
  const sp = V(0.2, 0.12, 0);
  const se = V(0.56, 0.5, 0);
  const d = se.clone().sub(sp);
  b.cyl(0.035, 0.06, d.length(), tin, (sp.x + se.x) / 2, (sp.y + se.y) / 2, 0, 12, 0, 0, -Math.atan2(d.x, d.y));
  b.cyl(0.1, 0.045, 0.12, brass, 0.6, 0.54, 0, 16, 0, 0, -Math.atan2(d.x, d.y));
  b.add(new THREE.TorusGeometry(0.17, 0.028, 8, 22, Math.PI * 1.15), lite, -0.2, 0.3, 0, 0, 0, 1.35);
  b.add(new THREE.TorusGeometry(0.17, 0.028, 8, 22, Math.PI), lite, 0, 0.42, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283;
    b.add(new THREE.SphereGeometry(0.036, 10, 8), flat('#ffffff'), Math.cos(a) * 0.055, 0.22 + Math.sin(a) * 0.055, 0.222, 0, 0, 0, 1, 1, 0.4);
  }
  b.add(new THREE.SphereGeometry(0.034, 10, 8), brass, 0, 0.22, 0.236, 0, 0, 0, 1, 1, 0.5);
  if (tag) {
    b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), flat('#8a5a3a'), -0.02, 0.5, 0.2, 0.5, 0, 0.2);
    b.box(0.46, 0.3, 0.015, flat('#fbf4e2'), 0.0, 0.46, 0.33, -0.22, 0.02, -0.06);
    b.add(new THREE.PlaneGeometry(0.44, 0.28), signMat(512, 326, [{ t: 'FOR YOUR', size: 0.8 }, { t: 'VOLCANO', c: '#d8382e' }], '#fbf4e2', { border: '#3fb6c4', seed: 3 }), 0.0, 0.46, 0.341, -0.22, 0.02, -0.06, 1, 1, 1, false);
  }
  b.flush(g);
}
export { setts };

// "Doubted": a seaside town, a cliff with a workshop barn, a market street, the workshop, a desk and a pier.
// Every place is its own group far from the others; a shot's Look names the ones it needs (`sets`), so the rest cost
// nothing to draw. Units are metres, y up; the sea lies towards -z.
import * as THREE from 'three';
import { boxUVs, canvasTexture, paint, planeUVs } from '../../engine/paint';
import { clamp01, lerp, noise1, rng } from '../../engine/util';
import { Puff, PuffSystem, Rain } from '../../engine/vfx';

const R = rng(77);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- the spots the shots use
export const STREET = V(300, 0, 0);
export const BARN = V(-300, 0, 0); // the workshop's inside
export const DESK = V(-420, 0, 0);
export const PIER = V(600, 0, 0);
export const BARN_OUT = V(-9, 0, 15); // the barn on the cliff
export const HAY = V(8.5, 0, 9.5);
export const SEA_CLIFF = -13;
export const SEA_PIER = -1.5;
export type SetName = 'cliff' | 'street' | 'barn' | 'desk' | 'pier';

function mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], parent: THREE.Object3D, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}
function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], parent: THREE.Object3D, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  boxUVs(g, w, h, d, R);
  return mesh(g, m, parent, x, y, z);
}
const flat = (color: string, roughness = 0.75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
/** a round bar from p to q */
function bar(p: THREE.Vector3, q: THREE.Vector3, r: number, m: THREE.Material, parent: THREE.Object3D) {
  const d = q.clone().sub(p);
  const o = mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m, parent);
  o.position.copy(p).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return o;
}

// ---------------------------------------------------------------- the sea: painted water, drawn from world position
export class Sea {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uT: { value: 0 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() },
        uFog: { value: new THREE.Color() }, uFogD: { value: 0.006 }, uSun: { value: V(0, 0.2, -1) }, uGlow: { value: new THREE.Color() }, uGlowK: { value: 0 },
      },
      vertexShader: /* glsl */ `varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uT; uniform vec3 uDeep, uShallow, uFoam, uFog, uSun, uGlow; uniform float uFogD, uGlowK; varying vec3 vP;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 p = vP.xz * vec2(0.16, 0.34);
          float a = n(p + vec2(uT * 0.25, uT * 0.18)) * 0.62 + n(p * 2.3 - vec2(uT * 0.3, uT * 0.12)) * 0.38;
          float dist = length(cameraPosition - vP);
          float far = smoothstep(18.0, 160.0, dist);
          vec3 c = mix(uDeep, uShallow, smoothstep(0.32, 0.68, a));
          float line = smoothstep(0.035, 0.0, abs(a - 0.66)) + 0.8 * smoothstep(0.02, 0.0, abs(a - 0.4));
          c = mix(c, uFoam, line * (1.0 - far) * 0.75);
          vec3 v = normalize(vP - cameraPosition);
          float az = dot(normalize(v.xz), normalize(uSun.xz));
          float path = pow(max(az, 0.0), 60.0) * uGlowK;
          c += uGlow * path * (0.35 + 1.1 * smoothstep(0.5, 0.72, n(vP.xz * vec2(0.5, 1.6) + uT * 0.6)));
          float f = 1.0 - exp(-uFogD * uFogD * dist * dist);
          gl_FragColor = vec4(mix(c, uFog, clamp(f, 0.0, 1.0)), 1.0);
        }`,
    });
    const g = new THREE.PlaneGeometry(1400, 1400);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
  }
}

// ---------------------------------------------------------------- the flying machine
const WOOD_L = () => paint('wood', { base: '#c08a4e', seed: 21, grime: 0 });
function clothTex(patches: boolean) {
  return canvasTexture(1024, 512, (c) => {
    c.fillStyle = '#f1e2bd';
    c.fillRect(0, 0, 1024, 512);
    const r = rng(5);
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(120,80,40,0.05)' : 'rgba(255,255,255,0.08)';
      c.fillRect(r() * 1024, r() * 512, 3 + r() * 40, 1.5);
    }
    // sewn seams along the span, and patches in the town's colours
    c.strokeStyle = 'rgba(90,60,40,0.55)';
    c.lineWidth = 4;
    c.setLineDash([16, 12]);
    for (const y of [120, 300, 420]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(1024, y);
      c.stroke();
    }
    const cols = ['#e2543a', '#f0ae34', '#2f9c98', '#7a5bb0', '#e88fa0'];
    const N = patches ? 9 : 5;
    for (let i = 0; i < N; i++) {
      const w = 90 + r() * 90;
      const h = 80 + r() * 80;
      c.save();
      c.translate(70 + (i / N) * 900 + r() * 40, 90 + r() * 320);
      c.rotate((r() - 0.5) * 0.5);
      c.setLineDash([]);
      c.fillStyle = cols[i % cols.length];
      c.fillRect(-w / 2, -h / 2, w, h);
      if (i % 3 === 1) {
        c.fillStyle = 'rgba(255,255,255,0.5)';
        for (let k = 0; k < 9; k++) {
          c.beginPath();
          c.arc(-w / 2 + 14 + (k % 3) * (w / 3), -h / 2 + 16 + Math.floor(k / 3) * (h / 3), 7, 0, 7);
          c.fill();
        }
      }
      c.setLineDash([12, 9]);
      c.lineWidth = 5;
      c.strokeStyle = '#3a2a2a';
      c.strokeRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14);
      c.restore();
    }
  });
}
/** One wing: a cambered sheet with a scalloped trailing edge, ribs and a spar. Root at x=0, reaching to +x. */
function wingGeo(span: number, chord: number) {
  const nu = 40;
  const nv = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const SC = 5;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const u = i / nu;
      const v = j / nv;
      const taper = 1 - 0.55 * u * u;
      const sc = 1 - 0.16 * Math.abs(Math.sin(u * Math.PI * SC)) * 1 + 0.02;
      const x = u * span;
      const z = -chord * 0.35 + u * u * chord * 0.35 + v * chord * taper * sc;
      const y = Math.sin(Math.PI * Math.min(1, v * 1.15)) * chord * 0.13 * (1 - 0.4 * u) + 0.1 * span * u * (1.1 - u);
      pos.push(x, y, z);
      uv.push(u, 1 - v);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      idx.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export class Wings {
  readonly root = new THREE.Group();
  readonly L = new THREE.Group();
  readonly Rt = new THREE.Group();
  constructor(span: number, chord: number, patches: boolean) {
    const cloth = new THREE.MeshStandardMaterial({ map: clothTex(patches), roughness: 0.9, side: THREE.DoubleSide });
    const wood = flat('#7a4c2a');
    const one = (g: THREE.Group, s: number) => {
      const inner = new THREE.Group();
      inner.scale.x = s;
      g.add(inner);
      mesh(wingGeo(span, chord), cloth, inner);
      const lead = (u: number) => V(u * span, 0.1 * span * u * (1.1 - u) + 0.02, -chord * 0.35 + u * u * chord * 0.35);
      for (let k = 0; k < 6; k++) bar(lead(k / 6), lead((k + 1) / 6), 0.032 * (span / 3), wood, inner);
      for (let k = 0; k <= 5; k++) {
        const u = k / 5;
        const p = lead(u);
        const len = chord * (1 - 0.55 * u * u) * 1.0;
        bar(p.clone().add(V(0, 0.0, 0)), p.clone().add(V(0, 0.0, len)), 0.018 * (span / 3), wood, inner);
      }
    };
    one(this.Rt, 1);
    one(this.L, -1);
    this.root.add(this.L, this.Rt);
  }
  /** raise both wings by a (radians); b adds to the left one only (a broken wing) */
  flap(a: number, b = 0) {
    this.Rt.rotation.z = a;
    this.L.rotation.z = -a + b;
  }
}
/** The finished machine: a wooden hull like a small boat, patched wings, a tail fan, wheels and a propeller. Nose to -z. */
export class Flyer {
  readonly root = new THREE.Group();
  readonly wings = new Wings(3.5, 1.75, true);
  readonly prop = new THREE.Group();
  readonly wheels: THREE.Object3D[] = [];
  /** where the pilot's feet go, in the machine's own space */
  readonly seat = V(0, 0.42, 0.25);
  constructor() {
    const g = this.root;
    const hullM = paint('wood', { base: '#cf5a3a', seed: 22, grime: 0 });
    hullM.side = THREE.DoubleSide;
    const hull = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const h = mesh(hull, hullM, g, 0, 1.1, 0.1);
    h.scale.set(0.56, 0.72, 1.45);
    const uv = hull.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 3);
    const rim = mesh(new THREE.TorusGeometry(1, 0.05, 8, 40), flat('#f0c050', 0.5), g, 0, 1.1, 0.1);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(0.57, 1.46, 1.3);
    const wood = flat('#7a4c2a');
    const brass = flat('#d9a441', 0.35, 0.5);
    // wings over the hull on four struts
    this.wings.root.position.set(0, 2.3, 0.0);
    g.add(this.wings.root);
    for (const s of [-1, 1]) for (const z of [-0.5, 0.75]) bar(V(s * 0.5, 1.1, z), V(s * 0.42, 2.38, z * 0.8), 0.035, wood, g);
    // the tail: a boom and a fan
    bar(V(0, 1.05, 1.3), V(0, 1.45, 3.0), 0.05, wood, g);
    const fan = new THREE.Shape();
    fan.moveTo(0, 0);
    for (let i = 0; i <= 20; i++) {
      const a = lerp(-0.62, 0.62, i / 20);
      const r = 1.5 * (1 - 0.1 * Math.abs(Math.sin((i / 20) * Math.PI * 5)));
      fan.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    }
    const fg = new THREE.ShapeGeometry(fan);
    fg.rotateX(Math.PI / 2);
    mesh(fg, new THREE.MeshStandardMaterial({ color: '#2f9c98', roughness: 0.9, side: THREE.DoubleSide }), g, 0, 1.36, 2.4).rotation.x = -0.12;
    const fin = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.95, 0.1), new THREE.Vector2(1.1, 0.9), new THREE.Vector2(0.6, 0.75)]);
    const fing = new THREE.ShapeGeometry(fin);
    fing.rotateY(-Math.PI / 2);
    mesh(fing, new THREE.MeshStandardMaterial({ color: '#f0ae34', roughness: 0.9, side: THREE.DoubleSide }), g, 0, 1.38, 2.5);
    // the propeller, on the nose
    mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.34, 14), brass, g, 0, 1.0, -1.5).rotation.x = Math.PI / 2;
    this.prop.position.set(0, 1.0, -1.72);
    g.add(this.prop);
    for (const a of [0, Math.PI]) {
      const b = new THREE.Shape();
      b.moveTo(-0.05, 0);
      b.quadraticCurveTo(-0.2, 0.5, -0.06, 0.85);
      b.quadraticCurveTo(0.1, 0.9, 0.12, 0.6);
      b.quadraticCurveTo(0.08, 0.3, 0.05, 0);
      const m = mesh(new THREE.ExtrudeGeometry(b, { depth: 0.04, bevelEnabled: false }), flat('#8a5a30'), this.prop);
      m.rotation.z = a;
    }
    mesh(new THREE.SphereGeometry(0.11, 14, 10), brass, this.prop, 0, 0, -0.03);
    // wheels
    for (const [x, z, r] of [[-0.62, -0.55, 0.36], [0.62, -0.55, 0.36], [0, 1.15, 0.22]]) {
      const w = new THREE.Group();
      w.position.set(x, r, z);
      g.add(w);
      const t = mesh(new THREE.TorusGeometry(r - 0.04, 0.045, 8, 28), flat('#3a2c30'), w);
      t.rotation.y = Math.PI / 2;
      for (let k = 0; k < 4; k++) {
        const s = mesh(new THREE.BoxGeometry(0.025, (r - 0.05) * 2, 0.03), brass, w);
        s.rotation.x = (k * Math.PI) / 4;
      }
      bar(V(x, r, z), V(x * 0.55, 0.75, z), 0.03, wood, g);
      this.wheels.push(w);
    }
  }
  update(t: number, spin: number, roll: number, flap: number) {
    this.prop.rotation.z = t * spin;
    for (const w of this.wheels) w.rotation.x = -roll;
    this.wings.flap(flap);
    this.root.updateMatrixWorld();
  }
}

// ---------------------------------------------------------------- puffs: dust, straw and spray from the kit's puff system
export function puffBurst(birth: number, at: THREE.Vector3, n: number, colour: string, o: { size?: number; dist?: number; up?: number; life?: number; fall?: number; seed?: number } = {}) {
  const r = rng(o.seed ?? 9);
  const ps: Puff[] = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const up = (o.up ?? 0.5) * (0.3 + r());
    ps.push({
      birth: birth + r() * 0.08, life: (o.life ?? 1.1) * (0.6 + 0.6 * r()), origin: at.clone().add(V((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4)),
      dir: V(Math.cos(a), up, Math.sin(a)).normalize(), dist: (o.dist ?? 1.4) * (0.4 + 0.8 * r()), expand: 0.55, rise: 0.15, buoy: -(o.fall ?? 0),
      size: (o.size ?? 0.35) * (0.5 + r()), grow: 0.16, heat0: 0, cool: 1, spin: V(r(), r(), r()), shade: 0.75 + 0.25 * r(), wind: V(0.1, 0, 0),
    });
  }
  const s = new PuffSystem(ps, colour, (o.seed ?? 9) + 1);
  s.mat.uniforms.uSunCol.value.setRGB(0.75, 0.72, 0.66);
  s.mat.uniforms.uAmb.value.setRGB(0.55, 0.55, 0.6);
  return s;
}
/** Bits thrown up and falling back: straw, splinters, drops. */
export class Bits {
  readonly mesh: THREE.InstancedMesh;
  private p: { v: THREE.Vector3; ax: THREE.Vector3; sp: number; s: THREE.Vector3 }[] = [];
  constructor(readonly birth: number, readonly at: THREE.Vector3, n: number, colour: string, size: [number, number, number], speed: number, readonly floor: number, seed: number) {
    const r = rng(seed);
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), flat(colour), n);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const h = 0.25 + 0.75 * r();
      this.p.push({ v: V(Math.cos(a) * h * 0.55, 0.7 + 0.6 * r(), Math.sin(a) * h * 0.55).multiplyScalar(speed * (0.6 + 0.5 * r())), ax: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), sp: 4 + 9 * r(), s: V(size[0] * (0.6 + r()), size[1], size[2] * (0.6 + r())) });
    }
  }
  update(t: number) {
    const a = t - this.birth;
    this.mesh.visible = a >= 0 && a < 4;
    if (!this.mesh.visible) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.p.forEach((p, i) => {
      const pos = this.at.clone().addScaledVector(p.v, a);
      pos.y -= 4.9 * a * a;
      const down = pos.y < this.floor;
      if (down) pos.y = this.floor;
      q.setFromAxisAngle(p.ax, down ? p.sp : p.sp * a);
      m.compose(pos, q, p.s);
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Gulls: two-triangle wings, white, flapping on their own circles. */
export class Gulls {
  readonly root = new THREE.Group();
  private b: { g: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; c: THREE.Vector3; rad: number; w: number; ph: number }[] = [];
  constructor(n: number, seed: number) {
    const r = rng(seed);
    const m = new THREE.MeshBasicMaterial({ color: '#fbf8f0', side: THREE.DoubleSide });
    const tip = new THREE.MeshBasicMaterial({ color: '#4a4658', side: THREE.DoubleSide });
    const tri = (pts: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.computeVertexNormals();
      return g;
    };
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), m);
      body.scale.set(0.8, 0.8, 2.6);
      g.add(body);
      const wing = (s: number) => {
        const w = new THREE.Mesh(tri([0, 0, -0.16, s * 0.75, 0.06, -0.05, 0, 0, 0.2]), m);
        w.add(new THREE.Mesh(tri([s * 0.6, 0.05, -0.08, s * 0.98, 0.02, 0.1, s * 0.55, 0.045, 0.04]), tip));
        g.add(w);
        return w;
      };
      this.root.add(g);
      this.b.push({ g, l: wing(-1), r: wing(1), c: V((r() - 0.5) * 16, r() * 4, (r() - 0.5) * 8), rad: 3 + r() * 4, w: (0.35 + r() * 0.25) * (r() < 0.5 ? -1 : 1), ph: r() * 7 });
    }
  }
  update(t: number) {
    for (const b of this.b) {
      const a = b.ph + t * b.w;
      b.g.position.set(b.c.x + Math.cos(a) * b.rad, b.c.y + 0.4 * Math.sin(t * 0.9 + b.ph), b.c.z + Math.sin(a) * b.rad * 0.5);
      b.g.rotation.y = -a + (b.w > 0 ? Math.PI : 0);
      const f = 0.55 * Math.sin(t * 7 + b.ph * 3);
      b.l.rotation.z = -f;
      b.r.rotation.z = f;
    }
  }
}

// ---------------------------------------------------------------- houses
const WALLS = ['#f2d9a8', '#e9a58c', '#a9d3cf', '#f3e6cf', '#d9b0c4', '#f0c169'];
const ROOFS = ['#b8482e', '#8a3a3a', '#3f6f86'];
/** A gable roof's prism, ridge along x. */
function prism(w: number, d: number, rise: number) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-w / 2, 0, 0);
  return g;
}
function windowTex(lit: boolean) {
  return canvasTexture(128, 160, (c) => {
    const g = c.createLinearGradient(0, 0, 128, 160);
    if (lit) {
      g.addColorStop(0, '#fff0b8');
      g.addColorStop(1, '#ffb03a');
    } else {
      g.addColorStop(0, '#8fc6d6');
      g.addColorStop(0.5, '#3f6d8c');
      g.addColorStop(1, '#2d4a6c');
    }
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 160);
    if (!lit) {
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath();
      c.moveTo(20, 0);
      c.lineTo(60, 0);
      c.lineTo(10, 160);
      c.lineTo(-30, 160);
      c.fill();
    }
    c.strokeStyle = '#fbf1dc';
    c.lineWidth = 14;
    c.strokeRect(0, 0, 128, 160);
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(64, 0);
    c.lineTo(64, 160);
    c.moveTo(0, 80);
    c.lineTo(128, 80);
    c.stroke();
  });
}

/** Cliff rock: warm uneven layers, cracks and ledges. 8 m a tile. */
function rockMat() {
  const t = canvasTexture(1024, 1024, (c) => {
    const r = rng(14);
    const cols = ['#c98e62', '#b87850', '#d8a274', '#a96a4a', '#cf9668', '#bd8058'];
    let y = 0;
    let i = 0;
    while (y < 1024) {
      const h = 34 + r() * 80;
      const ph = r() * 7;
      c.fillStyle = cols[i++ % 6];
      c.beginPath();
      c.moveTo(0, 1100);
      for (let x = 0; x <= 1024; x += 16) c.lineTo(x, y + 12 * Math.sin((x / 1024) * Math.PI * 4 + ph) + 6 * Math.sin((x / 1024) * Math.PI * 14 + ph * 2));
      c.lineTo(1024, 1100);
      c.fill();
      c.strokeStyle = 'rgba(70,34,40,0.55)';
      c.lineWidth = 4 + r() * 4;
      c.beginPath();
      for (let x = 0; x <= 1024; x += 16) c.lineTo(x, y + 12 * Math.sin((x / 1024) * Math.PI * 4 + ph) + 6 * Math.sin((x / 1024) * Math.PI * 14 + ph * 2));
      c.stroke();
      y += h;
    }
    c.lineCap = 'round';
    for (let k = 0; k < 60; k++) {
      let x = r() * 1024;
      let yy = r() * 1024;
      c.strokeStyle = r() < 0.6 ? 'rgba(60,28,38,0.5)' : 'rgba(255,220,170,0.4)';
      c.lineWidth = 2 + r() * 4;
      c.beginPath();
      c.moveTo(x, yy);
      for (let j = 0; j < 4; j++) c.lineTo((x += (r() - 0.5) * 34), (yy += 14 + r() * 26));
      c.stroke();
    }
  }, [1 / 8, 1 / 8]);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
}
/** Straw: a yellow full of stalks. */
function strawMat() {
  const t = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#e9b640';
    c.fillRect(0, 0, 512, 512);
    const r = rng(15);
    c.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
      c.strokeStyle = ['#f9dc7c', '#d2962c', '#f3c650', '#b87c22'][Math.floor(r() * 4)];
      c.lineWidth = 2 + r() * 3;
      const x = r() * 512;
      const y = r() * 512;
      const a = 1.1 + (r() - 0.5) * 1.4;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * 44, y + Math.sin(a) * 44);
      c.stroke();
    }
  }, [4, 2]);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1, emissive: '#7a4a10', emissiveIntensity: 0.35 });
}

// ---------------------------------------------------------------- papers
export function posterTex() {
  return canvasTexture(768, 1024, (c) => {
    c.fillStyle = '#f7e8c4';
    c.fillRect(0, 0, 768, 1024);
    c.strokeStyle = '#c8402e';
    c.lineWidth = 22;
    c.strokeRect(28, 28, 712, 968);
    c.lineWidth = 5;
    c.strokeRect(52, 52, 664, 920);
    c.textAlign = 'center';
    c.fillStyle = '#c8402e';
    c.font = '900 118px Inter';
    c.fillText('GRAND', 384, 190);
    c.fillStyle = '#22506a';
    c.font = '900 104px Inter';
    c.fillText('FLYING', 384, 300);
    c.fillText('CONTEST', 384, 404);
    // a little winged machine
    c.save();
    c.translate(384, 590);
    c.fillStyle = '#f0ae34';
    c.strokeStyle = '#1c1620';
    c.lineWidth = 10;
    c.lineJoin = 'round';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 18, -10);
      c.quadraticCurveTo(s * 150, -130, s * 280, -70);
      c.quadraticCurveTo(s * 220, -60, s * 205, -10);
      c.quadraticCurveTo(s * 160, -44, s * 125, 12);
      c.quadraticCurveTo(s * 80, -20, s * 18, 30);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.fillStyle = '#c8402e';
    c.beginPath();
    c.ellipse(0, 24, 52, 74, 0, 0, 7);
    c.fill();
    c.stroke();
    c.restore();
    c.fillStyle = '#22506a';
    c.font = '900 92px Inter';
    c.fillText('TODAY!', 384, 830);
    c.font = '700 44px Inter';
    c.fillText('AT THE CLIFF', 384, 906);
  });
}
function blueprintTex() {
  return canvasTexture(1024, 768, (c) => {
    c.fillStyle = '#f6ead0';
    c.fillRect(0, 0, 1024, 768);
    const r = rng(3);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(150,110,60,${0.03 + r() * 0.05})`;
      c.beginPath();
      c.arc(r() * 1024, r() * 768, 20 + r() * 90, 0, 7);
      c.fill();
    }
    c.strokeStyle = 'rgba(60,110,140,0.25)';
    c.lineWidth = 2;
    for (let x = 0; x < 1024; x += 48) c.strokeRect(x, -4, 48, 800);
    for (let y = 0; y < 768; y += 48) c.strokeRect(-4, y, 1100, 48);
    c.strokeStyle = '#24506c';
    c.lineWidth = 9;
    c.lineCap = c.lineJoin = 'round';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(512 + s * 40, 330);
      c.quadraticCurveTo(512 + s * 240, 150, 512 + s * 440, 250);
      c.quadraticCurveTo(512 + s * 370, 270, 512 + s * 340, 350);
      c.quadraticCurveTo(512 + s * 270, 300, 512 + s * 215, 390);
      c.quadraticCurveTo(512 + s * 140, 340, 512 + s * 40, 420);
      c.stroke();
      c.lineWidth = 5;
      for (const [a, b] of [[215, 390], [340, 350]]) {
        c.beginPath();
        c.moveTo(512 + s * 40, 340);
        c.lineTo(512 + s * a, b);
        c.stroke();
      }
      c.lineWidth = 9;
    }
    c.beginPath();
    c.ellipse(512, 400, 62, 130, 0, 0, 7);
    c.stroke();
    c.beginPath();
    c.moveTo(512, 530);
    c.lineTo(430, 650);
    c.lineTo(594, 650);
    c.closePath();
    c.stroke();
    c.fillStyle = '#24506c';
    c.font = '900 58px Inter';
    c.textAlign = 'center';
    c.fillText('MY FLYING MACHINE', 512, 96);
  });
}
function rejectedTex() {
  return canvasTexture(1024, 384, (c) => {
    c.clearRect(0, 0, 1024, 384);
    c.strokeStyle = c.fillStyle = '#d02a28';
    c.lineWidth = 24;
    c.beginPath();
    c.roundRect(30, 60, 964, 264, 26);
    c.stroke();
    c.font = '900 176px Inter';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('REJECTED', 512, 200, 900);
    c.globalCompositeOperation = 'destination-out';
    const r = rng(8);
    for (let i = 0; i < 900; i++) c.fillRect(r() * 1024, r() * 384, 2 + r() * 7, 2 + r() * 4);
  });
}
function sketchTex(seed: number) {
  return canvasTexture(256, 320, (c) => {
    const r = rng(seed);
    c.fillStyle = '#f6ecd2';
    c.fillRect(0, 0, 256, 320);
    c.strokeStyle = '#2f5a78';
    c.lineWidth = 6;
    c.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const y = 90 + k * 120;
      const f = 20 + r() * 40;
      c.beginPath();
      c.moveTo(30, y - f * 0.2);
      c.quadraticCurveTo(80, y - f, 128, y);
      c.quadraticCurveTo(176, y - f, 226, y - f * 0.2);
      c.stroke();
    }
    c.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(40, 260 + k * 13);
      c.lineTo(90 + r() * 120, 260 + k * 13);
      c.stroke();
    }
  });
}

/** Grass tufts: three crossed blades, instanced, thickest where the cameras stand. */
function tufts(n: number, seed: number, spot: (r: () => number) => [number, number] | null, h0: number, h1: number) {
  const r = rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  for (let b = 0; b < 7; b++) {
    const a = (b / 7) * Math.PI * 2 + r();
    const ln = 0.05 + 0.13 * r(); // mostly upright: splayed wide, a tuft read as a star from above
    const lx = Math.cos(a) * ln;
    const lz = Math.sin(a) * ln;
    const wx = -Math.sin(a) * 0.03;
    const wz = Math.cos(a) * 0.03;
    const ox = Math.cos(a) * 0.07;
    const oz = Math.sin(a) * 0.07;
    pos.push(ox - wx, 0, oz - wz, ox + wx, 0, oz + wz, ox + lx, 1 - 0.25 * r(), oz + lz);
    for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    col.push(0.3, 0.42, 0.16, 0.3, 0.42, 0.16, 0.95, 1.1, 0.55);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), n);
  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let p = spot(r);
    for (let k = 0; !p && k < 20; k++) p = spot(r);
    const s = lerp(h0, h1, r());
    q.setFromAxisAngle(V(0, 1, 0), r() * 7);
    M.compose(V(p ? p[0] : 0, p ? 0 : -50, p ? p[1] : 0), q, V(0.8 + r() * 0.5, s, 0.8 + r() * 0.5));
    m.setMatrixAt(i, M);
    m.setColorAt(i, c.setHSL(0.24 + r() * 0.06, 0.55, 0.36 + r() * 0.14));
  }
  m.frustumCulled = false;
  m.receiveShadow = true;
  m.layers.set(1); // colour only: inked, every blade would be a black line
  return m;
}

export interface World {
  sun: THREE.Mesh;
  sets: Record<SetName, THREE.Group>;
  sea: Sea;
  flyer: Flyer;
  /** the first pair of wings, strapped to his back */
  wings1: Wings;
  /** the broken wing he carries and the one on the pier */
  carried: THREE.Group;
  cover: THREE.Mesh;
  stamp: THREE.Group;
  stampMark: THREE.Mesh;
  gulls: Gulls;
  rain: Rain;
  barnLamp: THREE.PointLight;
  barnLampGlass: THREE.MeshStandardMaterial;
  pierLamp: THREE.PointLight;
  pierLampGlass: THREE.MeshStandardMaterial;
  barnWindow: THREE.MeshStandardMaterial;
  townWindows: THREE.MeshStandardMaterial;
  streetGlass: THREE.MeshStandardMaterial;
  poster: THREE.Mesh;
  toy: THREE.Group;
}

/** The cliff's outline towards the sea, z at x: a jagged edge round z = 0. */
export const edgeZ = (x: number) => -0.6 + 1.3 * noise1(x * 0.22, 4) + 0.5 * noise1(x * 0.8, 5) + Math.max(0, Math.abs(x + 4) - 16) * 0.35;

export function buildWorld(scene: THREE.Scene): World {
  const mk = (p = V(0, 0, 0)) => {
    const g = new THREE.Group();
    g.position.copy(p);
    scene.add(g);
    return g;
  };
  const sets: Record<SetName, THREE.Group> = { cliff: mk(), street: mk(STREET), barn: mk(BARN), desk: mk(DESK), pier: mk(PIER) };
  const sea = new Sea();
  scene.add(sea.mesh);
  const wood = paint('wood', { base: '#a5713f', seed: 12, grime: 0 });
  const darkWood = paint('wood', { base: '#6b4026', seed: 13, grime: 0 });
  const iron = flat('#2a2630', 0.45, 0.4);
  const brass = flat('#d9a441', 0.35, 0.5);

  // ================================================================ the cliff
  {
    const g = sets.cliff;
    const sh = new THREE.Shape();
    // shape y is -z
    sh.moveTo(-46, 70 * -1);
    for (let x = -46; x <= 30; x += 1) sh.lineTo(x, -edgeZ(x));
    sh.lineTo(30, -70);
    sh.closePath();
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 14, steps: 9, bevelEnabled: false });
    eg.rotateX(-Math.PI / 2);
    eg.translate(0, -14, 0);
    // ledges and hollows: the face pushed in and out by height
    const ep = eg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < ep.count; i++) {
      const y = ep.getY(i);
      if (y > -0.1 || ep.getZ(i) > 30) continue;
      ep.setZ(i, ep.getZ(i) - 0.9 * noise1(y * 0.9, 31) - 0.7 * noise1(ep.getX(i) * 0.7 + y, 32) + y * 0.1);
    }
    eg.computeVertexNormals();
    const rock = rockMat();
    const grass = paint('grass', { seed: 3, grime: 0, tint: '#e4f0a0' });
    mesh(eg, [grass, rock], g);
    // boulders at the cliff's foot and lip
    const bm = flat('#b98260', 0.95);
    const r = rng(6);
    for (let i = 0; i < 16; i++) {
      const x = -30 + i * 3.6 + r() * 2;
      if (Math.abs(x) < 4) continue; // clear water under the ramp
      const s = 0.9 + r() * 1.9;
      const b = mesh(new THREE.IcosahedronGeometry(s, 1), bm, g, x, SEA_CLIFF + 0.2, edgeZ(x) - 1 - r() * 3);
      b.rotation.set(r() * 3, r() * 3, 0);
      b.scale.y = 0.7;
    }
    for (const [x, s] of [[-4.6, 0.5], [5.2, 0.62], [6.1, 0.34], [-5.4, 0.3]]) {
      const b = mesh(new THREE.IcosahedronGeometry(s, 1), bm, g, x, s * 0.3, edgeZ(x) + 0.9);
      b.scale.y = 0.75;
    }
    // the ramp
    for (const s of [-1, 1]) {
      bar(V(s * 1.05, 0.05, 6), V(s * 1.05, 0.85, -1.6), 0.08, darkWood, g);
      for (let k = 0; k < 4; k++) {
        const z = 4 - k * 1.6;
        const y = lerp(0.05, 0.85, (6 - z) / 7.6);
        bar(V(s * 1.05, 0, z), V(s * 1.05, y, z), 0.07, darkWood, g);
      }
    }
    for (let k = 0; k < 19; k++) {
      const z = 5.9 - k * 0.41;
      const p = box(2.4, 0.07, 0.37, wood, g, 0, lerp(0.1, 0.92, (6 - z) / 7.6), z);
      p.rotation.x = Math.atan2(0.82, 7.6);
    }
    // bunting on two poles for the contest is on the crowd's side
    for (const x of [-3.6, 3.6]) {
      bar(V(x, 0, 3.4), V(x, 3.9, 3.4), 0.05, wood, g);
      mesh(new THREE.SphereGeometry(0.1, 12, 8), brass, g, x, 3.95, 3.4);
    }
    const cols = ['#e2543a', '#f0ae34', '#2f9c98', '#fbf1dc'];
    for (let i = 0; i < 15; i++) {
      const u = (i + 0.5) / 15;
      const y = 3.8 - 0.75 * Math.sin(Math.PI * u);
      const t = new THREE.Shape([new THREE.Vector2(-0.17, 0), new THREE.Vector2(0.17, 0), new THREE.Vector2(0, -0.38)]);
      mesh(new THREE.ShapeGeometry(t), new THREE.MeshStandardMaterial({ color: cols[i % 4], side: THREE.DoubleSide, roughness: 0.9 }), g, lerp(-3.6, 3.6, u), y, 3.4);
    }
    // the barn: red boards, a tiled roof, one window on the sea side
    const barn = new THREE.Group();
    barn.position.copy(BARN_OUT);
    g.add(barn);
    const red = paint('wood', { base: '#b5432f', seed: 17, grime: 0 });
    box(7, 4, 8, red, barn, 0, 2, 0);
    const roofM = paint('tiles', { base: '#5b6f86', seed: 9, grime: 0, rotate: true });
    const gab = new THREE.Shape([new THREE.Vector2(-3.5, 4), new THREE.Vector2(3.5, 4), new THREE.Vector2(0, 6.4)]);
    const gg = new THREE.ExtrudeGeometry(gab, { depth: 8, bevelEnabled: false });
    mesh(gg, red, barn, 0, 0, -4);
    for (const s of [-1, 1]) {
      const len = Math.hypot(3.9, 2.7);
      const sl = box(len, 0.18, 8.9, roofM, barn, s * 1.92, 5.2, 0);
      sl.rotation.z = -s * Math.atan2(2.4, 3.5);
    }
    const cream = flat('#fbf1dc');
    const wl = windowTex(true);
    const barnWindow = new THREE.MeshStandardMaterial({ map: wl, emissiveMap: wl, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4, color: '#6f8fa8' });
    const bw = mesh(new THREE.PlaneGeometry(1.5, 1.7), barnWindow, barn, 1.6, 2.2, -4.02, false);
    bw.rotation.y = Math.PI;
    for (const [w, h, x, y] of [[1.75, 0.14, 1.6, 3.1], [1.75, 0.14, 1.6, 1.3], [0.14, 1.9, 0.8, 2.2], [0.14, 1.9, 2.4, 2.2]]) box(w, h, 0.1, cream, barn, x, y, -4.05);
    for (const [x, y, w, h, rz] of [[-1.5, 1.5, 2.4, 0.14, 0.9], [-1.5, 1.5, 2.4, 0.14, -0.9], [-1.5, 0.1, 2.3, 0.16, 0], [-1.5, 2.95, 2.3, 0.16, 0], [-2.6, 1.5, 0.16, 3, 0], [-0.4, 1.5, 0.16, 3, 0]]) box(w, h, 0.1, cream, barn, x, y, -4.05).rotation.z = rz;
    (g.userData as { barnWindow?: THREE.Material }).barnWindow = barnWindow;
    // the haystack
    const straw = strawMat();
    const hs = mesh(new THREE.SphereGeometry(1.7, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), straw, g, HAY.x, 0, HAY.z);
    hs.scale.y = 1.05;
    for (let i = 0; i < 90; i++) {
      const a = r() * 7;
      const e = r() * 1.4;
      const p = V(HAY.x + Math.cos(a) * Math.cos(e) * 1.68, Math.sin(e) * 1.74, HAY.z + Math.sin(a) * Math.cos(e) * 1.68);
      const st = mesh(new THREE.BoxGeometry(0.03, 0.5, 0.03), flat(i % 2 ? '#d9a53a' : '#f2d274'), g, p.x, p.y, p.z);
      st.rotation.set(r() * 3, r() * 3, r() * 3);
    }
    // the town below, on a green shelf to the right: one mesh of walls, one of roofs, windows that light up
    const shelf = new THREE.Shape();
    shelf.moveTo(30, -60);
    for (const [x, z] of [[30, 12], [36, -14], [48, -30], [66, -38], [84, -30], [100, -8], [104, 40], [104, 60]]) shelf.lineTo(x, -z);
    const sg = new THREE.ExtrudeGeometry(shelf, { depth: 5, bevelEnabled: false });
    sg.rotateX(-Math.PI / 2);
    sg.translate(0, SEA_CLIFF + 1.6 - 5, 0);
    mesh(sg, [grass, rock], g);
    const wallsM = WALLS.map((c) => flat(c, 0.9));
    const roofsM = ROOFS.map((c) => flat(c, 0.85));
    const wt = windowTex(false);
    const wtl = windowTex(true);
    const townWindows = new THREE.MeshStandardMaterial({ map: wt, emissiveMap: wtl, emissive: '#ffffff', emissiveIntensity: 0 });
    const wPos: THREE.Matrix4[] = [];
    const y0 = SEA_CLIFF + 1.6;
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 7; j++) {
        const x = 40 + i * 7 + r() * 2.4;
        const z = -24 + j * 9 + r() * 3 + (i < 2 ? 14 : 0) + (i > 6 ? 8 : 0);
        if (z > 44 || r() < 0.08) continue;
        const w = 3.6 + r() * 1.6;
        const d = 4 + r() * 1.4;
        const h = 3 + r() * 2.6;
        const ry = r() < 0.5 ? 0 : Math.PI / 2;
        const H = new THREE.Group();
        H.position.set(x, y0, z);
        H.rotation.y = ry;
        g.add(H);
        mesh(new THREE.BoxGeometry(w, h, d), wallsM[Math.floor(r() * 6)], H, 0, h / 2, 0);
        mesh(prism(w + 0.5, d + 0.7, 1.9 + r() * 0.8), roofsM[Math.floor(r() * 3)], H, 0, h, 0);
        H.updateMatrixWorld();
        for (const [px, pz, rot] of [[-w * 0.24, -d / 2 - 0.03, Math.PI], [w * 0.24, -d / 2 - 0.03, Math.PI], [-w * 0.24, d / 2 + 0.03, 0], [w / 2 + 0.03, 0, Math.PI / 2], [-w / 2 - 0.03, 0, -Math.PI / 2]] as number[][]) {
          const m = new THREE.Matrix4().compose(V(px, h * 0.6, pz), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(0.95, 1.2, 1));
          wPos.push(H.matrixWorld.clone().multiply(m));
        }
      }
    const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), townWindows, wPos.length);
    wPos.forEach((m, i) => wins.setMatrixAt(i, m));
    g.add(wins);
    (g.userData as { townWindows?: THREE.Material }).townWindows = townWindows;
    // the lighthouse on the point
    const lh = new THREE.Group();
    lh.position.set(70, y0, -31);
    g.add(lh);
    for (let k = 0; k < 5; k++) mesh(new THREE.CylinderGeometry(2.1 - (k + 1) * 0.2, 2.1 - k * 0.2, 3, 20), flat(k % 2 ? '#fbf6ea' : '#d8452f'), lh, 0, 1.5 + k * 3, 0);
    mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 12), new THREE.MeshStandardMaterial({ color: '#ffe9a0', emissive: '#ffd060', emissiveIntensity: 0.6 }), lh, 0, 15.8, 0);
    mesh(new THREE.ConeGeometry(1.4, 1.4, 16), flat('#2f4f6a'), lh, 0, 17.3, 0);
    // hills behind, and islands out at sea
    const hill = paint('grass', { seed: 21, grime: 0, tint: '#c8f0a0' });
    for (const [x, z, sx, sy] of [[-60, 95, 60, 20], [20, 120, 80, 28], [95, 100, 60, 20], [-110, 60, 60, 16], [130, 60, 40, 14]]) {
      const o = mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), hill, g, x, SEA_CLIFF, z, false);
      o.scale.set(sx, sy + 12, sx * 0.6);
    }
    for (const [x, z, s] of [[-70, -170, 15], [60, -230, 26], [-150, -120, 18]]) {
      const o = mesh(new THREE.IcosahedronGeometry(1, 2), hill, g, x, SEA_CLIFF, z, false);
      o.scale.set(s * 1.5, s * 0.7, s);
    }
    g.add(
      tufts(9000, 31, (q) => {
        const x = -15 + q() * 27;
        const z = q() * q() * 22 - 1.2;
        if (z < edgeZ(x) + 0.15 || (Math.abs(x) < 1.35 && z < 6.2) || (Math.abs(x - BARN_OUT.x) < 3.8 && Math.abs(z - BARN_OUT.z) < 4.3) || Math.hypot(x - HAY.x, z - HAY.z) < 1.7) return null;
        return [x, z];
      }, 0.16, 0.4),
    );
    // a picket fence along the cliff, left of the ramp
    for (let i = 0; i < 9; i++) {
      const x = -12.5 + i * 0.85;
      box(0.14, 0.85, 0.06, cream, g, x, 0.42, edgeZ(x) + 1.4 + noise1(i, 3) * 0.1).rotation.z = noise1(i * 1.7, 8) * 0.12;
    }
  }

  // ================================================================ the market street, running to the sea at -z
  let poster: THREE.Mesh;
  const sgTex = windowTex(false);
  const sgLit = windowTex(true);
  const streetGlass = new THREE.MeshStandardMaterial({ map: sgTex, emissiveMap: sgLit, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.3 });
  {
    const g = sets.street;
    const r = rng(44);
    const road = new THREE.PlaneGeometry(60, 44);
    planeUVs(road, 60, 44);
    road.rotateX(-Math.PI / 2);
    mesh(road, paint('cobbles', { seed: 5, grime: 0, bump: 1.2, tint: '#f2dcc0' }), g, 0, 0, 0, false);
    const cream = flat('#fbf1dc');
    const plasters = WALLS.map((c, i) => paint('plaster', { base: c, seed: 50 + (i % 2), grime: 0.25 }));
    const tiles = ['#b8482e', '#3f6f86'].map((c) => paint('tiles', { base: c, seed: 9, grime: 0 }));
    const awn = (a: string) =>
      canvasTexture(256, 64, (c) => {
        for (let i = 0; i < 8; i++) {
          c.fillStyle = i % 2 ? '#fbf1dc' : a;
          c.fillRect(i * 32, 0, 32, 64);
        }
      });
    const awns = ['#e2543a', '#2f9c98', '#f0ae34'].map((a) => new THREE.MeshStandardMaterial({ map: awn(a), side: THREE.DoubleSide, roughness: 0.9 }));
    for (const side of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const w = 5.2;
        const z = 11 - k * 5.6;
        const h = 5.2 + ((k * 7 + (side > 0 ? 3 : 0)) % 4) * 0.7;
        const H = new THREE.Group();
        H.position.set(side * (3.9 + ((k * 5 + side) % 3) * 0.12), 0, z);
        H.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; // its front (+z) faces the street
        g.add(H);
        box(w, h, 4, plasters[(k * 2 + (side > 0 ? 1 : 0)) % 6], H, 0, h / 2, -2);
        const pr = mesh(prism(w + 0.4, 4.9, 2.1), tiles[(k + (side > 0 ? 1 : 0)) % 2], H, 0, h, -2);
        const pu = pr.geometry.attributes.uv as THREE.BufferAttribute;
        pu.needsUpdate = true;
        box(w + 0.1, 0.5, 0.16, paint('stone', { base: '#b9a58c', seed: 11, grime: 0.2 }), H, 0, 0.25, 0.02);
        const col = ['#2f6f7c', '#a83a34', '#4c7a46', '#7a4a86'][(k + (side > 0 ? 2 : 0)) % 4];
        const dx = k % 2 ? 1.3 : -1.3;
        box(1.35, 2.4, 0.12, cream, H, dx, 1.2, 0.03);
        box(1.08, 2.16, 0.14, flat(col), H, dx, 1.08, 0.06);
        mesh(new THREE.SphereGeometry(0.05, 10, 8), brass, H, dx + 0.38, 1.05, 0.16);
        const win = (x: number, y: number, ww: number, wh: number) => {
          mesh(new THREE.PlaneGeometry(ww, wh), streetGlass, H, x, y, 0.05, false);
          box(ww + 0.28, 0.1, 0.24, cream, H, x, y - wh / 2 - 0.05, 0.1);
          for (const s of [-1, 1]) box(0.34, wh, 0.07, flat(col), H, x + s * (ww / 2 + 0.2), y, 0.05);
          for (let f = 0; f < 5; f++) mesh(new THREE.SphereGeometry(0.09 + r() * 0.05, 8, 6), flat(['#e8425a', '#f7c63c', '#5a9a44'][f % 3]), H, x - ww / 2 + (f / 4) * ww, y - wh / 2 + 0.05, 0.2, false);
        };
        win(-dx, 1.55, 1.3, 1.3);
        win(-1.3, 3.9, 0.95, 1.2);
        win(1.3, 3.9, 0.95, 1.2);
        if ((k + (side > 0 ? 1 : 0)) % 2 === 0) {
          const a = new THREE.PlaneGeometry(2.3, 1.0);
          const am = mesh(a, awns[k % 3], H, -dx, 2.55, 0.46);
          am.rotation.x = -1.05;
        }
      }
    // strings of flags across the street
    const cols = ['#e2543a', '#f0ae34', '#2f9c98', '#fbf1dc', '#7a5bb0'];
    for (const z of [5, -1.5, -8])
      for (let i = 0; i < 13; i++) {
        const u = (i + 0.5) / 13;
        const t = new THREE.Shape([new THREE.Vector2(-0.18, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0, -0.42)]);
        mesh(new THREE.ShapeGeometry(t), new THREE.MeshStandardMaterial({ color: cols[(i + Math.abs(z)) % 5 | 0], side: THREE.DoubleSide }), g, lerp(-3.7, 3.7, u), 5.1 - 0.9 * Math.sin(Math.PI * u), z);
      }
    // a stall, barrels, a lamp post
    const stall = new THREE.Group();
    stall.position.set(2.6, 0, -4.5);
    g.add(stall);
    box(1.5, 0.9, 2.2, wood, stall, 0, 0.45, 0);
    for (const x of [-0.7, 0.7]) for (const z of [-1.05, 1.05]) bar(V(x, 0, z), V(x, 2.3, z), 0.04, darkWood, stall);
    const top = mesh(new THREE.PlaneGeometry(2.6, 2), awns[0], stall, 0, 2.4, 0);
    top.rotation.set(-Math.PI / 2 + 0.0, 0, Math.PI / 2);
    for (let i = 0; i < 26; i++) mesh(new THREE.SphereGeometry(0.11, 10, 8), flat(i < 13 ? '#e2543a' : '#f7a13c'), stall, -0.5 + (i % 5) * 0.24, 1.0 + (i % 3) * 0.05, (i < 13 ? -0.55 : 0.5) + Math.floor((i % 13) / 5) * 0.24, false);
    for (const [x, z] of [[-3.0, 1.6], [-3.1, 2.5], [3.1, 6.4]]) {
      mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.95, 16), wood, g, x, 0.475, z);
      for (const y of [0.2, 0.75]) mesh(new THREE.CylinderGeometry(0.355, 0.355, 0.07, 16), iron, g, x, y, z);
    }
    // the notice board with the contest poster
    const nb = new THREE.Group();
    nb.position.set(-1.9, 0, -3.2);
    nb.rotation.y = 0.35;
    g.add(nb);
    for (const x of [-0.72, 0.72]) bar(V(x, 0, 0), V(x, 2.6, 0), 0.06, darkWood, nb);
    box(1.6, 1.95, 0.08, wood, nb, 0, 1.6, 0);
    box(1.9, 0.12, 0.4, darkWood, nb, 0, 2.66, 0);
    const pg = new THREE.PlaneGeometry(1.2, 1.6, 6, 8);
    poster = mesh(pg, new THREE.MeshStandardMaterial({ map: posterTex(), side: THREE.DoubleSide, roughness: 0.95 }), nb, 0, 1.6, 0.065, false);
    for (const x of [-0.52, 0.52]) mesh(new THREE.SphereGeometry(0.035, 8, 6), flat('#c8402e'), nb, x, 2.33, 0.1);
  }

  // ================================================================ the workshop
  let cover: THREE.Mesh;
  let barnLamp: THREE.PointLight;
  let barnLampGlass: THREE.MeshStandardMaterial;
  const toy = new THREE.Group();
  {
    const g = sets.barn;
    const planks = paint('wood', { base: '#9a5a34', seed: 19, grime: 0 });
    const floor = new THREE.PlaneGeometry(12, 13);
    planeUVs(floor, 12, 13);
    floor.rotateX(-Math.PI / 2);
    mesh(floor, paint('wood', { base: '#b07a48', seed: 20, grime: 0, rotate: true }), g, 0, 0, 0, false);
    box(12, 6, 0.3, planks, g, 0, 3, -5);
    box(0.3, 6, 13, planks, g, -5.6, 3, 0);
    box(0.3, 6, 13, planks, g, 5.6, 3, 0);
    box(12, 6, 0.3, planks, g, 0, 3, 6.4);
    const ceil = box(12, 0.2, 13, darkWood, g, 0, 5.6, 0);
    ceil.castShadow = false;
    for (const z of [-3, 0, 3]) box(12, 0.32, 0.32, darkWood, g, 0, 4.7, z);
    for (const x of [-5.3, -1.9, 1.9, 5.3]) box(0.28, 5.6, 0.28, darkWood, g, x, 2.8, -4.75);
    // the window with the moon in it, over the bench
    const night = canvasTexture(256, 256, (c) => {
      const gr = c.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#16246e');
      gr.addColorStop(1, '#4a63c8');
      c.fillStyle = gr;
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#fff6d8';
      c.beginPath();
      c.arc(170, 80, 34, 0, 7);
      c.fill();
      const r = rng(2);
      for (let i = 0; i < 30; i++) c.fillRect(r() * 256, r() * 180, 3, 3);
    });
    mesh(new THREE.PlaneGeometry(1.9, 1.7), new THREE.MeshBasicMaterial({ map: night }), g, 0, 2.75, -4.83, false);
    const cream = flat('#d8c4a0');
    for (const [w, h, x, y] of [[2.15, 0.14, 0, 3.65], [2.15, 0.14, 0, 1.85], [0.14, 1.9, -1.0, 2.75], [0.14, 1.9, 1.0, 2.75], [0.08, 1.8, 0, 2.75], [2, 0.08, 0, 2.75]]) box(w, h, 0.12, cream, g, x, y, -4.78);
    // the bench: tools, jars, the lamp
    box(4.6, 0.14, 1.1, wood, g, 0, 0.98, -4.1);
    for (const x of [-2.1, 2.1]) for (const z of [-4.5, -3.7]) box(0.14, 0.95, 0.14, darkWood, g, x, 0.47, z);
    const jar = ['#c8402e', '#2f9c98', '#f0ae34', '#7a5bb0'];
    for (let i = 0; i < 6; i++) mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 12), flat(jar[i % 4], 0.4), g, -2.0 + i * 0.22, 1.17, -4.45);
    for (let i = 0; i < 4; i++) box(0.5, 0.07, 0.34, flat(['#7a2f3a', '#24506c', '#4c7a46', '#c08a4e'][i]), g, 1.7, 1.09 + i * 0.07, -4.2).rotation.y = i * 0.3;
    barnLampGlass = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffb850', emissiveIntensity: 2.6 });
    mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.3, 12), barnLampGlass, g, 1.05, 1.3, -4.0, false);
    mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.1, 12), brass, g, 1.05, 1.1, -4.0);
    mesh(new THREE.ConeGeometry(0.17, 0.14, 12), brass, g, 1.05, 1.52, -4.0);
    barnLamp = new THREE.PointLight('#ffb866', 9, 0, 1.6);
    barnLamp.position.set(1.0, 2.0, -3.2);
    g.add(barnLamp);
    const l2 = new THREE.PointLight('#ffb070', 34, 0, 1.5);
    l2.position.set(-1.6, 5.1, 5.2);
    g.add(l2);
    // drawings of wings all over the back wall, and a rack of spare ribs
    const r = rng(91);
    for (let i = 0; i < 12; i++) {
      const left = i < 6;
      const x = (left ? -4.5 : 2.3) + (i % 3) * 0.95;
      const y = 2.35 + Math.floor((i % 6) / 3) * 1.15;
      const p = mesh(new THREE.PlaneGeometry(0.72, 0.9), new THREE.MeshStandardMaterial({ map: sketchTex(60 + i), roughness: 1 }), g, x, y, -4.8 + 0.01 * (i % 3), false);
      p.rotation.z = (r() - 0.5) * 0.22;
    }
    for (let i = 0; i < 5; i++) bar(V(-5.3, 0, -1 + i * 0.35), V(-5.35, 3.2, -1.2 + i * 0.35), 0.045, wood, g);
    // the toy: a small model on the bench
    const tw = new Wings(0.42, 0.24, false);
    tw.flap(0.15);
    toy.add(tw.root);
    mesh(new THREE.SphereGeometry(0.07, 12, 8), flat('#cf5a3a'), toy).scale.z = 2;
    toy.position.set(0.1, 1.2, -3.85);
    g.add(toy);
    // the covered machine: a sheet over something wide
    const n = 60;
    const cg = new THREE.PlaneGeometry(8.8, 4.6, n, 40);
    cg.rotateX(-Math.PI / 2);
    const cp = cg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i);
      const z = cp.getZ(i);
      const hull = 1.7 * Math.exp(-(x * x) / 0.9 - (z * z) / 2.6);
      const wing = 2.85 * clamp01(1.5 - Math.abs(x) / 2.9) * Math.exp(-(z * z * z * z) / 1.6);
      const fold = 0.06 * Math.sin(x * 7 + z * 2) + 0.05 * Math.sin(z * 9 + x * 3);
      cp.setY(i, Math.max(0.02, Math.max(hull, wing) + fold));
    }
    cg.computeVertexNormals();
    cover = mesh(cg, new THREE.MeshStandardMaterial({ map: canvasTexture(64, 64, (c) => {
      c.fillStyle = '#3f9aa8';
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = '#5fb8c0';
      c.fillRect(0, 0, 32, 64);
    }, [10, 7]), roughness: 1, side: THREE.DoubleSide }), g, 0.2, 0, 2.4);
  }

  // ================================================================ the desk: a drawing and a stamp, close up
  const stamp = new THREE.Group();
  let stampMark: THREE.Mesh;
  {
    const g = sets.desk;
    box(5, 0.2, 4, paint('wood', { base: '#7a3f28', seed: 23, grime: 0 }), g, 0, -0.1, 0);
    const pad = mesh(new THREE.PlaneGeometry(2.6, 2.0), flat('#2f6a58', 0.8), g, 0, 0.004, 0, false);
    pad.rotation.x = -Math.PI / 2;
    const pp = mesh(new THREE.PlaneGeometry(1.5, 1.125), new THREE.MeshStandardMaterial({ map: blueprintTex(), roughness: 1 }), g, 0, 0.012, 0, false);
    pp.rotation.set(-Math.PI / 2, 0, 0.06);
    stampMark = mesh(new THREE.PlaneGeometry(1.15, 0.43), new THREE.MeshStandardMaterial({ map: rejectedTex(), transparent: true, roughness: 1, depthWrite: false }), g, 0.0, 0.02, 0.05, false);
    stampMark.rotation.set(-Math.PI / 2, 0, 0.24);
    stampMark.layers.set(1);
    box(1.18, 0.16, 0.46, flat('#7a4c2a'), stamp, 0, 0.09, 0);
    mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.34, 16), flat('#7a4c2a'), stamp, 0, 0.32, 0);
    mesh(new THREE.SphereGeometry(0.15, 20, 14), flat('#c8402e', 0.35), stamp, 0, 0.56, 0);
    stamp.rotation.y = 0.24;
    g.add(stamp);
    // an ink pot and other people's papers
    mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.2, 14), flat('#22304c', 0.3), g, -1.0, 0.1, -0.7);
    for (let i = 0; i < 3; i++) box(0.8, 0.02, 1.0, flat('#efe2c4'), g, 1.25, 0.02 + i * 0.02, -0.55).rotation.y = 0.2 + i * 0.13;
    box(5, 3, 0.2, paint('wood', { base: '#5a3040', seed: 24, grime: 0 }), g, 0, 1.4, -2.2);
  }

  // ================================================================ the pier in the rain
  let pierLamp: THREE.PointLight;
  let pierLampGlass: THREE.MeshStandardMaterial;
  {
    const g = sets.pier;
    for (let k = 0; k < 40; k++) box(2.8, 0.09, 0.4, wood, g, noise1(k, 2) * 0.05, 0, 9 - k * 0.44).rotation.y = noise1(k, 6) * 0.015;
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) {
      const z = 8 - k * 3.2;
      mesh(new THREE.CylinderGeometry(0.13, 0.15, 4, 12), darkWood, g, s * 1.42, -1.25, z);
      const c = mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 14), flat('#d8c08a'), g, s * 1.42, 0.45, z);
      c.rotation.x = Math.PI / 2;
    }
    const L = V(-1.25, 0, -4.8);
    bar(L, L.clone().add(V(0, 2.9, 0)), 0.06, iron, g);
    bar(L.clone().add(V(0, 2.85, 0)), L.clone().add(V(0.55, 2.85, 0)), 0.035, iron, g);
    pierLampGlass = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffb850', emissiveIntensity: 1.5 });
    mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.32, 8), pierLampGlass, g, L.x + 0.55, 2.6, L.z, false);
    mesh(new THREE.ConeGeometry(0.19, 0.16, 8), iron, g, L.x + 0.55, 2.83, L.z);
    pierLamp = new THREE.PointLight('#ffb866', 9, 0, 1.8);
    pierLamp.position.set(L.x + 0.6, 2.4, L.z + 0.3);
    g.add(pierLamp);
    box(0.7, 0.5, 0.5, wood, g, 0.95, 0.3, -5.6).rotation.y = 0.3;
    // the harbour's lights far off
    for (let i = 0; i < 9; i++) mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd890' }), g, -28 + i * 6.4 + noise1(i, 4) * 2, 1.2 + noise1(i, 9), -62, false);
    const land = mesh(new THREE.SphereGeometry(1, 28, 10, 0, 7, 0, Math.PI / 2), flat('#2c3a66', 1), g, 0, -3, -76, false);
    land.scale.set(48, 9, 8);
  }

  // ================================================================ things that move between places
  const flyer = new Flyer();
  scene.add(flyer.root);
  const wings1 = new Wings(1.35, 0.72, false);
  scene.add(wings1.root);
  const carried = new THREE.Group();
  {
    const w = new Wings(1.15, 0.6, false);
    w.L.visible = false;
    carried.add(w.root);
    scene.add(carried);
  }
  const gulls = new Gulls(7, 12);
  scene.add(gulls.root);
  const rain = new Rain(1500, 5);
  scene.add(rain.mesh);
  const sun = new THREE.Mesh(
    new THREE.PlaneGeometry(190, 190),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(512, 512, (c) => {
        const gr = c.createRadialGradient(256, 256, 0, 256, 256, 256);
        gr.addColorStop(0, 'rgba(255,250,225,1)');
        gr.addColorStop(0.17, 'rgba(255,246,205,1)');
        gr.addColorStop(0.19, 'rgba(255,214,130,0.55)');
        gr.addColorStop(0.5, 'rgba(255,180,100,0.18)');
        gr.addColorStop(1, 'rgba(255,170,90,0)');
        c.fillStyle = gr;
        c.fillRect(0, 0, 512, 512);
      }),
      transparent: true, depthWrite: false, fog: false,
    }),
  );
  sun.layers.set(1);
  sun.frustumCulled = false;
  scene.add(sun);
  const ud = sets.cliff.userData as { barnWindow: THREE.MeshStandardMaterial; townWindows: THREE.MeshStandardMaterial };
  return { sun, sets, sea, flyer, wings1, carried, cover, stamp, stampMark, gulls, rain, barnLamp, barnLampGlass, pierLamp, pierLampGlass, barnWindow: ud.barnWindow, townWindows: ud.townWindows, streetGlass, poster, toy };
}

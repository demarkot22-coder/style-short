// The lava. One body = one surface: a steep, pillowy front face that follows an outline on the ground, curling over into
// a top that runs back to a spine. The crust is dark plates cut from the cell texture; the seams between them open with
// heat, so the same mesh is a glowing river, a slow crusted front, or a cold black wall. Everything is a function of the
// state it's given, never of the last frame.
import * as THREE from 'three';
import { cellTexture, noise3 } from './build';
import { clamp01, lerp, smoothstep } from '../../engine/util';

const lavaVert = /* glsl */ `
  attribute float aHeat; attribute float aCool; attribute float aFace; attribute vec2 aUv;
  varying float vHeat; varying float vCool; varying float vFace; varying vec2 vUvF; varying vec2 vUvT; varying vec3 vN; varying vec3 vW;
  #include <fog_pars_vertex>
  void main() {
    vHeat = aHeat; vCool = aCool; vFace = aFace; vUvF = aUv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz; vUvT = w.xz;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const lavaFrag = /* glsl */ `
  uniform sampler2D uCells; uniform float uScale; uniform float uGlow; uniform vec2 uFlowTop; uniform float uFlowFace;
  uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uCrustA; uniform vec3 uCrustB;
  uniform float uTime; uniform float uWet;
  varying float vHeat; varying float vCool; varying float vFace; varying vec2 vUvF; varying vec2 vUvT; varying vec3 vN; varying vec3 vW;
  #include <fog_pars_fragment>
  void main() {
    vec4 cT = texture2D(uCells, vUvT * uScale - uFlowTop);
    vec4 cF = texture2D(uCells, vUvF * uScale + vec2(0.0, uFlowFace));
    vec4 c = mix(cT, cF, vFace);
    vec3 n = normalize(vN);
    float hot = clamp(vHeat + (c.b - 0.5) * 0.45, 0.0, 1.1) * (1.0 - vCool);
    // how far from the seam the melt reaches: a hairline when cool, most of the plate when hot
    float w = mix(-0.05, 0.66, pow(hot, 2.1));
    float e = c.r;
    float aa = max(fwidth(e), 0.012);
    float m = 1.0 - smoothstep(w - aa, w + aa, e);
    // the melt: red at the plate's edge, orange, then yellow in the middle of the seam, in soft bands like a cartoon
    float d = clamp((w - e) / max(w, 0.05), 0.0, 1.0) * (0.55 + 0.6 * hot) + 0.12 * (c.a - 0.4);
    d += 0.05 * sin(uTime * 2.1 + c.g * 30.0 + vW.x * 0.6);
    vec3 melt = mix(vec3(0.50, 0.022, 0.010), vec3(1.05, 0.12, 0.010), smoothstep(0.02, 0.2, d));
    melt = mix(melt, vec3(1.45, 0.36, 0.018), smoothstep(0.24, 0.40, d));
    melt = mix(melt, vec3(1.75, 0.78, 0.055), smoothstep(0.58, 0.74, d));
    melt = mix(melt, vec3(1.95, 1.30, 0.30), smoothstep(0.92, 1.04, d));
    // the crust: flat-lit plates, each its own tone, a darker lip where it meets the melt
    float ndl = dot(n, uSun);
    float band = 0.34 + 0.36 * smoothstep(-0.05, 0.05, ndl) + 0.3 * smoothstep(0.45, 0.55, ndl);
    vec3 crust = mix(uCrustA, uCrustB, c.g);
    vec3 cold = mix(vec3(0.030, 0.027, 0.036), vec3(0.092, 0.080, 0.098), c.g);
    crust = mix(crust, cold, vCool);
    crust *= uAmb * (0.65 + 0.35 * n.y) + uSunCol * band;
    float lip = 1.0 - smoothstep(0.0, 0.16, e - max(w, 0.0));
    crust *= 1.0 - 0.55 * lip;
    float fine = 1.0 - smoothstep(0.03, 0.12, c.a);
    crust *= 1.0 - 0.28 * fine;
    // heat on the plates next to the melt, and light thrown up from the hot creases
    crust += vec3(0.85, 0.13, 0.02) * uGlow * hot * (0.10 + 0.34 * lip) * (1.0 - vCool);
    // wet and cold: a sheen along the tops of the pillows
    float sheen = smoothstep(0.62, 0.9, n.y * 0.6 + ndl * 0.55 + (c.b - 0.5) * 0.5);
    vec3 slate = vec3(0.62, 0.72, 1.0) * dot(uSunCol * 0.16 + uAmb * 0.10, vec3(0.3, 0.5, 0.2));
    crust += vCool * uWet * sheen * slate;
    crust = mix(crust, vec3(0.80, 0.90, 1.25) * dot(crust, vec3(0.3, 0.5, 0.2)), 0.7 * vCool);
    vec3 col = mix(crust, melt * uGlow, m * (1.0 - vCool * 0.4));
    gl_FragColor = vec4(col, 1.0);
    #include <fog_fragment>
  }`;

/** What the light does to the lava, set per look (film.ts). */
export function lavaMaterial(scale = 0.16) {
  const m = new THREE.ShaderMaterial({
    vertexShader: lavaVert,
    fragmentShader: lavaFrag,
    fog: true,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uCells: { value: null },
        uScale: { value: scale },
        uGlow: { value: 1 },
        uFlowTop: { value: new THREE.Vector2() },
        uFlowFace: { value: 0 },
        uSun: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },
        uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
        uAmb: { value: new THREE.Color(0.5, 0.5, 0.6) },
        uCrustA: { value: new THREE.Color(0.055, 0.026, 0.036) },
        uCrustB: { value: new THREE.Color(0.15, 0.07, 0.08) },
        uTime: { value: 0 },
        uWet: { value: 1 },
      },
    ]),
  });
  m.uniforms.uCells.value = cellTexture(); // after merge: merge clones textures
  return m;
}

export interface LavaState {
  t: number; // film time, for the shimmer
  flow: number; // metres the lava has crept since the shot began
  H: (s: number, x: number, z: number) => number; // height of the front's rim along the outline
  back: number | ((s: number, x: number, z: number) => number); // how much higher the lava stands at the spine
  lift?: (x: number, z: number) => number; // ground rising under it
  tuck?: number; // its back edge folds down to this height, to meet what lies behind it
  heat: number; // 0..1, the crust's openness
  cool: (s: number, x: number, y: number, z: number, k: number) => number; // 0 molten .. 1 cold black stone
  outline: [number, number][]; // control points on the ground, from the back on the left, round the nose, to the back on the right
  spine: (x: number, z: number) => [number, number]; // where the top runs to from a rim point
  swell?: number; // pushes the lumps out (a surge)
}

export class LavaBody {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private pos: THREE.BufferAttribute;
  private heat: THREE.BufferAttribute;
  private cool: THREE.BufferAttribute;
  private uvs: THREE.BufferAttribute;
  constructor(readonly Ns = 150, readonly Nk = 44, readonly o: { R: number; amp: number; freq: number; mat?: THREE.ShaderMaterial; faceK?: number } = { R: 3, amp: 1, freq: 0.34 }) {
    const n = (Ns + 1) * (Nk + 1);
    const g = new THREE.BufferGeometry();
    const mk = (k: number) => {
      const a = new THREE.BufferAttribute(new Float32Array(n * k), k);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.pos = mk(3);
    this.heat = mk(1);
    this.cool = mk(1);
    this.uvs = mk(2);
    const face = mk(1);
    const kf = this.faceK;
    for (let i = 0; i <= Ns; i++) for (let j = 0; j <= Nk; j++) face.setX(i * (Nk + 1) + j, 1 - smoothstep(kf * 0.82, kf * 1.08, j / Nk));
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', mk(3));
    g.setAttribute('aHeat', this.heat);
    g.setAttribute('aCool', this.cool);
    g.setAttribute('aUv', this.uvs);
    g.setAttribute('aFace', face);
    const idx: number[] = [];
    for (let i = 0; i < Ns; i++)
      for (let j = 0; j < Nk; j++) {
        const a = i * (Nk + 1) + j;
        const b = a + Nk + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    g.setIndex(idx);
    this.mat = o.mat ?? lavaMaterial();
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  get faceK() {
    return this.o.faceK ?? 0.62;
  }

  update(S: LavaState) {
    const { Ns, Nk } = this;
    const { R, amp, freq } = this.o;
    const curve = new THREE.CatmullRomCurve3(S.outline.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const len = curve.getLength();
    const P = new THREE.Vector3();
    const T = new THREE.Vector3();
    const kf = this.faceK;
    const sw = 1 + (S.swell ?? 0);
    for (let i = 0; i <= Ns; i++) {
      const s = i / Ns;
      curve.getPointAt(s, P);
      curve.getTangentAt(s, T);
      // outward is to the left of travel when walking from the back left round the nose to the back right (seen from above, +z is down)
      const nx = -T.z;
      const nz = T.x;
      const out = 1;
      const H = S.H(s, P.x, P.z);
      const [cx, cz] = S.spine(P.x, P.z);
      const r = Math.min(R, H * 0.9);
      const back = typeof S.back === 'function' ? S.back(s, P.x, P.z) : S.back;
      for (let j = 0; j <= Nk; j++) {
        const k = j / Nk;
        let x: number;
        let y: number;
        let z: number;
        let v: number;
        let on = 1; // how much a lump pushes out along the ground normal (1 on the face, 0 on top)
        if (k <= kf) {
          const a = (k / kf) * (Math.PI / 2);
          const o = r * Math.pow(Math.max(0, Math.cos(a)), 2 / 3.0);
          y = H * Math.pow(Math.sin(a), 2 / 2.4);
          x = P.x - nx * out * (r - o);
          z = P.z - nz * out * (r - o);
          v = (k / kf) * (H + r * 0.6);
          on = Math.cos(a * 0.9);
        } else {
          const u = (k - kf) / (1 - kf);
          const rx = P.x - nx * out * r;
          const rz = P.z - nz * out * r;
          x = lerp(rx, cx, u);
          z = lerp(rz, cz, u);
          y = H + back * (1 - Math.pow(1 - u, 2));
          if (S.tuck !== undefined) y = lerp(y, S.tuck, smoothstep(0.82, 1, u));
          v = H + r * 0.6 + u * Math.hypot(cx - rx, cz - rz);
          on = 0;
        }
        if (S.lift) y += S.lift(x, z) * Math.min(1, k / kf);
        const cool = clamp01(S.cool(s, x, y, z, k));
        // pillows: rounded lumps with sharp creases between them, creeping out and down with the flow
        const f = S.flow * (1 - cool);
        const q1 = noise3(x * freq + 7.3, (y + f * 0.9) * freq * 1.15, z * freq - f * freq * 0.7);
        const q2 = noise3(x * freq * 2.3 + 1.7, (y + f * 1.1) * freq * 2.3, z * freq * 2.3 + 9.1 - f * freq);
        const b1 = Math.pow(Math.abs(q1 * 2 - 1), 0.62);
        const b2 = Math.pow(Math.abs(q2 * 2 - 1), 0.7);
        let lump = b1 * 0.78 + b2 * 0.3;
        if (cool > 0) {
          // set stone: blockier, taller than wide, like cooled columns
          const c1 = Math.pow(Math.abs(noise3(x * 0.62 + 3.1, y * 0.3 + 5.2, z * 0.62) * 2 - 1), 0.5);
          const c2 = Math.pow(Math.abs(noise3(x * 1.7, y * 1.1, z * 1.7 + 4.4) * 2 - 1), 0.6);
          lump = lerp(lump, c1 * 0.85 + c2 * 0.32, cool);
        }
        const d = (lump - 0.32) * amp * sw * Math.min(1, H / 3) * (k < 0.03 ? 0.4 : 1);
        x += nx * out * d * on;
        z += nz * out * d * on;
        y += d * (1 - on) * 0.62 + (k > 0.02 ? d * 0.12 : 0);
        const id = i * (Nk + 1) + j;
        this.pos.setXYZ(id, x, Math.max(-1.4, y), z);
        const crease = clamp01(1 - lump * 1.05);
        const foot = 1 - smoothstep(0.0, 0.14, k);
        const h = S.heat * (0.42 + 0.95 * Math.pow(crease, 1.3)) + 0.2 * foot * S.heat;
        this.heat.setX(id, clamp01(h));
        this.cool.setX(id, cool);
        this.uvs.setXY(id, s * len, v);
      }
    }
    const g = this.mesh.geometry;
    this.pos.needsUpdate = this.heat.needsUpdate = this.cool.needsUpdate = this.uvs.needsUpdate = true;
    g.computeVertexNormals();
    const u = this.mat.uniforms;
    if (!u.uTime) return; // wax: its colours don't flow
    u.uTime.value = S.t;
    u.uFlowTop.value.set(0, S.flow * u.uScale.value);
    u.uFlowFace.value = S.flow * u.uScale.value * 0.9;
  }
}

/** A lava river: a ribbon along a path, hot in the middle, crusting at its banks. */
export class LavaRibbon {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  constructor(path: THREE.Vector3[], width: (u: number) => number, heat: number, scale = 0.12, seg = 90, across = 8, bulge = 0.8) {
    const c = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const len = c.getLength();
    const pos: number[] = [];
    const uv: number[] = [];
    const ht: number[] = [];
    const idx: number[] = [];
    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      c.getPointAt(u, p);
      c.getTangentAt(u, T);
      const l = Math.hypot(T.x, T.z) || 1;
      const sx = -T.z / l;
      const sz = T.x / l;
      const w = width(u);
      for (let j = 0; j <= across; j++) {
        const v = (j / across) * 2 - 1;
        const wob = 1 + 0.12 * (noise3(u * 14, v * 2, 3.3) - 0.5);
        pos.push(p.x + sx * v * w * wob, p.y + bulge * Math.sqrt(Math.max(0, 1 - v * v)) - 0.25, p.z + sz * v * w * wob);
        uv.push(v * w, u * len);
        ht.push(heat * (1 - 0.65 * Math.pow(Math.abs(v), 3)));
        if (i < seg && j < across) {
          const a = i * (across + 1) + j;
          const b = a + across + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    const n = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aHeat', new THREE.Float32BufferAttribute(ht, 1));
    g.setAttribute('aCool', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mat = lavaMaterial(scale);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
  }
  /** metres the melt has run */
  update(t: number, flow: number) {
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uFlowFace.value = -flow * this.mat.uniforms.uScale.value;
  }
}

// Steam, ash, smoke, fire and water. One sprite system does every cloud: painted puffs lit from above in two tones,
// that grow, turn and are eaten away from their edges as they age (a cartoon dissolve, not a fade). Pure functions of t.
import * as THREE from 'three';
import { cellTexture, V } from './build';
import { canvasTexture } from '../../engine/paint';
import { clamp01, hash1, lerp, rng } from '../../engine/util';

let atlas: THREE.DataTexture | null = null;
/** Four puffs side by side. RG: which way the lump faces, B: its height, A: density (its slope is what the dissolve eats). */
function puffAtlas() {
  if (atlas) return atlas;
  const N = 384;
  const W = N * 4;
  const data = new Uint8Array(W * N * 4);
  for (let k = 0; k < 4; k++) {
    const r = rng(300 + k);
    const balls: [number, number, number][] = [[0.5, 0.5, 0.3]];
    for (let i = 0; i < 15; i++) {
      const a = r() * 6.283;
      const d = 0.13 + r() * 0.16;
      balls.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d * 0.92, 0.1 + r() * 0.1]);
    }
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5) / N;
        const v = 1 - (y + 0.5) / N; // v up
        let H = 0;
        let nx = 0;
        let ny = 0;
        let den = 0;
        let hit = 0;
        // four looks a texel, spread a little past it: where one lump meets the next is a clean line, not a staircase
        for (let s = 0; s < 4; s++) {
          const su = u + (s & 1 ? 0.4 : -0.4) / N;
          const sv = v + (s & 2 ? 0.4 : -0.4) / N;
          let h = -1;
          let mx = 0;
          let my = 0;
          let md = 0;
          for (const [bx, by, br] of balls) {
            const dx = (su - bx) / br;
            const dy = (sv - by) / br;
            const q = 1 - dx * dx - dy * dy;
            if (q > 0) {
              const z = Math.sqrt(q) * br;
              if (z > h) {
                h = z;
                mx = dx;
                my = dy;
              }
              md = Math.max(md, q);
            }
          }
          if (h < 0) continue;
          hit++;
          H += h;
          nx += mx;
          ny += my;
          den += Math.pow(md, 0.55) / 4;
        }
        const h = hit ? H / hit : -1;
        if (hit) {
          nx /= hit;
          ny /= hit;
        }
        const id = ((N - 1 - y) * W + k * N + x) * 4;
        // which way the lump faces (its own, leaning towards the whole puff's), and how deep it sits
        const gx = (u - 0.5) * 1.9;
        const gy = (v - 0.5) * 1.9;
        data[id] = clamp01(0.5 + 0.5 * (nx * 0.55 + gx * 0.6)) * 255;
        data[id + 1] = clamp01(0.5 + 0.5 * (ny * 0.55 + gy * 0.6)) * 255;
        data[id + 2] = clamp01(h / 0.3) * 255;
        data[id + 3] = clamp01(den) * 255;
      }
  }
  atlas = new THREE.DataTexture(data, W, N, THREE.RGBAFormat);
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}

export interface PuffAt {
  p: THREE.Vector3;
  size: number;
  age: number; // 0..1 of its life: how far it's eaten away
  heat?: number; // 0..1: fire
  shade?: number; // 0.6..1.2
  rot?: number;
  alpha?: number;
}

export class Clouds {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  constructor(readonly max: number) {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // centre, size
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // age, heat, shade, rot
    this.a.setUsage(THREE.DynamicDrawUsage);
    this.b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a);
    g.setAttribute('iB', this.b);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uAtlas: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.05, 600) }, uSoftZ: { value: 0.5 }, uLit: { value: new THREE.Color('#ffffff') }, uDark: { value: new THREE.Color('#9fb0d8') }, uUnder: { value: new THREE.Color(0, 0, 0) }, uSoft: { value: 0.16 }, uOpacity: { value: 1 } },
      ]),
      vertexShader: /* glsl */ `
        attribute vec4 iA; attribute vec4 iB; varying vec2 vUv; varying vec4 vB; varying float vK; varying float vZ; varying float vS;
        #include <fog_pars_vertex>
        void main() {
          vB = iB; vS = iA.w;
          float s = sin(iB.w), c = cos(iB.w);
          vec2 q = position.xy; vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          vK = floor(fract(iB.w * 3.7 + iB.z * 5.1) * 4.0);
          vUv = uv;
          vec4 mvPosition = viewMatrix * vec4(iA.xyz, 1.0);
          mvPosition.xy += r * iA.w; vZ = -mvPosition.z;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas; uniform vec3 uLit; uniform vec3 uDark; uniform vec3 uUnder; uniform float uSoft; uniform float uOpacity;
        uniform sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNF; uniform float uSoftZ;
        varying vec2 vUv; varying vec4 vB; varying float vK; varying float vZ; varying float vS;
        #include <fog_pars_fragment>
        vec3 fire(float h) {
          vec3 c = mix(vec3(0.10, 0.03, 0.03), vec3(0.95, 0.12, 0.02), smoothstep(0.05, 0.3, h));
          c = mix(c, vec3(1.7, 0.5, 0.05), smoothstep(0.3, 0.58, h));
          c = mix(c, vec3(2.2, 1.5, 0.35), smoothstep(0.58, 0.85, h));
          return mix(c, vec3(2.6, 2.3, 1.4), smoothstep(0.88, 1.0, h));
        }
        void main() {
          vec4 t = texture2D(uAtlas, vec2((vUv.x * 0.98 + 0.01 + vK) * 0.25, vUv.y));
          float th = mix(0.05, 0.98, vB.x * vB.x);
          float a = smoothstep(th, th + uSoft, t.a) * uOpacity;
          if (a < 0.01) discard;
          // the picture it's drawn over has no depth buffer: cut by the scene's depth, softly, so no puff ends in a hard line
          float zd = texture2D(tDepth, gl_FragCoord.xy * uRes).x * 2.0 - 1.0;
          float zs = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - zd * (uNF.y - uNF.x));
          float bulge = vS * 0.3 * t.a;
          a *= smoothstep(0.0, uSoftZ + vS * 0.12, zs - vZ + bulge);
          a *= smoothstep(0.15, 0.9, vZ);
          if (a < 0.01) discard;
          float cs = cos(vB.w), sn = sin(vB.w);
          vec2 nn = (t.rg * 2.0 - 1.0);
          nn = vec2(nn.x * cs - nn.y * sn, nn.x * sn + nn.y * cs);
          float lit = 0.5 + 0.5 * (nn.y * 0.95 - nn.x * 0.35) + 0.10 * (t.b - 0.5);
          float band = smoothstep(0.34, 0.50, lit) * 0.6 + smoothstep(0.62, 0.74, lit) * 0.4;
          vec3 col = mix(uDark, uLit, band) * vB.z;
          col += uUnder * (1.0 - smoothstep(0.08, 0.5, lit)) * vB.z;
          float h = vB.y * (0.62 + 0.55 * lit);
          col = mix(col, fire(h), smoothstep(0.08, 0.3, vB.y));
          gl_FragColor = vec4(col, a);
          #include <fog_fragment>
        }`,
    });
    this.mat.uniforms.uAtlas.value = puffAtlas();
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  /** The scene's depth, from the core (its ink pass draws it first). */
  depth(tex: THREE.Texture, w: number, h: number) {
    this.mat.uniforms.tDepth.value = tex;
    this.mat.uniforms.uRes.value.set(1 / w, 1 / h);
  }
  /** Place the puffs for this frame, far ones first. */
  set(list: PuffAt[], eye: THREE.Vector3) {
    const l = list.filter((p) => p.age < 1 && p.size > 0.001).slice(0, this.max);
    l.sort((p, q) => q.p.distanceToSquared(eye) - p.p.distanceToSquared(eye));
    l.forEach((p, i) => {
      this.a.setXYZW(i, p.p.x, p.p.y, p.p.z, p.size);
      this.b.setXYZW(i, clamp01(p.age), p.heat ?? 0, p.shade ?? 1, p.rot ?? 0);
    });
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = l.length;
    this.a.needsUpdate = this.b.needsUpdate = true;
    this.mesh.visible = l.length > 0;
  }
}

export interface Emitter {
  n: number; // puffs alive at once
  life: number; // seconds
  at: (r: (k: number) => number, t: number) => THREE.Vector3; // where a puff is born (r(k): its own random numbers)
  vel: (r: (k: number) => number) => THREE.Vector3; // metres a second
  size: [number, number]; // born, grown
  rise?: number; // extra upward acceleration
  heat?: number;
  shade?: [number, number];
  spread?: number;
  seed: number;
  from?: number; // emission starts (film time): nothing before it
  to?: number; // emission stops: what's in the air lives out its life
}
/** Puffs that keep coming: each slot is born again every `life` seconds with new random numbers. */
export function emit(e: Emitter, t: number, out: PuffAt[] = []) {
  for (let i = 0; i < e.n; i++) {
    const L = e.life * (0.75 + 0.5 * hash1(i * 3.1 + e.seed));
    const x = t / L + hash1(i * 7.7 + e.seed * 1.3);
    const cyc = Math.floor(x);
    const age = x - cyc;
    const born = t - age * L;
    if ((e.from !== undefined && born < e.from) || (e.to !== undefined && born > e.to)) continue;
    const r = (k: number) => hash1(i * 13.37 + cyc * 71.7 + k * 5.31 + e.seed * 17.1);
    const a = age * L;
    const p = e.at(r, born).clone().addScaledVector(e.vel(r), a * (1 - 0.25 * age));
    p.y += 0.5 * (e.rise ?? 0) * a * a;
    const sh = e.shade ?? [0.92, 1.06];
    out.push({ p, size: lerp(e.size[0], e.size[1], Math.pow(age, 0.55)), age: age * age * 0.9 + (age < 0.06 ? (0.06 - age) * 10 : 0), heat: (e.heat ?? 0) * Math.pow(1 - age, 1.6), shade: lerp(sh[0], sh[1], r(9)), rot: r(8) * 6.28 + (r(7) - 0.5) * a * 0.9 });
  }
  return out;
}

/** Sparks and lava bombs: glowing blobs on arcs, stretched along their flight, cooling from yellow to dark red. */
export class Blobs {
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private c = new THREE.Color();
  constructor(readonly max: number) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    this.mesh.setColorAt(0, this.c.set(1, 1, 1));
  }
  set(list: { p: THREE.Vector3; v: THREE.Vector3; r: number; heat: number }[]) {
    const n = Math.min(this.max, list.length);
    const up = V(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const { p, v, r, heat } = list[i];
      const sp = v.length();
      this.q.setFromUnitVectors(up, sp > 0.01 ? v.clone().normalize() : up);
      const st = 1 + Math.min(1.6, sp * 0.07);
      this.m.compose(p, this.q, V(r / Math.sqrt(st), r * st, r / Math.sqrt(st)));
      this.mesh.setMatrixAt(i, this.m);
      const h = clamp01(heat);
      if (h > 0.6) this.c.setRGB(lerp(1.9, 2.4, (h - 0.6) / 0.4), lerp(0.62, 1.5, (h - 0.6) / 0.4), lerp(0.04, 0.35, (h - 0.6) / 0.4));
      else this.c.setRGB(lerp(0.12, 1.9, h / 0.6), lerp(0.02, 0.62, Math.pow(h / 0.6, 1.6)), 0.03);
      this.mesh.setColorAt(i, this.c);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = n > 0;
  }
}
/** A fountain of bombs from a crater: n in the air, thrown up at `speed`, falling under g. */
export function fountain(t: number, at: THREE.Vector3, n: number, speed: number, spread: number, r: number, seed: number, g = 14) {
  const out: { p: THREE.Vector3; v: THREE.Vector3; r: number; heat: number }[] = [];
  for (let i = 0; i < n; i++) {
    const L = ((2 * speed) / g) * (0.7 + 0.5 * hash1(i * 5.5 + seed));
    const x = t / L + hash1(i * 9.1 + seed);
    const c = Math.floor(x);
    const a = (x - c) * L;
    const h = (k: number) => hash1(i * 3.7 + c * 17.3 + k * 7.1 + seed);
    const an = h(1) * 6.283;
    const sp = Math.pow(h(2), 0.6) * spread;
    const vy = speed * (0.6 + 0.45 * h(3));
    const v0 = V(Math.cos(an) * sp, vy, Math.sin(an) * sp);
    const p = at.clone().addScaledVector(v0, a);
    p.y -= 0.5 * g * a * a;
    out.push({ p, v: V(v0.x, vy - g * a, v0.z), r: r * (0.5 + 0.9 * h(4)), heat: 1 - 0.75 * (x - c) });
  }
  return out;
}

/** A soft additive glow that always faces the camera. */
export function glowSprite(color: THREE.Color, size: number) {
  const t = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.SpriteMaterial({ map: t, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  s.layers.set(1);
  s.renderOrder = 6;
  return s;
}

/** The point a stream reaches after u (0..1) of its flight from a to b, with `up` metres of arc. */
export const arc = (a: THREE.Vector3, b: THREE.Vector3, up: number, u: number) => a.clone().lerp(b, u).add(V(0, up * 4 * u * (1 - u), 0));

/** A jet of water: a tube that thickens and frays along its arc, streaks running down it, drops falling off it. */
export class Jet {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private drops: THREE.InstancedMesh;
  private pos: THREE.BufferAttribute;
  constructor(readonly seg = 40, readonly rad = 10, readonly nd = 46) {
    const g = new THREE.BufferGeometry();
    const n = (seg + 1) * (rad + 1);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i <= seg; i++)
      for (let j = 0; j <= rad; j++) {
        uv.set([j / rad, i / seg], (i * (rad + 1) + j) * 2);
        if (i < seg && j < rad) {
          const a = i * (rad + 1) + j;
          const b = a + rad + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uCells: { value: null }, uTime: { value: 0 }, uLen: { value: 10 }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uCells; uniform float uTime; uniform float uLen; uniform vec3 uTint; varying vec2 vUv; varying vec3 vN;
        void main() {
          vec4 c = texture2D(uCells, vec2(vUv.x * 0.7, vUv.y * uLen * 0.055 - uTime * 1.25));
          float streak = smoothstep(0.30, 0.5, c.a);
          float fray = smoothstep(0.55, 1.0, vUv.y);
          if (c.a < fray * 0.42 * step(0.02, fray)) discard;
          vec3 col = mix(vec3(0.16, 0.50, 0.95), vec3(0.62, 0.90, 1.12), streak);
          col = mix(col, vec3(1.15, 1.2, 1.25), smoothstep(0.62, 0.8, c.a + vN.y * 0.25 + fray * 0.25));
          gl_FragColor = vec4(col * uTint, 1.0);
        }`,
    });
    this.mat.uniforms.uCells.value = cellTexture();
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.95, 1.15) }), nd);
    this.drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.drops.frustumCulled = false;
    this.drops.layers.set(1);
    this.group.add(this.mesh, this.drops);
  }
  /** From the nozzle a to b. `on` 0..1 runs the head of the water out along the arc (turning the tap on). */
  set(t: number, a: THREE.Vector3, b: THREE.Vector3, up: number, r0: number, r1: number, on = 1) {
    const { seg, rad } = this;
    const L = a.distanceTo(b);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const u = (i / seg) * on;
      p.copy(arc(a, b, up, u));
      q.copy(arc(a, b, up, Math.min(1, u + 0.01))).sub(arc(a, b, up, Math.max(0, u - 0.01))).normalize();
      const s1 = V(-q.z, 0, q.x).normalize();
      const s2 = s1.clone().cross(q).normalize();
      const w = lerp(r0, r1, Math.pow(u, 0.8)) * (1 + 0.16 * Math.sin(u * 40 - t * 34) * u + 0.1 * Math.sin(u * 23 - t * 21));
      for (let j = 0; j <= rad; j++) {
        const an = (j / rad) * 6.28318;
        const k = i * (rad + 1) + j;
        const cx = Math.cos(an) * w;
        const cy = Math.sin(an) * w;
        this.pos.setXYZ(k, p.x + s1.x * cx + s2.x * cy, p.y + s1.y * cx + s2.y * cy, p.z + s1.z * cx + s2.z * cy);
      }
    }
    this.pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uLen.value = L;
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.nd; i++) {
      const life = 0.55 + 0.4 * hash1(i * 3.3);
      const x = t / life + hash1(i * 8.1);
      const c = Math.floor(x);
      const age = x - c;
      const h = (k: number) => hash1(i * 5.1 + c * 9.7 + k * 3.3);
      const u0 = (0.25 + 0.75 * h(1)) * on;
      const o = arc(a, b, up, Math.min(1, u0 + age * 0.12));
      const spread = lerp(r0, r1, u0) * 1.3;
      o.add(V((h(2) - 0.5) * 2 * spread * (1 + age * 1.8), (h(3) - 0.4) * 2 * spread - 4.2 * age * age * life, (h(4) - 0.5) * 2 * spread * (1 + age * 1.8)));
      const s = r1 * (0.1 + 0.16 * h(5)) * (1 - age);
      m.compose(o, new THREE.Quaternion(), V(s, s * 1.5, s));
      this.drops.setMatrixAt(i, m);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }
}

/** The sea: two tones of painted water, a web of light lines sliding over each other, glints, and the lava's light on it. */
export function seaMaterial() {
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uCells: { value: null },
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#0a5fb4') },
        uMid: { value: new THREE.Color('#1f8fd6') },
        uLine: { value: new THREE.Color('#bdf0ff') },
        uHot: { value: new THREE.Color(0, 0, 0) },
        uHotAt: { value: new THREE.Vector3(-13, 0, -20) },
        uHotR: { value: 30 },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
        uGlint: { value: 1 },
      },
    ]),
    vertexShader: /* glsl */ `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCells; uniform float uTime; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uLine; uniform vec3 uHot; uniform vec3 uHotAt; uniform float uHotR; uniform vec3 uSunDir; uniform float uGlint;
      varying vec3 vW;
      #include <fog_pars_fragment>
      void main() {
        vec2 q = vW.xz;
        float dist = length(cameraPosition - vW);
        vec4 a = texture2D(uCells, q * 0.052 + vec2(uTime * 0.012, uTime * 0.007));
        vec4 b = texture2D(uCells, q * 0.071 + vec2(-uTime * 0.010, uTime * 0.013) + 0.37 + (a.b - 0.5) * 0.06);
        float tone = smoothstep(0.42, 0.58, a.b * 0.6 + b.b * 0.5);
        vec3 col = mix(uDeep, uMid, tone);
        float far = smoothstep(30.0, 110.0, dist);
        float web = (1.0 - smoothstep(0.05, 0.13, min(a.r, b.r + 0.02))) * smoothstep(0.35, 0.65, b.b + 0.15 * a.g);
        col = mix(col, uLine, web * mix(0.62, 0.18, far));
        vec3 v = normalize(cameraPosition - vW);
        vec3 h = normalize(v + uSunDir);
        float spec = pow(max(h.y, 0.0), 60.0);
        float gl = step(0.62, a.a * b.a) * smoothstep(0.02, 0.5, spec);
        col += uLine * gl * uGlint * 0.9;
        float near = clamp(1.0 - length(q - uHotAt.xz) / uHotR, 0.0, 1.0);
        col += uHot * near * near * (0.35 + 1.5 * web + 0.8 * step(0.45, b.a));
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
  });
  m.uniforms.uCells.value = cellTexture();
  return m;
}

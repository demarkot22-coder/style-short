// This film's sky: the clouds are painted once into a texture (cheap to draw on a CPU, unlike noise per pixel), so a day
// sky costs one lookup. By night: stars and a green aurora, for a northern harbour. Follows the camera; colour only.
import * as THREE from 'three';
import { rng } from '../../engine/util';
import { cellTexture } from './build';

let cloudTex: THREE.DataTexture | null = null;
/** Azimuth across (tiles), elevation up. R: how lit, G: stars, A: density. Puffy banks low down, smaller ones higher. */
function clouds() {
  if (cloudTex) return cloudTex;
  const K = 2; // texels a unit: everything below is laid out on 2048 x 768 units
  const W = 2048 * K;
  const H = 768 * K;
  const r = rng(909);
  const data = new Uint8Array(W * H * 4);
  const hgt = new Float32Array(W * H).fill(-1);
  // cumulus out of overlapping balls on a flat base, lit from the upper left, in the same hand as the steam
  const cloud = (cx: number, base: number, w: number, tall: number) => {
    const n = Math.max(5, Math.round(w / 26));
    const balls: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
      const arch = Math.pow(1 - u * u * 0.92, 0.7);
      const q = tall * (0.34 + 0.3 * r()) * (0.45 + 0.55 * arch);
      balls.push([cx + u * w * 0.5 + (r() - 0.5) * 14, base + q * 0.25 + arch * tall * (0.3 + 0.32 * r()), q]);
      if (arch > 0.5) balls.push([cx + u * w * 0.42 + (r() - 0.5) * 24, base + q * 0.15 + arch * tall * 0.12, q * 1.05]);
    }
    for (const [bx, by, q] of balls)
      for (let y = Math.max(0, Math.floor((by - q) * K)); y <= Math.min(H - 1, (by + q) * K); y++)
        for (let x = Math.floor((bx - q) * K); x <= (bx + q) * K; x++) {
          const dx = (x / K - bx) / q;
          const dy = (y / K - by) / q;
          const d = Math.hypot(dx, dy);
          if (d > 1) continue;
          const z = Math.sqrt(1 - d * d);
          const i = y * W + (((x % W) + W) % W);
          const a = Math.min(1, (1 - d) * q * 0.6) * Math.max(0, Math.min(1, (y / K - base) * 0.35 + 0.5));
          data[i * 4 + 3] = Math.max(data[i * 4 + 3], a * 255);
          if (z * q > hgt[i]) {
            hgt[i] = z * q;
            const lit = 0.5 + 0.5 * (-0.4 * dx + 0.78 * dy + 0.42 * z) - 0.2 * Math.max(0, 1 - (y / K - base) / (tall * 0.4));
            data[i * 4] = Math.max(0, Math.min(1, lit)) * 255;
          }
        }
  };
  const U = 2048;
  for (let k = 0; k < 9; k++) cloud(((k + 0.2 + 0.6 * r()) / 9) * U, 46 + r() * 60, 230 + r() * 210, 74 + r() * 46); // banks low over the sea
  for (let k = 0; k < 9; k++) cloud(((k + 0.2 + 0.6 * r()) / 9) * U, 210 + r() * 130, 150 + r() * 170, 48 + r() * 34);
  for (let k = 0; k < 7; k++) cloud(((k + 0.2 + 0.6 * r()) / 7) * U, 420 + r() * 200, 180 + r() * 190, 54 + r() * 36);
  // where one ball meets the next: a clean painted line, not a staircase (cloud only, so the sky doesn't bleed in)
  const lit = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (hgt[i] < 0) continue;
      let v = 0;
      let n = 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1); yy++)
        for (let xx = x - 1; xx <= x + 1; xx++) {
          const j = yy * W + ((xx + W) % W);
          if (hgt[j] < 0) continue;
          v += data[j * 4];
          n++;
        }
      lit[i] = v / n;
    }
  for (let i = 0; i < W * H; i++) if (hgt[i] >= 0) data[i * 4] = lit[i];
  for (let k = 0; k < 1700; k++) {
    const x = Math.floor(r() * U);
    const y = Math.floor(Math.pow(r(), 0.8) * (768 - 2)) + 1;
    const b = 90 + r() * 165;
    const dot = (X: number, Y: number, v: number) => {
      for (let q = 0; q < K * K; q++) data[(Math.max(0, Math.min(767, Y)) * K + Math.floor(q / K)) * W * 4 + (((X + U) % U) * K + (q % K)) * 4 + 1] = v;
    };
    dot(x, y, b);
    if (r() > 0.86) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x + dx, y + dy, b * 0.5);
  }
  cloudTex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  cloudTex.wrapS = THREE.RepeatWrapping;
  cloudTex.wrapT = THREE.ClampToEdgeWrapping;
  cloudTex.magFilter = THREE.LinearFilter;
  cloudTex.minFilter = THREE.LinearFilter;
  cloudTex.needsUpdate = true;
  return cloudTex;
}

export interface SkyLook { top: string; mid: string; horizon: string; cloud: string; cloudDark: string; clouds: number; stars: number; aurora: number; glow: string; glowAmt: number }

export class NorthSky {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTex: { value: clouds() },
        uCells: { value: cellTexture() },
        uTop: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uHor: { value: new THREE.Color() },
        uCl: { value: new THREE.Color() },
        uCd: { value: new THREE.Color() },
        uGlow: { value: new THREE.Color() },
        uGlowDir: { value: new THREE.Vector3(0.07, 0.36, -0.93).normalize() },
        uAmt: { value: new THREE.Vector4(1, 0, 0, 0) }, // clouds, stars, aurora, glow
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform sampler2D uCells; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uCl; uniform vec3 uCd; uniform vec3 uGlow; uniform vec3 uGlowDir; uniform vec4 uAmt; uniform float uTime;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float el = asin(clamp(d.y, -1.0, 1.0)) / 1.5708;
          vec3 c = mix(uHor, uMid, smoothstep(-0.02, 0.13, el)); // the deep blue has to sit where a phone-shaped frame looks
          c = mix(c, uTop, smoothstep(0.09, 0.38, el));
          float az = atan(d.x, -d.z) / 6.28318; // 0 straight at the volcano, the seam behind the camera's back
          vec2 uv = vec2(az * 2.0 + uTime * 0.0016, clamp(el * 1.55, 0.0, 0.995));
          vec4 t = texture2D(uTex, uv);
          float gl = pow(max(dot(d, uGlowDir), 0.0), 34.0) * uAmt.w;
          c += vec3(1.3, 1.35, 1.5) * t.g * uAmt.y * step(0.02, el) * (1.0 - t.a);
          if (uAmt.z > 0.0) {
            // curtains of light: a wandering line in azimuth, rays standing up from it
            for (int i = 0; i < 2; i++) {
              float fi = float(i);
              float a2 = az * (3.0 + fi) + fi * 0.37;
              float base = 0.24 + fi * 0.13 + 0.07 * sin(a2 * 9.0 + uTime * 0.22 + fi * 2.0) + 0.03 * sin(a2 * 23.0 - uTime * 0.31);
              float hgt = (el - base) / (0.26 + 0.06 * sin(a2 * 5.0));
              float ray = texture2D(uCells, vec2(a2 * 1.7 + 0.03 * sin(uTime * 0.4 + a2 * 8.0), 0.13 + fi * 0.31 + uTime * 0.006)).b;
              float I = smoothstep(-0.03, 0.05, hgt) * pow(clamp(1.0 - hgt, 0.0, 1.0), 1.7) * smoothstep(0.25, 0.75, ray) * step(-0.05, hgt);
              vec3 ac = mix(vec3(0.05, 0.95, 0.42), vec3(0.45, 0.16, 0.85), clamp(hgt * 1.15, 0.0, 1.0));
              c += ac * I * uAmt.z * (0.55 - 0.2 * fi) * (1.0 - 0.7 * t.a * uAmt.x);
            }
          }
          float k = smoothstep(0.12, 0.5, t.a) * uAmt.x * smoothstep(0.0, 0.05, el);
          float band = 0.5 * smoothstep(0.42, 0.56, t.r) + 0.5 * smoothstep(0.62, 0.8, t.r);
          vec3 cl = mix(uCd, uCl, band);
          c = mix(c, cl + uGlow * gl * 0.9 * (1.0 - 0.5 * band), k);
          c += uGlow * gl * (1.0 - k) * 0.7;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), this.mat);
    this.mesh.layers.set(1);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }
  set(k: SkyLook, t: number, eye: THREE.Vector3) {
    const u = this.mat.uniforms;
    u.uTop.value.set(k.top);
    u.uMid.value.set(k.mid);
    u.uHor.value.set(k.horizon);
    u.uCl.value.set(k.cloud);
    u.uCd.value.set(k.cloudDark);
    u.uGlow.value.set(k.glow);
    u.uAmt.value.set(k.clouds, k.stars, k.aurora, k.glowAmt);
    u.uTime.value = t;
    this.mesh.position.copy(eye);
  }
}

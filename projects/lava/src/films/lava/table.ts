// The explainer: his kitchen table, a candle, and wax that does what the lava does. Built big (the candle is a metre
// thick) at x 300 and looked at from close up.
import * as THREE from 'three';
import { Batch, cellTexture, flat, painted, V } from './build';
import { LavaBody } from './lava';
import { planks } from './paints';
import { COLOURS, WHITE } from './props';
import { buildCan } from './world';
import { canvasTexture } from '../../engine/paint';

export const TABLE_X = 300;

function waxMaterial() {
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uCells: { value: null }, uSun: { value: V(0.25, 0.8, 0.55).normalize() }, uFlame: { value: V(0, 2, 0) } },
    vertexShader: /* glsl */ `attribute float aHeat; attribute float aCool; attribute vec2 aUv; varying float vCool; varying float vHeat; varying vec3 vN; varying vec3 vW; varying vec2 vU;
      void main() { vCool = aCool; vHeat = aHeat; vU = aUv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform sampler2D uCells; uniform vec3 uSun; uniform vec3 uFlame; varying float vCool; varying float vHeat; varying vec3 vN; varying vec3 vW; varying vec2 vU;
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vW);
        vec3 l = normalize(uFlame - vW);
        float d = dot(n, normalize(uSun + l));
        float band = 0.46 + 0.28 * smoothstep(-0.1, 0.0, d) + 0.26 * smoothstep(0.42, 0.52, d);
        vec4 c = texture2D(uCells, vU * 0.09);
        vec3 hot = mix(vec3(0.86, 0.10, 0.008), vec3(1.30, 0.36, 0.022), band);
        vec3 cold = mix(vec3(0.085, 0.018, 0.030), vec3(0.30, 0.050, 0.060), band);
        cold *= 0.94 + 0.10 * c.b;
        vec3 col = mix(hot, cold, smoothstep(0.35, 0.65, vCool + (c.b - 0.5) * 0.2));
        vec3 h = normalize(l + v);
        float s = pow(max(dot(n, h), 0.0), mix(70.0, 18.0, vCool));
        col += vec3(1.2, 1.05, 0.8) * smoothstep(0.45, 0.6, s) * (1.0 - vCool);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  m.uniforms.uCells.value = cellTexture();
  return m;
}

export class CandleTable {
  readonly group = new THREE.Group();
  readonly wax: LavaBody;
  readonly flame = new THREE.Group();
  readonly boat = new THREE.Group();
  readonly run: THREE.Mesh; // the melt running down the candle's side
  readonly pool: THREE.MeshBasicMaterial;
  constructor() {
    const b = new Batch();
    // the table top and a cloth under the tray
    b.box(16, 0.4, 9, planks('#f0c49a'), 0, -0.2, 0.4);
    b.box(16, 0.7, 0.2, planks('#c98f62'), 0, -0.6, 4.9);
    // a tin tray
    b.cyl(3.5, 3.3, 0.12, flat('#8fa6c8'), 0, 0.06, 0.6, 44);
    b.add(new THREE.TorusGeometry(3.45, 0.09, 10, 60), flat('#b9cbe4'), 0, 0.13, 0.6, Math.PI / 2);
    // the candle in its brass holder
    b.cyl(1.35, 1.5, 0.22, flat('#e8b03a'), -0.25, 0.23, -1.35, 34);
    b.cyl(0.92, 0.92, 2.7, flat('#c9302c'), -0.25, 1.65, -1.35, 34);
    b.add(new THREE.TorusGeometry(0.86, 0.1, 10, 34), flat('#e2493f'), -0.25, 3.0, -1.35, Math.PI / 2);
    const drip = flat('#d93c34');
    for (const [a, l, r] of [[0.5, 1.0, 0.13], [1.0, 0.6, 0.11], [2.6, 1.3, 0.14], [3.6, 0.8, 0.12], [-0.5, 0.75, 0.12], [-1.2, 1.2, 0.13]] as [number, number, number][]) {
      const x = -0.25 + Math.sin(a) * 0.93;
      const z = -1.35 + Math.cos(a) * 0.93;
      b.cyl(r * 0.8, r, l, drip, x, 3.0 - l / 2, z, 10);
      b.add(new THREE.SphereGeometry(r * 1.25, 12, 10), drip, x, 3.0 - l, z);
    }
    b.cyl(0.035, 0.045, 0.34, flat('#2a1c20'), -0.25, 3.12, -1.35, 8, 0, 0, 0.12);
    // the back wall, a window on the blue morning with the mountain's glow in it
    b.box(18, 11, 0.3, painted('wood', { base: '#3f7f86', seed: 12, scale: 0.5 }), 0, 4.6, -5.2);
    const sky = canvasTexture(512, 640, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 640);
      g.addColorStop(0, '#1c2f86');
      g.addColorStop(0.55, '#4a68c4');
      g.addColorStop(0.86, '#ffb07a');
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 640);
      c.fillStyle = '#3a2a4e';
      c.beginPath();
      c.moveTo(40, 640);
      c.quadraticCurveTo(200, 520, 250, 330);
      c.lineTo(310, 330);
      c.quadraticCurveTo(360, 520, 512, 610);
      c.lineTo(512, 640);
      c.fill();
      const r = c.createRadialGradient(280, 325, 0, 280, 325, 130);
      r.addColorStop(0, 'rgba(255,170,60,1)');
      r.addColorStop(0.3, 'rgba(255,90,20,0.7)');
      r.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = r;
      c.fillRect(120, 160, 330, 330);
      c.strokeStyle = '#ff8a2a';
      c.lineWidth = 10;
      c.beginPath();
      c.moveTo(280, 335);
      c.quadraticCurveTo(262, 420, 292, 500);
      c.quadraticCurveTo(300, 560, 270, 640);
      c.stroke();
    });
    b.add(new THREE.PlaneGeometry(3.6, 4.5), new THREE.MeshBasicMaterial({ map: sky }), 2.3, 5.3, -5.02, 0, 0, 0, 1, 1, 1, false);
    const fr = flat(WHITE);
    for (const e of [-1, 1]) b.box(0.3, 5, 0.3, fr, 2.3 + e * 1.9, 5.3, -4.95);
    for (const e of [-1, 1]) b.box(4.4, 0.32, 0.34, fr, 2.3, 5.3 + e * 2.4, -4.95);
    b.box(0.14, 4.6, 0.2, fr, 2.3, 5.3, -4.95);
    b.box(3.6, 0.14, 0.2, fr, 2.3, 5.7, -4.95);
    b.box(4.8, 0.2, 0.9, fr, 2.3, 2.75, -4.7);
    // a shelf with jars, a mug, a plate
    b.box(4.6, 0.18, 1.0, planks('#d8a070'), -3.7, 6.2, -4.6);
    for (const [x, h, r, c] of [[-5.2, 1.0, 0.42, COLOURS.teal], [-4.2, 0.8, 0.36, COLOURS.yellow], [-3.3, 1.15, 0.4, '#e8eef6'], [-2.3, 0.7, 0.34, COLOURS.red]] as [number, number, number, string][]) {
      b.cyl(r, r, h, flat(c), x, 6.3 + h / 2, -4.6, 18);
      b.cyl(r * 0.8, r * 0.8, 0.14, flat('#6a4a5a'), x, 6.36 + h, -4.6, 18);
    }
    b.cyl(0.55, 0.5, 1.0, flat(COLOURS.red), -4.3, 0.5, -1.6, 22);
    b.add(new THREE.TorusGeometry(0.32, 0.09, 8, 20), flat(COLOURS.red), -4.95, 0.52, -1.6);
    b.cyl(0.47, 0.47, 0.02, flat('#4a2a22'), -4.3, 0.99, -1.6, 20);
    b.flush(this.group);
    // the can he was given, a daisy growing in it
    const can = new THREE.Group();
    buildCan(can, false);
    daisy(can, 0.42);
    can.scale.setScalar(3.4);
    can.position.set(4.1, 0, -2.2);
    can.rotation.y = Math.PI;
    this.group.add(can);
    // the flame
    const fl = (r: number, h: number, col: THREE.Color) => {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        pts.push(new THREE.Vector2(r * Math.sin(Math.PI * Math.pow(u, 0.62)) * (1 - 0.25 * u) + 0.001, u * h));
      }
      return new THREE.Mesh(new THREE.LatheGeometry(pts, 18), new THREE.MeshBasicMaterial({ color: col }));
    };
    const f0 = fl(0.34, 1.35, new THREE.Color(1.9, 0.62, 0.08));
    const f1 = fl(0.22, 0.92, new THREE.Color(2.4, 1.6, 0.4));
    f1.position.set(0, 0.06, 0.16);
    const f2 = fl(0.12, 0.42, new THREE.Color(2.6, 2.4, 1.7));
    f2.position.set(0, 0.08, 0.28);
    for (const f of [f0, f1, f2]) f.layers.set(0);
    this.flame.add(f0, f1, f2);
    this.flame.position.set(-0.27, 3.2, -1.35);
    this.group.add(this.flame);
    // the melt: a lit pool on top, a run down the front
    this.pool = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.5, 0.05) });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.8, 30), this.pool);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-0.25, 3.02, -1.35);
    this.group.add(pool);
    const c = new THREE.CatmullRomCurve3([V(-0.2, 3.03, -0.55), V(-0.2, 2.9, -0.37), V(-0.17, 2.1, -0.4), V(-0.2, 1.2, -0.38), V(-0.15, 0.55, -0.32), V(-0.1, 0.3, 0.05)]);
    this.run = new THREE.Mesh(new THREE.TubeGeometry(c, 60, 0.17, 12), waxMaterial());
    const n = this.run.geometry.attributes.position.count;
    this.run.geometry.setAttribute('aHeat', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
    this.run.geometry.setAttribute('aCool', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    this.run.geometry.setAttribute('aUv', this.run.geometry.attributes.uv);
    this.group.add(this.run);
    // the tongue of wax on the tray, ten times life size inside a tenth scale
    this.wax = new LavaBody(110, 36, { R: 3.2, amp: 1.1, freq: 0.24, mat: waxMaterial(), faceK: 0.6 });
    this.wax.mesh.scale.setScalar(0.1);
    this.wax.mesh.position.y = 0.12;
    this.group.add(this.wax.mesh);
    // a paper boat in its way
    const paper = flat('#ffffff', { side: THREE.DoubleSide });
    const red = flat(COLOURS.blue, { side: THREE.DoubleSide });
    const poly = (pts: number[][], m: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      const tri: number[] = [];
      for (let i = 1; i < pts.length - 1; i++) tri.push(...pts[0], ...pts[i], ...pts[i + 1]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
      g.computeVertexNormals();
      const o = new THREE.Mesh(g, m);
      o.castShadow = true;
      o.receiveShadow = true;
      this.boat.add(o);
    };
    for (const s of [-1, 1]) {
      poly([[-0.62, 0.42, 0], [-0.34, 0, s * 0.16], [0.34, 0, s * 0.16], [0.62, 0.42, 0], [0.2, 0.3, s * 0.3], [-0.2, 0.3, s * 0.3]], paper);
      poly([[-0.24, 0.28, 0], [0.24, 0.28, 0], [0, 0.86, 0]], red);
    }
    this.boat.position.set(0.05, 0.13, 2.75);
    this.boat.rotation.y = 0.25;
    this.group.add(this.boat);
    this.group.position.x = TABLE_X;
  }

  /** run 0..1: the wax comes down and out over the tray. set 0..1: its edge cools to a wall. rise 0..1: more piles up behind. */
  update(t: number, run: number, set: number, rise: number) {
    const f = 1 + 0.07 * Math.sin(t * 17) + 0.05 * Math.sin(t * 29 + 1);
    this.flame.scale.set(1 / Math.sqrt(f), f, 1 / Math.sqrt(f));
    this.flame.rotation.z = 0.05 * Math.sin(t * 9) + 0.03 * Math.sin(t * 23);
    const idx = this.run.geometry.index!;
    this.run.geometry.setDrawRange(0, Math.floor((idx.count / 72) * Math.min(1, run * 3)) * 72);
    // the puddle starts when the run lands (run 1/3): a swelling at its foot that spreads over the holder's rim. Its first
    // shapes were too thin to clear the brass and poked through it like crumpled paper.
    const land = Math.min(1, Math.max(0, (run - 0.325) / 0.1));
    this.wax.mesh.visible = land > 0;
    if (land <= 0) return;
    const k = Math.max(0.25, (run - 0.22) / 0.78);
    const g = 0.3 + 0.7 * (1 - Math.pow(1 - land, 3));
    this.wax.mesh.scale.set(0.1 * g, 0.1 * (0.75 + 0.25 * land), 0.1 * g);
    this.wax.mesh.position.set(-0.1 * (1 - g), 0.12, 0.12 * (1 - g));
    const nose = -2 + 21 * k;
    const w = 5 + 8.5 * Math.pow(k, 0.7);
    const H = 2.3 + 0.9 * k;
    this.wax.update({
      t,
      flow: 0.5 * t * (1 - set),
      heat: 1,
      back: 1.0 + 3.0 * rise,
      H: () => H + 2.6 * set,
      outline: [[-3, -6], [-w * 0.72, nose * 0.25], [-w, nose * 0.6], [-w * 0.62, nose * 0.94], [0, nose], [w * 0.6, nose * 0.95], [w, nose * 0.62], [w * 0.72, nose * 0.25], [3, -6]],
      spine: (x) => [x * 0.18, -4],
      cool: (s, x, y, z, kk) => {
        const edge = 1 - Math.min(1, Math.max(0, (kk - 0.58) / 0.1));
        const from = 1 - set * 1.15;
        const p = Math.min(1, Math.max(0, (z / Math.max(1, nose) - from) / 0.12));
        return edge * p * (set > 0 ? 1 : 0);
      },
    });
  }
}

/** A daisy or two in the can's mouth. */
export function daisy(g: THREE.Group, y: number) {
  const b = new Batch();
  for (const [x, h, r] of [[0, 0.5, 0.11], [-0.08, 0.34, 0.085], [0.09, 0.3, 0.075]] as [number, number, number][]) {
    b.cyl(0.013, 0.016, h, flat('#4f9f38'), x, y + h / 2, 0, 6, 0, 0, -x * 1.2);
    const cx = x * 1.9;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      b.add(new THREE.SphereGeometry(1, 10, 6), flat('#ffffff'), cx + Math.cos(a) * r * 0.72, y + h + Math.sin(a) * r * 0.72, 0.01, 0, 0, a, r * 0.5, r * 0.24, r * 0.12);
    }
    b.add(new THREE.SphereGeometry(r * 0.34, 12, 8), flat('#f5b83a'), cx, y + h, 0.02, 0, 0, 0, 1, 1, 0.6);
    b.add(new THREE.SphereGeometry(1, 8, 6), flat('#6fbf46'), x * 1.3 + 0.05, y + h * 0.45, 0, 0, 0, 0.6, 0.075, 0.03, 0.02);
  }
  b.flush(g);
}

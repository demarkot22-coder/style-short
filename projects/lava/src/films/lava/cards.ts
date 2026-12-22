// Drawn things that aren't people: a sheep that nothing surprises, and the piece of mountain it lives on.
import * as THREE from 'three';
import { Batch, fbm3, flat, noise3, V } from './build';
import { rock, turf } from './paints';
import { WHITE } from './props';
import { lerp, rng, smoothstep } from '../../engine/util';

const INK = '#141016';
const vert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** A canvas cut-out that turns to the camera, like the cast (same edge, same ink-pass normal). */
export class Card {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private last = '';
  constructor(readonly w: number, readonly h: number, metres: number, private paintIt: (c: CanvasRenderingContext2D, p: Record<string, number>) => void) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    this.ctx = cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    const geo = new THREE.PlaneGeometry((metres * w) / h, metres).translate(0, metres / 2, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: vert,
      fragmentShader: /* glsl */ `uniform sampler2D map; uniform vec3 uTint; varying vec2 vUv;
        void main() { vec4 c = texture2D(map, vUv); float k = clamp((c.a - 0.5) / max(fwidth(c.a), 0.001) + 0.5, 0.0, 1.0); if (k < 0.02) discard; gl_FragColor = vec4(c.rgb / max(c.a, 0.5) * uTint, k); }`,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.userData.normalMaterial = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex } },
      vertexShader: vert,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main() { if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(0.5, 0.5, 1.0, 1.0); }`,
      side: THREE.DoubleSide,
    });
    this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.tex, alphaTest: 0.5 });
  }
  set(p: Record<string, number>) {
    const k = JSON.stringify(p);
    if (k === this.last) return;
    this.last = k;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.paintIt(this.ctx, p);
    this.tex.needsUpdate = true;
  }
}

/** The sheep: a cloud of wool on four ink legs, a black face, half-shut eyes. p.chew 0..1, p.blink 0/1, p.lean radians. */
export function sheep(metres = 1.1) {
  return new Card(640, 560, metres, (c, p) => {
    c.save();
    c.translate(320, 540);
    c.rotate(p.lean ?? 0);
    c.lineJoin = c.lineCap = 'round';
    for (const x of [-120, -62, 66, 124]) {
      c.strokeStyle = INK;
      c.lineWidth = 30;
      c.beginPath();
      c.moveTo(x, -170);
      c.lineTo(x * 1.05, -14);
      c.stroke();
    }
    const puff: [number, number, number][] = [];
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * 6.283;
      puff.push([Math.cos(a) * 158, -270 + Math.sin(a) * 96, 62]);
    }
    c.fillStyle = INK;
    for (const [x, y, r] of puff) {
      c.beginPath();
      c.arc(x, y, r + 14, 0, 7);
      c.fill();
    }
    const g = c.createLinearGradient(0, -430, 0, -110);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.6, '#f0eaf0');
    g.addColorStop(1, '#b3a6c4');
    c.fillStyle = g;
    for (const [x, y, r] of puff) {
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
    c.fillRect(-150, -360, 300, 180);
    c.strokeStyle = 'rgba(20,16,22,0.35)';
    c.lineWidth = 8;
    for (const [x, y] of [[-90, -300], [-20, -230], [60, -290], [-120, -220], [110, -210], [10, -330]]) {
      c.beginPath();
      c.arc(x, y, 24, 0.4, 3.6);
      c.stroke();
    }
    // the face
    c.save();
    c.translate(-150, -360);
    c.rotate(-0.06);
    c.fillStyle = INK;
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * 70, -14);
      c.rotate(s * 0.5);
      c.beginPath();
      c.ellipse(s * 24, 0, 46, 20, 0, 0, 7);
      c.fill();
      c.restore();
    }
    c.fillStyle = '#2b2433';
    c.strokeStyle = INK;
    c.lineWidth = 12;
    c.beginPath();
    c.ellipse(0, 24, 74, 98, 0, 0, 7);
    c.fill();
    c.stroke();
    for (const s of [-1, 1]) {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(s * 32, 2, 23, p.blink ? 4 : 24, 0, 0, 7);
      c.fill();
      if (!p.blink) {
        c.fillStyle = INK;
        c.beginPath();
        c.arc(s * 32 + 4 + (p.look ?? 0) * 8, 8, 9, 0, 7);
        c.fill();
        c.fillStyle = '#2b2433';
        c.fillRect(s * 32 - 26, -24, 52, 24);
        c.strokeStyle = INK;
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(s * 32 - 26, 1);
        c.lineTo(s * 32 + 26, 1);
        c.stroke();
      }
    }
    // chewing, a stalk of grass in the corner of its mouth
    const m = Math.sin((p.chew ?? 0) * 6.283) * 8;
    c.strokeStyle = '#8fd84a';
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(-6, 84);
    c.quadraticCurveTo(-50, 88 + m, -84, 66 + m * 1.6);
    c.stroke();
    c.strokeStyle = '#d8c8d8';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(-24, 82 + m * 0.3);
    c.quadraticCurveTo(0, 92 + m, 26, 80 - m * 0.3);
    c.stroke();
    // a woolly fringe
    c.fillStyle = '#ffffff';
    c.strokeStyle = INK;
    c.lineWidth = 11;
    c.beginPath();
    for (const [x, y, r] of [[-38, -72, 30], [2, -88, 36], [42, -70, 30]] as [number, number, number][]) {
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, 7);
    }
    c.stroke();
    c.fill();
    c.restore();
    c.restore();
  });
}

/** The Wanderer: a piece of the mountain with its turf still on, goalposts and all. Origin at the middle of its foot,
 *  its bow towards +z. About 24 m across. */
export function wanderer() {
  const group = new THREE.Group();
  const g = new THREE.IcosahedronGeometry(1, 30);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const uv = new Float32Array(p.count * 2);
  const v = V(0, 0, 0);
  const TOP = 11.4;
  const a = new THREE.Color('#b98f8a');
  const b = new THREE.Color('#5a3f52');
  const hot = new THREE.Color(2.4, 0.62, 0.1);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm3(v.x * 2.1 + 4, v.y * 2.1, v.z * 2.1 + 9) - 0.5;
    const f = Math.pow(Math.abs(noise3(v.x * 3.1, v.y * 1.5, v.z * 3.1) * 2 - 1), 0.6) - 0.5;
    const r = 1 + n * 0.42 + f * 0.14;
    const x = v.x * r * 12.5;
    const z = v.z * r * 10.5;
    let y = v.y * r * 10 + 5.6;
    y = y > TOP - 1 ? lerp(y, TOP + (y - TOP) * 0.06, smoothstep(TOP - 1, TOP + 0.6, y)) : y;
    p.setXYZ(i, x, y, z);
    uv.set([(Math.abs(v.y) > 0.8 ? x : x + z) , Math.abs(v.y) > 0.8 ? z : y * 1.3], i * 2);
    c.copy(b).lerp(a, smoothstep(0, TOP, y) * 0.9 + n * 0.5);
    c.lerp(hot, (1 - smoothstep(0.2, 2.6, y + n * 3)) * 0.9);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: rock().map, vertexColors: true }));
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  // the pitch: turf, lines, a goal
  const s = new THREE.Shape();
  for (let i = 0; i <= 40; i++) {
    const an = (i / 40) * 6.283;
    const q = 1 + 0.09 * Math.sin(an * 3 + 1) + 0.05 * Math.sin(an * 7);
    const x = Math.cos(an) * 10.6 * q;
    const y = Math.sin(an) * 8.7 * q;
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  }
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.3, bevelSegments: 2 }), turf());
  top.rotation.x = -Math.PI / 2;
  top.position.y = TOP - 0.55;
  top.castShadow = top.receiveShadow = true;
  group.add(top);
  const w = flat(WHITE);
  const bt = new Batch();
  const Y = TOP + 0.68;
  const line = (x: number, z: number, lx: number, lz: number) => bt.box(lx, 0.05, lz, w, x, Y, z);
  line(0, -5.6, 13, 0.24);
  line(-3.6, -3.4, 0.24, 4.4);
  line(3.6, -3.4, 0.24, 4.4);
  line(0, -1.2, 7.4, 0.24);
  bt.add(new THREE.TorusGeometry(2.1, 0.1, 6, 40, Math.PI), w, 0, Y, -1.2, Math.PI / 2);
  for (const e of [-1, 1]) bt.cyl(0.13, 0.13, 3, w, e * 3.1, Y + 1.5, -5.4, 12);
  bt.cyl(0.13, 0.13, 6.4, w, 0, Y + 3, -5.4, 12, 0, 0, Math.PI / 2);
  const net = flat('#dfe6f2');
  for (let i = 0; i <= 8; i++) bt.cyl(0.025, 0.025, 3.2, net, -3.1 + i * 0.775, Y + 1.5, -6.4, 5, 0.62);
  for (let i = 0; i <= 3; i++) bt.cyl(0.025, 0.025, 6.2, net, 0, Y + 0.3 + i * 0.85, -7.1 + i * 0.55, 5, 0, 0, Math.PI / 2);
  // rock spikes round the rim, where it tore off
  const r = rng(8);
  for (let i = 0; i < 26; i++) {
    const an = r() * 6.283;
    const q = 0.92 + r() * 0.2;
    const sz = 0.5 + r() * 1.3;
    bt.add(new THREE.DodecahedronGeometry(1, 0), rock('#b08a96'), Math.cos(an) * 11.4 * q, 3 + r() * 6.5, Math.sin(an) * 9.6 * q, r() * 3, r() * 3, 0, sz, sz * 1.3, sz);
  }
  bt.flush(group);
  return { group, top: Y };
}

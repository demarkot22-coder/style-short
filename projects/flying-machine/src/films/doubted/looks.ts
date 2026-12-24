// The light for every place in "Doubted". A Look also names the sets it needs and the colour of the sea.
import * as THREE from 'three';
import { Grade } from '../../engine/core';
import { SEA_CLIFF, SEA_PIER, SetName } from './world';

const N = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
export type EnvKind = 'day' | 'night' | 'warm';
export interface SkyLook { top: string; horizon: string; bottom: string; clouds: number; cloudCol: string; stars: number; moon: number; bands: number }
export interface SeaLook { y: number; deep: string; shallow: string; foam: string; glow: string; glowK: number }
export interface Look {
  hemiSky: string; hemiGround: string; hemi: number;
  envKind: EnvKind; env: number;
  key: number; keyColor: string; keyDir: THREE.Vector3;
  fog: string; fogDensity: number; clear: string;
  tint: [number, number, number];
  ink: number; bloom: number; bloomThreshold: number;
  grade: Partial<Grade>;
  shadow: [number, number, number]; // the shadow box: centre x, z, half size
  sky: SkyLook;
  lamp: number;
  sets: SetName[];
  sea?: SeaLook;
  sun?: THREE.Vector3; // where the sun's disc hangs, if it shows
}
export const SUN_DIR = N(0.45, 0.75, -0.35);
export const MOON_DIR = N(0.35, 0.6, -0.7);
export const SUNSET_DIR = N(-0.28, 0.17, -1);
const DAY_SEA: SeaLook = { y: SEA_CLIFF, deep: '#0a7f9c', shallow: '#22b3bd', foam: '#e8fbf6', glow: '#fff4d0', glowK: 0.15 };

/** Morning on the cliff: teal water, a warm sun. */
export const DAY: Look = {
  hemiSky: '#cfe8f4', hemiGround: '#8a7a52', hemi: 1.15, envKind: 'day', env: 0.8,
  key: 2.7, keyColor: '#ffeccc', keyDir: SUN_DIR,
  fog: '#aee0e6', fogDensity: 0.0042, clear: '#9fd6e0', tint: [1, 1, 1],
  ink: 0.62, bloom: 0.12, bloomThreshold: 1.2,
  grade: { exposure: 0.92, lift: 0.07, gain: 1.0, sat: 1.18, contrast: 1.05 },
  shadow: [0, 4, 13],
  sky: { top: '#1c7fc4', horizon: '#a5dde2', bottom: '#aee0e6', clouds: 0.85, cloudCol: '#ffffff', stars: 0, moon: 0, bands: 0 },
  lamp: 0, sets: ['cliff'], sea: DAY_SEA,
};
export const STREET_DAY: Look = {
  ...DAY, keyDir: N(0.35, 0.8, 0.45), hemi: 1.25, shadow: [300, 0, 12], sets: ['street'], sea: { ...DAY_SEA, y: -3 },
};
/** Evening in the street, and the walk home. */
export const STREET_DUSK: Look = {
  ...STREET_DAY,
  hemiSky: '#c9a0c8', hemiGround: '#7a4a4a', hemi: 0.95, key: 2.3, keyColor: '#ffb070', keyDir: N(0.3, 0.42, 0.7),
  fog: '#f2a888', clear: '#f2a888', tint: [1.0, 0.91, 0.88],
  sky: { top: '#5a5aa8', horizon: '#ffbe88', bottom: '#f2a888', clouds: 0.8, cloudCol: '#ff9a92', stars: 0, moon: 0, bands: 0 },
  sea: { y: -3, deep: '#4a5a94', shallow: '#c9788c', foam: '#ffe0c0', glow: '#ffc080', glowK: 0.8 },
  lamp: 0.5,
};
/** Sunrise and sunset over the sea. */
export const SUNSET: Look = {
  ...DAY,
  hemiSky: '#c8b8e4', hemiGround: '#7a7a58', hemi: 1.15, key: 2.4, keyColor: '#ffd2a4', keyDir: N(-0.35, 0.5, -0.45),
  fog: '#ffb07a', fogDensity: 0.0034, clear: '#ffb07a', tint: [1.0, 0.94, 0.89],
  bloom: 0.2, bloomThreshold: 1.1,
  sky: { top: '#2a62b8', horizon: '#ffc268', bottom: '#ffb07a', clouds: 0.85, cloudCol: '#ff8468', stars: 0, moon: 0, bands: 0 },
  sea: { y: SEA_CLIFF, deep: '#17708e', shallow: '#e08a78', foam: '#fff0cc', glow: '#ffc470', glowK: 1.0 },
  sun: SUNSET_DIR,
};
/** Night: the town asleep, one window lit on the cliff. */
export const NIGHT: Look = {
  hemiSky: '#5a6cd0', hemiGround: '#2c3058', hemi: 0.9, envKind: 'night', env: 0.8,
  key: 1.7, keyColor: '#a9c0ff', keyDir: MOON_DIR,
  fog: '#2c4796', fogDensity: 0.006, clear: '#2c4796', tint: [0.8, 0.85, 1.04],
  ink: 0.8, bloom: 0.45, bloomThreshold: 0.95,
  grade: { exposure: 1.25, gamma: 0.9, lift: 0.09, gain: 0.94, sat: 1.25, contrast: 1.03, liftTint: [0.85, 0.88, 1.15] },
  shadow: [0, 6, 24],
  sky: { top: '#132a7c', horizon: '#4468c4', bottom: '#2c4796', clouds: 0.3, cloudCol: '#3a52a8', stars: 1, moon: 1, bands: 0.4 },
  lamp: 1, sets: ['cliff'], sea: { y: SEA_CLIFF, deep: '#13307c', shallow: '#2a55a8', foam: '#a8c4f4', glow: '#c8dcff', glowK: 0.5 },
};
/** The workshop by lamplight. */
export const ROOM: Look = {
  ...NIGHT,
  hemiSky: '#8a5a44', hemiGround: '#3a2030', hemi: 0.65, envKind: 'warm', env: 0.45, key: 0.6, keyDir: N(0.3, 0.8, 0.5), keyColor: '#ffc890',
  fog: '#3a2228', fogDensity: 0.012, clear: '#3a2228', tint: [1.02, 0.93, 0.85],
  ink: 0.85, bloom: 0.32, bloomThreshold: 1.1,
  grade: { exposure: 1.15, gamma: 0.92, lift: 0.1, gain: 0.94, sat: 1.12, contrast: 1.0, liftTint: [1.02, 0.84, 1.04] },
  shadow: [-300, 0, 8], sets: ['barn'], sea: undefined,
};
export const DESK_LOOK: Look = { ...ROOM, key: 2.0, hemi: 0.9, keyDir: N(-0.45, 0.8, 0.35), shadow: [-420, 0, 3], sets: ['desk'] };
/** Rain on the pier: slate blue, one warm lamp. */
export const RAIN: Look = {
  ...NIGHT,
  hemiSky: '#6078b8', hemiGround: '#30345c', hemi: 1.0, key: 0.8, bloom: 0.14, bloomThreshold: 1.3, fog: '#36508c', fogDensity: 0.014, clear: '#36508c', tint: [0.84, 0.87, 1.0],
  sky: { top: '#22386e', horizon: '#4c669e', bottom: '#36508c', clouds: 0.9, cloudCol: '#33487e', stars: 0, moon: 0, bands: 0 },
  shadow: [600, -2, 9], sets: ['pier'], sea: { y: SEA_PIER, deep: '#1a356c', shallow: '#33589a', foam: '#a4bce4', glow: '#ffc070', glowK: 0.0 },
};
/** measured on the first full draft: brightness 0.55 against their 0.41 to 0.46 */
export const TRIM: Partial<Grade> = { exposure: 0.96, gamma: 1.27, lift: 0.9, contrast: 1.04, sat: 1.1 };

/** The image-based light (soft fill and gloss on every surface): a gradient sky with a glow where the sun or the moon
 *  is, blurred into an environment map, one per kind of light. Look.envKind picks one, Look.env sets its strength.
 *  'warm' (mill's, for ROOM): an orange dome with lantern glows overhead and to either side. */
export function skyLight(renderer: THREE.WebGLRenderer) {
  const env = (top: string, horizon: string, ground: string, glows: [THREE.Vector3, string, number, number][]) => {
    const s = new THREE.Scene();
    const dome = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTop: { value: new THREE.Color(top) }, uHor: { value: new THREE.Color(horizon) }, uGround: { value: new THREE.Color(ground) } },
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uTop, uHor, uGround; varying vec3 vDir;
        void main(){ float y = normalize(vDir).y;
          vec3 c = y > 0.0 ? mix(uHor, uTop, pow(y, 0.55)) : mix(uHor, uGround, smoothstep(0.0, 0.12, -y));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), dome));
    for (const [dir, color, size, i] of glows) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i) }));
      m.position.copy(dir).setLength(40);
      s.add(m);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    const tex = pm.fromScene(s, 0.02).texture;
    pm.dispose();
    return tex;
  };
  return {
    day: env('#4a9ad8', '#e2f0f8', '#6a7458', [[SUN_DIR, '#fff2d8', 4, 3.0]]),
    night: env('#16204a', '#3a4880', '#1a1a2a', [[MOON_DIR, '#dfe6ff', 2.5, 3.0], [new THREE.Vector3(1, 0.1, 0.4), '#ffc27a', 2.0, 1.4]]),
    warm: env('#3a2418', '#7a4a28', '#20140e', [[new THREE.Vector3(0, 0.6, 0), '#ffb066', 6, 3.0], [new THREE.Vector3(1, 0.3, 0.3), '#ffc27a', 4, 2.0], [new THREE.Vector3(-1, 0.3, -0.4), '#ffb066', 4, 2.0]]),
  };
}

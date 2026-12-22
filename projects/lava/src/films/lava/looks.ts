// The light of each act. Numbers are linear light; the grade at the end is the core's (contrast, gamma, saturation).
import * as THREE from 'three';
import { Grade } from '../../engine/core';
import { V } from './build';
import { SkyLook } from './sky';

export interface Look {
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  key: number;
  keyColor: string;
  keyDir: THREE.Vector3;
  fog: string;
  fogDensity: number;
  sky: SkyLook;
  tint: [number, number, number]; // the cast is unlit: its light is this
  rim: number; // 0..1: warm light from the lava on the cast
  sea: { deep: string; mid: string; line: string; glint: number; hot: number };
  melt: number; // how bright the melt is
  glow: number; // the lava's light on the set
  crust: [string, string];
  steam: [string, string]; // lit, dark
  smoke: [string, string];
  under: number; // fire light on the underside of steam and smoke
  glass: [number, number, number];
  ink: number;
  inkFar: number;
  bloom: number;
  bloomThreshold: number;
  grade: Partial<Grade>;
  shadow: [number, number, number]; // centre x, z, half size
}

export const DAY: Look = {
  hemiSky: '#b4ceff',
  hemiGround: '#7a5a88',
  hemi: 1.45,
  key: 3.7,
  keyColor: '#ffeccb',
  keyDir: V(-0.42, 0.72, 0.55).normalize(),
  fog: '#5f96e6',
  fogDensity: 0.0026,
  sky: { top: '#0a48b4', mid: '#1c7ae2', horizon: '#86caf8', cloud: '#fdf6ea', cloudDark: '#7f9cd6', clouds: 1, stars: 0, aurora: 0, glow: '#ff7a2a', glowAmt: 0.25 },
  tint: [1, 1, 1],
  rim: 0.12,
  sea: { deep: '#0b57b4', mid: '#1f86d4', line: '#c8f2ff', glint: 1, hot: 0.5 },
  melt: 1.0,
  glow: 40,
  crust: ['#2b1720', '#54303a'],
  steam: ['#fbf4ea', '#6f88c8'],
  smoke: ['#7d7088', '#332a3e'],
  under: 0.35,
  glass: [0.62, 0.8, 1.0],
  ink: 0.92,
  inkFar: 120,
  bloom: 0.2,
  bloomThreshold: 1.25,
  grade: { exposure: 0.76, lift: 0.04, gain: 1, sat: 1.2, contrast: 1.14, gamma: 1.02, liftTint: [0.9, 0.8, 1.15] },
  shadow: [0, -2, 26],
};

/** Late afternoon: long warm light. */
export const GOLD: Look = {
  ...DAY,
  hemiSky: '#f2c0b4',
  hemiGround: '#7a5a96',
  hemi: 1.55,
  key: 3.3,
  keyColor: '#ffc98a',
  keyDir: V(-0.66, 0.42, 0.5).normalize(),
  fog: '#d9875e',
  sky: { top: '#1b49b0', mid: '#4f7edc', horizon: '#ffb870', cloud: '#ffdcae', cloudDark: '#b0688c', clouds: 1, stars: 0, aurora: 0, glow: '#ff6a1c', glowAmt: 0.45 },
  tint: [1.0, 0.95, 0.88],
  sea: { deep: '#1a58a8', mid: '#3f8cc8', line: '#ffe8c0', glint: 1, hot: 0.7 },
  steam: ['#ffe8cc', '#a8688e'],
  grade: { ...DAY.grade, warm: 0.008, contrast: 1.1, lift: 0.05, sat: 1.12 },
};

/** The street burning at dusk: magenta sky, the lava lights everything from below. */
export const DUSK: Look = {
  ...DAY,
  hemiSky: '#8a78d8',
  hemiGround: '#b0503c',
  hemi: 1.25,
  key: 1.5,
  keyColor: '#ff9a6a',
  keyDir: V(-0.7, 0.4, 0.45).normalize(),
  fog: '#8a4a78',
  fogDensity: 0.0052,
  sky: { top: '#2a2a78', mid: '#7a3f8e', horizon: '#ff8a4a', cloud: '#ffb08a', cloudDark: '#5a3a78', clouds: 1, stars: 0.3, aurora: 0, glow: '#ff5a18', glowAmt: 0.9 },
  tint: [0.92, 0.82, 0.92],
  rim: 0.4,
  sea: { deep: '#2a3a88', mid: '#5a58a8', line: '#ffc0a0', glint: 0.7, hot: 1.2 },
  melt: 1.0,
  glow: 70,
  steam: ['#ffd8c8', '#7a5a92'],
  smoke: ['#7a5570', '#2f2238'],
  under: 0.9,
  glass: [1.4, 0.85, 0.4],
  bloom: 0.2,
  bloomThreshold: 1.3,
  grade: { exposure: 0.95, lift: 0.055, gain: 1, sat: 1.2, contrast: 1.05, gamma: 0.96, liftTint: [1.05, 0.75, 1.2] },
};

/** Before sunrise: everything blue but the lava. */
export const DAWN: Look = {
  ...DAY,
  hemiSky: '#7f9af0',
  hemiGround: '#4a4478',
  hemi: 1.5,
  key: 1.35,
  keyColor: '#c0ccff',
  keyDir: V(-0.5, 0.75, 0.4).normalize(),
  fog: '#5f7ac8',
  fogDensity: 0.005,
  sky: { top: '#1c2f86', mid: '#4a68c4', horizon: '#ffb89a', cloud: '#c8c8f4', cloudDark: '#5a68ac', clouds: 0.9, stars: 0.35, aurora: 0, glow: '#ff6a2a', glowAmt: 0.8 },
  tint: [0.84, 0.88, 1.02],
  rim: 0.45,
  sea: { deep: '#123a92', mid: '#2f62b8', line: '#a8c8ff', glint: 0.5, hot: 1.1 },
  melt: 1.0,
  glow: 60,
  steam: ['#dfe6ff', '#6f80c0'],
  smoke: ['#5f6088', '#2a2a48'],
  under: 0.8,
  glass: [1.1, 0.75, 0.42],
  bloom: 0.2,
  bloomThreshold: 1.3,
  grade: { exposure: 1.0, lift: 0.055, gain: 1, sat: 1.22, contrast: 1.04, gamma: 0.94, liftTint: [0.8, 0.8, 1.3] },
};

/** A clear morning, for the doorstep. */
export const MORNING: Look = {
  ...DAY,
  hemiSky: '#ffe6d8',
  hemiGround: '#7f8a78',
  hemi: 1.35,
  key: 3.3,
  keyColor: '#ffe0b0',
  keyDir: V(-0.55, 0.5, 0.67).normalize(),
  fog: '#e8b898',
  sky: { ...DAY.sky, top: '#2f74d8', mid: '#6fb0f0', horizon: '#ffd2a4' },
  rim: 0,
  shadow: [-300, 1, 6],
  inkFar: 60,
  grade: { ...DAY.grade, warm: 0.012 },
};

/** Night: royal blue, the aurora over it, the lava as the lamp. */
export const NIGHT: Look = {
  ...DAY,
  hemiSky: '#5a72e8',
  hemiGround: '#a04a40',
  hemi: 1.35,
  key: 1.5,
  keyColor: '#9fb4ff',
  keyDir: V(-0.5, 0.72, 0.48).normalize(),
  fog: '#2a3a92',
  fogDensity: 0.0042,
  sky: { top: '#0b1450', mid: '#1c2f8a', horizon: '#3a3f9e', cloud: '#4a58b0', cloudDark: '#1e2666', clouds: 0.55, stars: 1, aurora: 1, glow: '#ff5a18', glowAmt: 0.9 },
  tint: [0.86, 0.84, 1.0],
  rim: 0.6,
  sea: { deep: '#0c1f6e', mid: '#1f3f9c', line: '#8fb8ff', glint: 0.4, hot: 1.6 },
  melt: 1.05,
  glow: 110,
  steam: ['#c8d0ff', '#4a549c'],
  smoke: ['#5a5078', '#1f1a38'],
  under: 1.0,
  glass: [1.7, 1.05, 0.45],
  bloom: 0.24,
  bloomThreshold: 1.25,
  grade: { exposure: 1.12, lift: 0.06, gain: 1, sat: 1.2, contrast: 1.03, gamma: 0.92, liftTint: [0.85, 0.75, 1.35] },
};

/** His kitchen table by candlelight. */
export const ROOM: Look = {
  ...DAY,
  hemiSky: '#ffcf9a',
  hemiGround: '#7a3f3a',
  hemi: 1.5,
  key: 2.2,
  keyColor: '#ffb45a',
  keyDir: V(0.25, 0.8, 0.55).normalize(),
  fog: '#4a2434',
  fogDensity: 0.0,
  tint: [1.04, 0.92, 0.78],
  rim: 0.5,
  steam: ['#ffe8c8', '#b07a5a'],
  glass: [0.5, 0.7, 1.4],
  ink: 0.9,
  inkFar: 60,
  bloom: 0.2,
  bloomThreshold: 1.3,
  grade: { exposure: 0.95, lift: 0.05, gain: 1, sat: 1.15, contrast: 1.06, gamma: 0.96, warm: 0.01, liftTint: [1.2, 0.75, 0.9] },
  shadow: [300, 0, 3],
};

/** Film-wide trims on every look's grade: the first place to match the references' measured brightness and colour. */
export const TRIM: Partial<Grade> = { exposure: 1, gamma: 1, lift: 1, contrast: 1, sat: 0.97 };

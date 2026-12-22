import { FilmDef } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';

export const lava: FilmDef = {
  id: 'Lava',
  duration: DURATION,
  words,
  voice: 'lava/voice.wav',
  // measured on the references: a heavy Franklin, solid black rim about 5 px a side at 720 px, a small hard offset
  captions: { join: 0.175, font: 'Franklin', size: 78, spacing: 0, gap: 0.1, color: '#FFFFFF', stroke: 15, strokeColor: '#050404', shadow: '3px 3px 0px #050404' },
  create: (canvas, o) => Film.create(canvas, o),
};

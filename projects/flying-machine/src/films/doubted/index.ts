// "Doubted": the user's script and voice, a flying machine by the sea. 66 s.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';

export const doubted: FilmDef = {
  id: 'Doubted',
  duration: DURATION,
  words: words as Word[],
  voice: 'doubted/voice.wav',
  create: (canvas, o) => Film.create(canvas, o),
};

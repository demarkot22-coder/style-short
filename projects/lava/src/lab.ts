// A fast look at a film without Remotion: scripts/lab.mjs opens this in one browser page and asks for frames.
// Same engine, same captions (drawn on a 2D canvas with the numbers in Captions.tsx), so a frame here is the frame
// Remotion renders.
import { FILMS } from './films';
import { captionGroups, DEFAULT_CAPTIONS } from './Captions';
import { FilmDef, FilmEngine, Word } from './types';

let film: FilmDef | undefined;
let engine: FilmEngine | null = null;
let gl: HTMLCanvasElement | null = null;
const out = document.createElement('canvas');

async function fonts() {
  const faces = [
    new FontFace('Inter', "url(/public/fonts/Inter-Bold.ttf) format('truetype')", { weight: '700' }),
    new FontFace('Inter', "url(/public/fonts/Inter-Black.ttf) format('truetype')", { weight: '900' }),
    new FontFace('CapSans', "url(/public/fonts/ArchivoBlack-Regular.ttf) format('truetype')", { weight: '900' }),
    new FontFace('Franklin', "url(/public/fonts/LibreFranklin-Black.woff2) format('woff2')", { weight: '900' }),
  ];
  for (const f of await Promise.all(faces.map((x) => x.load()))) (document.fonts as unknown as { add: (f: FontFace) => void }).add(f);
}

function caption(c: CanvasRenderingContext2D, W: number, H: number, t: number, words: Word[]) {
  const s = { ...DEFAULT_CAPTIONS, ...film!.captions };
  let shown: string | null = null;
  const gs = captionGroups(words, s);
  for (let i = 0; i < gs.length; i++) {
    const on = gs[i].s - s.lead;
    const off = i + 1 < gs.length ? Math.max(gs[i + 1].s - s.lead, gs[i].e) : gs[i].e + 0.6;
    if (t >= on && t < off) shown = gs[i].text;
  }
  if (!shown) return;
  const k = W / 1080;
  c.save();
  c.font = `${s.weight} ${s.size * k}px ${s.font}`;
  (c as unknown as { letterSpacing: string }).letterSpacing = `${s.spacing * s.size * k}px`;
  (c as unknown as { wordSpacing: string }).wordSpacing = `${s.gap * s.size * k}px`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const sh = /^(-?[\d.]+)px (-?[\d.]+)px ([\d.]+)(?:px)? (.+)$/.exec(s.shadow || '');
  if (sh) {
    c.shadowOffsetX = +sh[1] * k;
    c.shadowOffsetY = +sh[2] * k;
    c.shadowBlur = +sh[3] * k;
    c.shadowColor = sh[4];
  }
  c.lineWidth = s.stroke * k;
  c.strokeStyle = s.strokeColor;
  c.strokeText(shown, W / 2, H * s.y);
  c.shadowColor = 'transparent';
  c.fillStyle = s.color;
  c.fillText(shown, W / 2, H * s.y);
  c.restore();
}

const api = {
  async init(id: string, width: number, height: number, scale: number) {
    await fonts();
    film = FILMS.find((f) => f.id === id);
    if (!film) throw new Error(`no film ${id}`);
    engine?.dispose();
    gl?.remove();
    gl = document.createElement('canvas');
    gl.width = width;
    gl.height = height;
    document.body.appendChild(gl);
    const t0 = performance.now();
    engine = await film.create(gl, { width, height, scale });
    out.width = width;
    out.height = height;
    return { ms: performance.now() - t0, duration: film.duration };
  },
  frame(t: number, quality: number, caps: boolean, type: string, q: number) {
    const t0 = performance.now();
    engine!.frame(t, 30, quality);
    const c = out.getContext('2d')!;
    c.drawImage(gl!, 0, 0);
    if (caps) caption(c, out.width, out.height, t, film!.words);
    const url = out.toDataURL(type, q);
    return { ms: performance.now() - t0, data: url.slice(url.indexOf(',') + 1) };
  },
  eval(code: string) {
    return String(new Function('engine', `return (${code})`)(engine));
  },
};
(globalThis as unknown as { lab: typeof api }).lab = api;

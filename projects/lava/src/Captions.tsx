// The captions, set per film (FilmDef.captions) from the reference's teardown. The defaults are the worked example's
// reference, measured with reverse-video: one word at a time, 0.13 s ahead of the voice, centred at 70.4% of the
// height, white #FCFCFA in a heavy grotesque (Archivo Black, open licence), cap height about 55 px, a thin near-black
// outline and a soft drop shadow, the transcript's own case and punctuation.
// The cold test's reference (another channel) used three words at 78.2% in a bold sans: { words: 3, y: 0.782,
// lead: 0.1, font: 'Inter', weight: 700, size: 72, stroke: 5 }. A group never runs across a comma or a full stop.
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { CaptionStyle, Word } from './types';

export const DEFAULT_CAPTIONS: CaptionStyle = {
  words: 1,
  minHold: 0.65,
  join: 0,
  y: 0.704,
  lead: 0.13,
  font: 'CapSans',
  spacing: -0.015,
  gap: 0,
  weight: 900,
  size: 74,
  color: '#FCFCFA',
  stroke: 6,
  strokeColor: '#080606',
  shadow: '0px 4px 8px rgba(0,0,0,0.55)',
};

interface Group {
  s: number;
  e: number;
  text: string;
}

/** words in groups of `per`, broken at punctuation; a group that would be gone in under minHold takes one more */
function groups(words: Word[], per: number, minHold: number): Group[] {
  const out: Group[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({ s: cur[0].s, e: cur[cur.length - 1].e, text: cur.map((w) => w.w + w.p).join(' ').replace(/["“”]/g, '') });
    cur = [];
  };
  for (let i = 0; i < words.length; i++) {
    cur.push(words[i]);
    if (per > 1 && /[.,!?;:]/.test(words[i].p)) {
      flush();
      continue;
    }
    if (cur.length >= per) {
      const nxt = words[i + 1];
      if (per > 1 && nxt && cur.length < per + 1 && nxt.s - cur[0].s < minHold) continue;
      flush();
    }
  }
  flush();
  return out;
}

const LITTLE = new Set("a an the of to in on for is isn't it it's its he he's his him she her they we i and or but so if that then at by up as was be can can't there's has this with one my me let when".split(' '));

/** One word at a time, except that a word too short to read shares its caption: a little word with the one after it
 *  ("the sea", "of the mountain"), never across punctuation. Picks the cheapest way to cut the whole script. */
function joined(words: Word[], join: number): Group[] {
  const n = words.length;
  const little = (i: number) => LITTLE.has(words[i].w.toLowerCase());
  const stops = (i: number) => /[.,!?;:]/.test(words[i].p);
  const cost = (i: number, k: number) => {
    for (let q = i; q < i + k - 1; q++) if (stops(q)) return Infinity;
    const hold = (i + k < n ? words[i + k].s : words[n - 1].e + 0.6) - words[i].s;
    let c = hold < join ? 4 + (join - hold) * 20 : 0;
    if (k === 2) c += 1 + (little(i) ? 0 : little(i + 1) ? 1.5 : 5);
    if (k === 3) c += 2.4 + (little(i) && little(i + 1) ? 0 : 6);
    return c;
  };
  const best = new Array<number>(n + 1).fill(Infinity);
  const take = new Array<number>(n + 1).fill(1);
  best[n] = 0;
  for (let i = n - 1; i >= 0; i--)
    for (let k = 1; k <= 3 && i + k <= n; k++) {
      const c = cost(i, k) + best[i + k];
      if (c < best[i]) {
        best[i] = c;
        take[i] = k;
      }
    }
  const out: Group[] = [];
  for (let i = 0; i < n; i += take[i]) {
    const g = words.slice(i, i + take[i]);
    out.push({ s: g[0].s, e: g[g.length - 1].e, text: g.map((w) => w.w + w.p).join(' ').replace(/["“”]/g, '') });
  }
  return out;
}

/** the captions of a film, as they come up */
export const captionGroups = (words: Word[], c: CaptionStyle): Group[] => (c.words === 1 && c.join > 0 ? joined(words, c.join) : groups(words, c.words, c.minHold));

export const Captions: React.FC<{ words: Word[]; style?: Partial<CaptionStyle> }> = ({ words, style }) => {
  const c = { ...DEFAULT_CAPTIONS, ...style };
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = frame / fps;
  const gs = React.useMemo(() => captionGroups(words, c), [words, c.words, c.minHold, c.join]);
  let shown: string | null = null;
  for (let i = 0; i < gs.length; i++) {
    const on = gs[i].s - c.lead;
    const off = i + 1 < gs.length ? Math.max(gs[i + 1].s - c.lead, gs[i].e) : gs[i].e + 0.6;
    if (t >= on && t < off) shown = gs[i].text;
  }
  if (!shown) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          left: 40,
          right: 40,
          top: height * c.y,
          transform: 'translateY(-50%)',
          textAlign: 'center',
          fontFamily: c.font,
          fontWeight: c.weight,
          fontSize: c.size,
          letterSpacing: `${c.spacing}em`,
          wordSpacing: `${c.gap}em`,
          color: c.color,
          WebkitTextStroke: c.stroke ? `${c.stroke}px ${c.strokeColor}` : undefined,
          paintOrder: 'stroke fill',
          textShadow: c.shadow,
          whiteSpace: 'nowrap',
        }}
      >
        {shown}
      </div>
    </AbsoluteFill>
  );
};

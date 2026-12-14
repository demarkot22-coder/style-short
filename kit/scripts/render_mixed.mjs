// Render a film in parts of different quality, bundling once, then join them: motion blur (quality 1) only where the
// camera or a prop moves fast enough to show it (whips, joins, a thrown prop, a kicked door), quality 0 elsewhere.
//   node scripts/render_mixed.mjs --id Forger --name final --ranges out/forger/final_ranges.txt [--film forger] [--concurrency 4]
// The ranges file has one part a line, "<from> <to> <quality>", frames inclusive, end to end (scripts/q1_ranges.py
// writes one). Each part is out/<film>/<name>_parts/part_<from>_q<quality>.mp4; a part already on disk is skipped, so
// the same command carries on after an interruption. The join is a stream copy to out/<film>/<name>.mp4: every part
// is encoded with the same settings. Without a GPU, run it with REMOTION_GL=swangle (and under nohup: it takes hours).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';

const args = process.argv.slice(2);
const opt = (name, d) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : d;
};
const id = opt('--id', null);
const name = opt('--name', null);
const rangesFile = opt('--ranges', null);
if (!id || !name || !rangesFile) {
  console.error('Usage: node scripts/render_mixed.mjs --id <composition id> --name <name> --ranges <file> [--film <folder>] [--concurrency 4]');
  process.exit(2);
}
const ranges = fs.readFileSync(rangesFile, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split(/\s+/).map(Number));
const now = () => new Date().toTimeString().slice(0, 5);
try {
  const dir = path.resolve('out', opt('--film', id.toLowerCase()));
  const parts = path.join(dir, `${name}_parts`);
  fs.mkdirSync(parts, { recursive: true });
  const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), publicDir: path.resolve('public') });
  const chromiumOptions = { gl: process.env.REMOTION_GL || 'angle' };
  const list = [];
  let total = null;
  for (const [from, to, q] of ranges) {
    const part = path.join(parts, `part_${String(from).padStart(5, '0')}_q${q}.mp4`);
    list.push(`file '${part}'`);
    if (fs.existsSync(part) && fs.statSync(part).size > 0) {
      console.log(`have ${path.basename(part)}`);
      continue;
    }
    const inputProps = { film: id, quality: q, scale: 1, captions: true, audio: false };
    const composition = await selectComposition({ serveUrl, id, inputProps, chromiumOptions });
    total ??= composition.durationInFrames;
    const tmp = path.join(parts, 'tmp.mp4');
    const t0 = Date.now();
    await renderMedia({
      serveUrl, composition, codec: 'h264', crf: 16, outputLocation: tmp, inputProps, chromiumOptions,
      concurrency: Number(opt('--concurrency', 4)), timeoutInMilliseconds: 180000, frameRange: [from, to],
    });
    fs.renameSync(tmp, part);
    console.log(`part ${from}-${to} q${q} done ${now()} (${((Date.now() - t0) / 1000 / (to - from + 1)).toFixed(1)} s a frame)`);
  }
  const last = ranges[ranges.length - 1][1];
  if (total !== null && last !== total - 1) console.log(`WARNING: the ranges end at ${last}, the film at ${total - 1}`);
  fs.writeFileSync(path.join(parts, 'list.txt'), list.join('\n') + '\n');
  const output = path.join(dir, `${name}.mp4`);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(parts, 'list.txt'), '-c', 'copy', output], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg join failed');
  console.log(`JOINED ${output}`);
} catch (err) {
  console.error(`\nRENDER FAILED: ${err?.stack || err}`);
  process.exit(1);
}

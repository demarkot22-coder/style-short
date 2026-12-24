// Needs playwright (npm install --no-save playwright, then npx playwright install chromium).
// The fast final: full size, motion blur, the captions of src/Captions.tsx (same groups, timing and style) drawn over the
// picture, frames piped to ffmpeg.   node scripts/final.mjs <out.mp4> <first frame> <last frame> [quality 1]
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, a, b, q = 1] = process.argv.slice(2); const js = out + '.js';
await build({ stdin: { contents: `import { Film } from './src/films/doubted/film'; import words from './src/films/doubted/words.json';
  const LEAD = 0.13;
  window.go = async () => {
    for (const [fam,n,wt] of [['Inter','Inter-Bold','700'],['Inter','Inter-Black','900'],['CapSans','ArchivoBlack-Regular','900']]) { const f = new FontFace(fam,'url(/fonts/'+n+'.ttf)',{weight:wt}); await f.load(); document.fonts.add(f); }
    const c = document.createElement('canvas'); window.c = c; window.f = Film.create(c, { width:1080, height:1920, scale:1 });
    const o = document.createElement('canvas'); o.width = 1080; o.height = 1920; window.o = o; window.x = o.getContext('2d'); };
  const cap = (t) => { let s = null; for (let i = 0; i < words.length; i++) { const on = words[i].s - LEAD; const off = i + 1 < words.length ? Math.max(words[i+1].s - LEAD, words[i].e) : words[i].e + 0.6; if (t >= on && t < off) s = (words[i].w + words[i].p).replace(/["\\u201c\\u201d]/g, ''); } return s; };
  window.shot = (i,q) => { const t = i / 30; window.f.frame(t,30,q); const x = window.x; x.drawImage(window.c,0,0); const s = cap(t);
    if (s) { x.save(); x.font = '900 74px CapSans'; x.letterSpacing = '-1.1px'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const y = 1920 * 0.704;
      x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 8; x.shadowOffsetY = 4; x.lineWidth = 9; x.strokeStyle = '#080606'; x.strokeText(s, 540, y); x.shadowColor = 'transparent'; x.fillStyle = '#FCFCFA'; x.fillText(s, 540, y); x.restore(); }
    return window.o.toDataURL('image/jpeg', 0.97); };`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, outfile: js, format: 'iife', loader: { '.json': 'json' }, logLevel: 'error' });
const srv = http.createServer((r, s) => { if (r.url === '/') return s.setHeader('content-type', 'text/html'), s.end('<!doctype html><meta charset=utf-8><body><script src=/b.js></script>');
  const p = r.url === '/b.js' ? js : path.join('public', r.url); fs.existsSync(p) ? s.end(fs.readFileSync(p)) : (s.statusCode = 404, s.end()); }).listen(0);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await br.newPage(); let bad = 0; pg.on('pageerror', (e) => { bad++; console.error('PAGE', e.message); });
await pg.goto(`http://localhost:${srv.address().port}/`); await pg.evaluate(() => window.go());
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-threads', '1', out + '.part.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now(); let n = 0;
for (let i = +a; i <= +b; i++) { const u = await pg.evaluate(([i, q]) => window.shot(i, q), [i, +q]); const buf = Buffer.from(u.split(',')[1], 'base64'); if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); n++; if (n % 20 === 0) console.log(n, ((Date.now() - t0) / 1000 / n).toFixed(2) + ' s/frame'); }
ff.stdin.end(); const code = await new Promise((r) => ff.on('close', r)); await br.close(); srv.close(); fs.rmSync(js);
if (code || bad) process.exit(1); fs.renameSync(out + '.part.mp4', out); console.log('DONE', n);

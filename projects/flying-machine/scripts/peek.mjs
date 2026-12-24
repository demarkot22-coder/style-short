// Quick looks: one page, the film built once, any times (seconds) drawn at a scale.  node scripts/peek.mjs <outdir> <scale> <quality> t t t ...
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, scale, q, ...ts] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
await build({ stdin: { contents: `import { Film } from './src/films/doubted/film';
  window.go = async (w,h) => { for (const [n,wt] of [['Inter-Bold','700'],['Inter-Black','900']]) { const f = new FontFace('Inter','url(/fonts/'+n+'.ttf)',{weight:wt}); await f.load(); document.fonts.add(f); }
    const c = document.createElement('canvas'); document.body.append(c); window.c = c; window.f = Film.create(c, { width:w, height:h, scale:1 }); };
  window.shot = (t,q) => { const a = performance.now(); window.f.frame(t,30,q); const u = window.c.toDataURL('image/jpeg',0.92); return [u, performance.now()-a]; };`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, outfile: path.join(out, 'b.js'), format: 'iife', loader: { '.json': 'json' }, logLevel: 'error' });
const srv = http.createServer((r, s) => { const u = r.url; if (u === '/') return s.setHeader('content-type', 'text/html'), s.end('<!doctype html><meta charset=utf-8><body><script src=/b.js></script>');
  const p = u === '/b.js' ? path.join(out, 'b.js') : path.join('public', u); fs.existsSync(p) ? s.end(fs.readFileSync(p)) : (s.statusCode = 404, s.end()); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.error('PAGE', e.message)); p.on('console', (m) => m.type() === 'error' && console.error(m.text().slice(0, 600)));
const t0 = Date.now(); await p.goto(`http://localhost:${srv.address().port}/`); await p.evaluate(([w, h]) => window.go(w, h), [1080 * scale, 1920 * scale]); console.log('built', ((Date.now() - t0) / 1000).toFixed(1));
for (const t of ts) { const [u, ms] = await p.evaluate(([t, q]) => window.shot(t, q), [+t, +q]); fs.writeFileSync(path.join(out, `t${(+t).toFixed(process.env.F ? 3 : 2).padStart(process.env.F ? 6 : 5, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64')); process.stdout.write(`${t}:${(ms / 1000).toFixed(1)}s `); }
console.log(); await b.close(); srv.close();

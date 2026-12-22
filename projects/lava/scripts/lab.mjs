// A page that stays open and renders any frame of a film in seconds (no Remotion bundle, no new browser per look).
//   node scripts/lab.mjs --port 7788 &                     start it
//   curl "localhost:7788/shot?film=Lava&t=0,1.5,3&w=540&out=out/lab&reload=1"     w: output width (height follows 9:16)
//   curl "localhost:7788/range?film=Lava&from=0&to=299&w=1080&q=1&out=out/lava/frames"    JPEG frames for ffmpeg
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import esbuild from 'esbuild';
// Playwright from this project (npm i -D playwright && npx playwright install chromium), or the one a cloud container has
const { chromium } = (() => {
  for (const at of [import.meta.url, '/opt/node-tools/node_modules/']) {
    try {
      return createRequire(at)('playwright');
    } catch {}
  }
  console.error('This needs Playwright: npm i -D playwright, then npx playwright install chromium');
  process.exit(1);
})();

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const PORT = Number(opt('--port', 7788));
const ROOT = path.resolve('.');
let bundle = '';
async function build() {
  const r = await esbuild.build({ entryPoints: ['src/lab.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', loader: { '.json': 'json' }, logLevel: 'silent', define: { 'process.env.NODE_ENV': '"development"' } });
  bundle = r.outputFiles[0].text;
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--js-flags=--max-old-space-size=4096'] });
let page = null;
let cur = '';
const logs = [];
async function open(film, w, h, scale, reload) {
  const key = `${film}|${w}|${h}|${scale}`;
  if (page && key === cur && !reload) return null;
  if (!bundle || reload) await build();
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width: 400, height: 700 } });
  page.setDefaultTimeout(600000);
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 600)));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(`http://localhost:${PORT}/`);
  const r = await page.evaluate(([f, a, b, s]) => globalThis.lab.init(f, a, b, s), [film, w, h, scale]);
  cur = key;
  return r;
}
let chain = Promise.resolve();
http
  .createServer((req, res) => {
    const u = new URL(req.url, `http://localhost:${PORT}`);
    const p = u.searchParams;
    if (u.pathname === '/') return res.end('<!doctype html><meta charset=utf-8><body style="margin:0"><script src="/bundle.js"></script>');
    if (u.pathname === '/bundle.js') return res.setHeader('content-type', 'text/javascript').end(bundle);
    if (u.pathname.startsWith('/public/')) {
      const f = path.join(ROOT, path.normalize(u.pathname));
      return fs.existsSync(f) ? fs.createReadStream(f).pipe(res) : res.writeHead(404).end();
    }
    chain = chain.then(async () => {
      const t0 = Date.now();
      logs.length = 0;
      try {
        if (u.pathname === '/quit') {
          res.end('bye\n');
          await browser.close();
          process.exit(0);
        }
        const w = Number(p.get('w') ?? 540);
        const h = Math.round((w * 16) / 9);
        const film = p.get('film') ?? 'Lava';
        const info = await open(film, w, h, Number(p.get('scale') ?? 1), p.get('reload') === '1');
        const q = Number(p.get('q') ?? 0);
        const caps = p.get('caps') !== '0';
        const out = path.resolve(p.get('out') ?? 'out/lab');
        fs.mkdirSync(out, { recursive: true });
        const lines = info ? [`built in ${Math.round(info.ms)} ms, ${info.duration.toFixed(2)} s long`] : [];
        if (u.pathname === '/eval') lines.push(await page.evaluate((c) => globalThis.lab.eval(c), p.get('code')));
        if (u.pathname === '/shot') {
          for (const t of p.get('t').split(',').map(Number)) {
            const r = await page.evaluate(([a, b, c]) => globalThis.lab.frame(a, b, c, 'image/jpeg', 0.92), [t, q, caps]);
            const f = path.join(out, `t${t.toFixed(2).padStart(6, '0')}.jpg`);
            fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
            lines.push(`${t} ${Math.round(r.ms)}ms`);
          }
        }
        if (u.pathname === '/range') {
          const step = Number(p.get('step') ?? 1);
          let n = 0;
          for (let i = Number(p.get('from')); i <= Number(p.get('to')); i += step) {
            const f = path.join(out, `f${String(i).padStart(5, '0')}.jpg`);
            if (p.get('resume') === '1' && fs.existsSync(f)) continue;
            const r = await page.evaluate(([a, b, c]) => globalThis.lab.frame(a, b, c, 'image/jpeg', 0.96), [i / 30, q, caps]);
            fs.writeFileSync(f + '.tmp', Buffer.from(r.data, 'base64'));
            fs.renameSync(f + '.tmp', f);
            n++;
          }
          lines.push(`${n} frames`);
        }
        const errs = logs.filter((l) => /error|warn/i.test(l) && !/GPU stall|GL Driver Message|Automatic fallback/.test(l));
        res.end(lines.join('\n') + `\n${((Date.now() - t0) / 1000).toFixed(1)} s\n` + (errs.length ? errs.slice(0, 12).join('\n') + '\n' : ''));
      } catch (e) {
        cur = '';
        res.end(`FAILED ${e?.message ?? e}\n${logs.slice(-12).join('\n')}\n`);
      }
    });
  })
  .listen(PORT, () => console.log(`lab on ${PORT}`));

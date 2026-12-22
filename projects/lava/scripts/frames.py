"""Every frame of a film at full quality, on several cores at once: one preview server (lab.mjs) per core shares out the
frames in short batches. Run it again to carry on where it stopped. Then join them with encode.sh.
  python3 scripts/frames.py Lava out/lava/final [cores=4] [from to]
Each batch first draws the frame before it and throws that away, so nothing carries over from another shot."""
import os, queue, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
film, out = sys.argv[1], sys.argv[2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 4; BATCH = 24
def get(port, path, **q):
    r = urllib.request.urlopen(f'http://localhost:{port}/{path}?{urllib.parse.urlencode(dict(film=film, **q))}', timeout=3000).read().decode()
    if r.startswith('FAILED'): raise RuntimeError(r)
    return r
def up(port):
    try: get(port, 'eval', w=1080, code='1'); return True
    except OSError: return False
mine = []
for p in range(7788, 7788 + n):
    if not up(p): mine.append((p, subprocess.Popen(['node', 'scripts/lab.mjs', '--port', str(p)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)))
for p, _ in mine:
    t = time.time()
    while not up(p):
        if time.time() - t > 120: sys.exit(f'the preview server on port {p} did not start')
        time.sleep(0.5)
info = get(7788, 'eval', w=1080, code='1', reload=1)  # fresh code and word times on every server
total = round(float(info.split(' s long')[0].split()[-1]) * 30)
for p in range(7789, 7788 + n): get(p, 'eval', w=1080, code='1', reload=1)
a, b = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (0, total - 1)
have = lambda f: os.path.exists(f'{out}/f{f:05d}.jpg')
Q = queue.Queue(); t0 = time.time(); fail = []
for f in range(a, b + 1, BATCH):
    if not all(have(k) for k in range(f, min(f + BATCH, b + 1))): Q.put((f, min(f + BATCH - 1, b)))
def work(port):
    with tempfile.TemporaryDirectory() as tmp:
        while True:
            try: s, e = Q.get_nowait()
            except queue.Empty: return
            for attempt in range(2):
                try:
                    if s: get(port, 'shot', w=1080, q=1, t=(s - 1) / 30, out=tmp)
                    get(port, 'range', **{'from': s, 'to': e, 'w': 1080, 'q': 1, 'out': out, 'resume': 1}); break
                except Exception as x: err = f'frames {s}-{e}: {str(x)[:300]}'
            else: fail.append(err); print('PROBLEM', err, flush=True)
            done = sum(have(k) for k in range(a, b + 1)); el = time.time() - t0
            print(f'{done} of {b - a + 1} frames, {el / 60:.1f} min', flush=True)
T = [threading.Thread(target=work, args=(p,)) for p in range(7788, 7788 + n)]
[t.start() for t in T]; [t.join() for t in T]
for p, s in mine:
    try: urllib.request.urlopen(f'http://localhost:{p}/quit', timeout=20).read()
    except OSError: s.kill()
miss = [k for k in range(a, b + 1) if not have(k)]
print(f'ALL DONE: {b - a + 1 - len(miss)} frames in {(time.time() - t0) / 60:.1f} min' if not miss else f'STOPPED: {len(miss)} frames missing, first {miss[:5]}', flush=True)
sys.exit(1 if miss else 0)

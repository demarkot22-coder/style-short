"""One-pass tightening on the sound itself, straight from the untouched take: every cut lies inside silence measured in
two bands (so a soft s, f, th or h is never clipped), and each pause keeps a set length. Nothing is stretched.
words.json moves with the cuts, and a word that follows a silence starts where its sound starts.
(The kit's tighten.py cuts at the speech model's word times, which run up to 90 ms late: it swallowed "a" and the S of "See".)
python -I scripts/retime.py [--apply]     public/lava/voice_orig.wav + words_orig.json -> voice_flat.wav + words.json"""
import os, json, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'; P = R + 'public/lava/'; F = R + 'src/films/lava/'
W = json.load(open(F + 'words_orig.json')); SR = 48000
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', P + 'voice_orig.wav', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(np.float64)
h = SR // 400  # 2.5 ms
def lev(y): return 20 * np.log10(np.sqrt(np.maximum(np.convolve(y ** 2, np.ones(4 * h) / (4 * h), 'same')[::h], 0)) + 1e-9)
full, high = lev(x), lev(sosfiltfilt(butter(4, [3500, 12000], 'band', fs=SR, output='sos'), x))
quiet = (full < -60) & (high < -74)
runs, k = [], 0
while k < len(quiet):
    if quiet[k]:
        e = k
        while e + 1 < len(quiet) and quiet[e + 1]: e += 1
        if (e - k) * h / SR >= 0.03: runs.append((k * h / SR, e * h / SR))
        k = e + 1
    else: k += 1
STOP, COMMA, NONE = 0.13, 0.105, 0.07  # what a full stop, a comma and a plain gap keep
BEAT = {('worried.', "Mine's"): 0.24, ('dead.', 'So'): 0.22, ('doorstep.', 'But'): 0.18, ('cheer.', 'Meanwhile'): 0.15, ('harbor.', 'It'): 0.10}
cuts, onset, ending, used = [], {}, {}, set()
for i in range(len(W) - 1):
    a, b = W[i]['s'] + 0.4 * (W[i]['e'] - W[i]['s']), W[i + 1]['s'] + 0.12
    near = [r for r in runs if r[1] > a and r[0] < b and r not in used]
    if not near: continue
    r = max(near, key=lambda r: r[1] - r[0])
    n = r[1] - r[0]
    w0, w1 = W[i]['w'] + W[i]['p'].replace('"', ''), W[i + 1]['w']
    keep = BEAT.get((w0, w1), (STOP if W[i]['p'][0] in '.!?' else COMMA) if W[i]['p'] else NONE)
    if W[i]['p'] or n > 0.1:  # a real pause, not a closed-lips p or t
        used.add(r); onset[i + 1] = r[1]; ending[i] = r[0]
        if n > keep + 0.02:
            tail = max(keep - 0.055, keep * 0.5)  # up to 55 ms of air before the next word, the rest after this one
            cuts.append((r[0] + tail, r[0] + tail + n - keep, n, keep, w0, w1))
tot = sum(c[1] - c[0] for c in cuts)
print(f'{len(cuts)} cuts, {tot:.2f} s out: {len(x) / SR:.2f} -> {len(x) / SR - tot:.2f} s; loudest sound at a cut {max(max(full[int(c[0] * SR / h)], full[int(c[1] * SR / h)]) for c in cuts):.0f} dB, anywhere inside what goes {max(full[int(c[0] * SR / h):int(c[1] * SR / h) + 1].max() for c in cuts):.0f} dB')
def f(t): return t - sum(min(max(t - c[0], 0), c[1] - c[0]) for c in cuts)
late = [(W[i]['w'], round((W[i]['s'] - o) * 1000)) for i, o in onset.items() if W[i]['s'] - o > 0.03]
early = [(W[i]['w'], round((W[i]['s'] - o) * 1000)) for i, o in onset.items() if W[i]['s'] - o < -0.06]
print('the speech model had these starting late (ms):', late); print('and these early:', early)
N = []
for i, w in enumerate(W):
    s, e = w['s'], w['e']
    if i in onset and (s > onset[i] + 0.03 or s < onset[i] - 0.03): s = onset[i]
    if i in ending: e = min(max(ending[i], s + 0.05), e + 0.2)
    N.append(dict(w, s=round(f(s), 3), e=round(f(e), 3)))
for a, b in zip(N, N[1:]):
    if b['s'] < a['s'] + 0.04: b['s'] = round(a['s'] + 0.04, 3)
    if a['e'] > b['s']: a['e'] = b['s']
    if b['e'] < b['s'] + 0.04: b['e'] = round(b['s'] + 0.04, 3)
G = [(N[i]['w'], N[i + 1]['w'], round(N[i + 1]['s'] - N[i]['e'], 2)) for i in range(len(N) - 1)]
print('gaps over .15 s:', [g for g in G if g[2] > .15], '| words end at', N[-1]['e'])
if '--apply' in sys.argv:
    out, p, xf = [], 0, int(0.005 * SR)
    for c in cuts + [(len(x) / SR, None)]:
        q = int(round(c[0] * SR)); seg = x[p:q].copy()
        if out:  # a 5 ms blend inside the silence
            z = np.linspace(0, 1, xf); out[-1][-xf:] = out[-1][-xf:] * (1 - z) + x[p - xf:p] * z
        out.append(seg)
        if c[1] is not None: p = int(round(c[1] * SR))
    y = np.concatenate(out)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s24le', P + 'voice_flat.wav'], input=y.astype(np.float32).tobytes(), check=True)
    json.dump(N, open(F + 'words.json', 'w'), ensure_ascii=False, indent=1)
    print('written', round(len(y) / SR, 2), 's')

"""reverse-video measure.py's cut detector (pass 1 score and candidate merge) on any clip, so a test render of one join or whip can be checked before the full render: lists the cuts it would call.
python cutscore.py video.mp4 [start_s end_s]"""
import sys, subprocess, numpy as np
from numpy.lib.stride_tricks import sliding_window_view
p = sys.argv[1]; a = float(sys.argv[2]) if len(sys.argv) > 2 else 0; b = float(sys.argv[3]) if len(sys.argv) > 3 else 1e9
W1, H1, FPS = 160, 284, 30
cmd = ['ffmpeg', '-v', 'error', '-ss', str(a), '-i', p] + (['-t', str(b - a)] if b < 1e8 else []) + ['-vf', f'fps={FPS},scale={W1}:{H1}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
raw = subprocess.run(cmd, capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, H1, W1, 3)
d, hd = [0.0], [0.0]
prev = prevh = None
for f in fr:
    g = (f[..., 0] * 0.2126 + f[..., 1] * 0.7152 + f[..., 2] * 0.0722).astype(np.uint8).astype(np.int16)
    q = (f >> 5).astype(np.int32)
    h = np.bincount((q[..., 0] * 64 + q[..., 1] * 8 + q[..., 2]).ravel(), minlength=512).astype(np.float32); h /= h.sum()
    if prev is not None:
        d.append(float(np.abs(g - prev).mean() / 255)); hd.append(float(0.5 * np.abs(h - prevh).sum()))
    prev, prevh = g, h
D, HD = np.array(d[:len(fr)]), np.array(hd[:len(fr)]); N = len(D)
s = D * 2 + HD
win = 12
base = np.median(sliding_window_view(np.pad(s, (win, win), mode='edge'), 2 * win + 1), axis=1)
cand = [t for t in range(1, N) if s[t] >= 0.06 and ((s[t] >= 0.5 and HD[t] >= 0.25) or (s[t] > 3.5 * base[t] + 0.03 and D[t] > 0.02)) and s[t] >= s[max(1, t - 2):min(N, t + 3)].max()]
cuts = []
for t in cand:
    lim = max(0.5 * s[t], 3 * base[t] + 0.02); x = t; y = t
    while x - 1 > 0 and s[x - 1] > lim: x -= 1
    while y + 1 < N and s[y + 1] > lim: y += 1
    if cuts and x <= cuts[-1][2] + 1:
        if s[t] > s[cuts[-1][0]]: cuts[-1][0] = t
        cuts[-1][2] = max(cuts[-1][2], y); continue
    cuts.append([t, x, y])
for t, x, y in cuts: print(f'cut at {a + t / FPS:.3f} s, {y - x + 1} frames, score {s[t]:.3f}')
print('n', len(cuts), 'frames', N)

"""Frame-to-frame check of a folder of frames: sudden jumps that are not cuts (pops), frozen spans, and the look per shot
beside the references' range.   python -I scripts/pops.py out/lava/d1 [fps=30]"""
import sys, glob, json
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
d = sys.argv[1]; fps = 30
P = sorted(glob.glob(d + '/f*.jpg')); idx = [int(p[-9:-4]) for p in P]
def rd(p):
    im = Image.open(p); im.draft('RGB', (270, 480)); im = im.convert('RGB').resize((108, 192), Image.BOX)
    return np.asarray(im, np.float32) / 255
with ThreadPoolExecutor(3) as ex: F = np.stack(list(ex.map(rd, P)))
Y = F @ np.array([.2126, .7152, .0722], np.float32)
mx, mn = F.max(-1), F.min(-1); S = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
D = np.abs(np.diff(F, axis=0)).mean((1, 2, 3))
print(len(P), 'frames', idx[0], '-', idx[-1])
med = np.array([np.median(D[max(0, i - 6):i + 7]) for i in range(len(D))])
print('jumps (time, size, times the neighbourhood):')
row = []
for i in range(len(D)):
    if idx[i + 1] - idx[i] != 1: continue
    nb = max(D[i - 1] if i else 0, D[i + 1] if i + 1 < len(D) else 0)
    if D[i] > 0.035 and D[i] > 2.0 * med[i] and D[i] > 1.6 * nb: row.append(f'{idx[i + 1] / fps:.2f}s {D[i]:.3f} x{D[i] / max(med[i], 1e-4):.1f}')
print('  ' + ' | '.join(row) if row else '  none')
fr = [idx[i + 1] / fps for i in range(len(D)) if D[i] < 0.0012]
print('near-still frames:', len(fr), [round(x, 2) for x in fr[:12]])
print('look: brightness %.3f (refs .395-.441)  black %.3f (.084-.157)  white %.3f (.788-.931)  saturation %.3f (.388-.585)' % (Y.mean(), np.mean([np.percentile(y, 5) for y in Y]), np.mean([np.percentile(y, 95) for y in Y]), S.mean()))
k = max(1, len(P) // 24)
print('per ~%.1f s: ' % (k / fps) + '  '.join(f'{idx[i] / fps:.0f}s {Y[i:i + k].mean():.2f}/{S[i:i + k].mean():.2f}' for i in range(0, len(P), k)))

"""Element motion (what moves in the frame once the camera's own move is taken out) on any clip, as reverse-video's
measure.py computes it per shot: 160 px grey frames, an affine ECC from each frame to the one 3 frames on (10 a second
at 30 fps), the mean absolute residual inside an 8% margin, steps with a correlation under 0.7 dropped. measure.py
then takes the median of the shots' means: lift the quiet shots to move it.
python scripts/emotion.py video.mp4 [start_s end_s]   (keep the window inside one shot: a cut's step is huge)"""
import sys, subprocess, math, numpy as np, cv2
p = sys.argv[1]; a = float(sys.argv[2]) if len(sys.argv) > 2 else 0; b = float(sys.argv[3]) if len(sys.argv) > 3 else 1e9
W1, H1, FPS, K = 160, 284, 30, 3
cmd = ['ffmpeg', '-v', 'error', '-ss', str(a), '-i', p] + (['-t', str(b - a)] if b < 1e8 else []) + ['-vf', f'fps={FPS},scale={W1}:{H1}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
fr = np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, np.uint8).reshape(-1, H1, W1, 3)
G = [(f[..., 0] * 0.2126 + f[..., 1] * 0.7152 + f[..., 2] * 0.0722).astype(np.uint8) for f in fr]
m = int(0.08 * W1)
rows = []
for i in range(K, len(G), K):
    A = np.asarray(G[i - K], np.float32) / 255
    B = np.asarray(G[i], np.float32) / 255
    if np.abs(A - B).mean() < 0.002:
        rows.append((i / FPS, 0.0)); continue
    cx, cy = W1 / 2, H1 / 2
    warp = np.array([[1, 0, 0], [0, 1, 0]], np.float32)
    try:
        cc, warp = cv2.findTransformECC(A, B, warp, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 40, 1e-5), None, 5)
    except cv2.error:
        continue
    if cc < 0.7:
        continue
    al = cv2.warpAffine(np.asarray(G[i], np.float32), warp, (W1, H1), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    rows.append((i / FPS, float(np.abs(al[m:-m, m:-m] - np.asarray(G[i - K], np.float32)[m:-m, m:-m]).mean() / 255)))
if not rows:
    sys.exit('no steps tracked')
t = np.array([r[0] for r in rows]); r = np.array([r[1] for r in rows])
for s in range(int(t.min()), int(t.max()) + 1):
    k = (t >= s) & (t < s + 1)
    if k.any():
        print(f'{a + s:6.1f} s  {r[k].mean():.4f}')
print(f'MEAN {r.mean():.4f} over {len(r)} steps')

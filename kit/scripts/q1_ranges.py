"""Write the ranges file for render_mixed.sh: quality 1 inside the given windows (seconds), quality 0 elsewhere in
parts of at most --chunk frames.
  python scripts/q1_ranges.py <frames> <a-b> [<a-b> ...] [--fps 30] [--chunk 300] > out/<film>/<name>_ranges.txt"""
import sys
args = sys.argv[1:]
opt = lambda k, d: float(args[args.index(k) + 1]) if k in args else d
fps, chunk = opt('--fps', 30), int(opt('--chunk', 300))
N = int(args[0])
wins = sorted((max(0, int(float(a) * fps)), min(N - 1, int(float(b) * fps + 0.999))) for a, b in (w.split('-') for w in args[1:] if '-' in w and not w.startswith('--')))
merged = []
for a, b in wins:
    if merged and a <= merged[-1][1] + 1:
        merged[-1][1] = max(merged[-1][1], b)
    else:
        merged.append([a, b])
out, f = [], 0
for a, b in merged + [[N, N]]:
    if f < a:  # the stretch before the window, in equal parts of at most chunk frames (no 8-frame tail parts:
        k = -(-(a - f) // chunk)  # every part bundles the project again, about a minute)
        for i in range(k):
            e = f + (a - f) // (k - i) - 1
            out.append((f, e, 0)); f = e + 1
    if a < N:
        out.append((a, b, 1)); f = b + 1
print('# from to quality')
for a, b, q in out:
    print(a, b, q)
q1 = sum(b - a + 1 for a, b, q in out if q == 1)
print(f'# {len(out)} parts, {q1} frames at quality 1, {N - q1} at quality 0', file=sys.stderr)

"""Edge-pixel share of PNG stills, as scripts/detail.py measures video frames (1080x1920, top 62%, Canny 80/160)."""
import sys, pathlib, numpy as np, cv2
rows = []
for p in sorted(pathlib.Path(sys.argv[1]).glob('*.png')):
    g = cv2.cvtColor(cv2.resize(cv2.imread(str(p)), (1080, 1920)), cv2.COLOR_BGR2GRAY)[:int(0.62 * 1920)]
    e = (cv2.Canny(g, 80, 160) > 0).mean() * 100
    rows.append(e); print(f'{p.stem} edge {e:.2f}%')
print(f'MEDIAN edge {np.median(rows):.2f}%  mean {np.mean(rows):.2f}%')

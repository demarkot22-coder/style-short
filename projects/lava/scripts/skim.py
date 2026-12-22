"""Contact sheets of a skimmed folder: skim.py <dir> <out prefix> [cols=14] [w=180] [per sheet=42]"""
import sys, glob
from PIL import Image, ImageDraw
d, o = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 14; w = int(sys.argv[4]) if len(sys.argv) > 4 else 180; n = int(sys.argv[5]) if len(sys.argv) > 5 else 42
P = sorted(glob.glob(d + '/f*.jpg')); h = w * 16 // 9
for k in range(0, len(P), n):
    Q = P[k:k + n]; S = Image.new('RGB', (cols * (w + 4), ((len(Q) + cols - 1) // cols) * (h + 4)), 'white')
    for i, p in enumerate(Q):
        x, y = (i % cols) * (w + 4), (i // cols) * (h + 4); S.paste(Image.open(p).resize((w, h), Image.LANCZOS), (x, y))
        ImageDraw.Draw(S).text((x + 3, y + 2), f'{int(p[-9:-4]) / 30:.1f}', fill='yellow', stroke_width=2, stroke_fill='black')
    S.save(f'{o}{k // n}.jpg', quality=88); print(f'{o}{k // n}.jpg', S.size)

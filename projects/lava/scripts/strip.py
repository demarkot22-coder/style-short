"""Frames from a folder, in a grid with their times: python -I scripts/strip.py <dir> <out.jpg> <from s> <to s> [step frames=6] [cols=10] [w=240]"""
import sys, os
from PIL import Image, ImageDraw
d, out, a, b = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
st, cols, w = (int(x) for x in (sys.argv[5:8] + ['6', '10', '240'][len(sys.argv[5:8]):]))
L = [i for i in range(round(a * 30), round(b * 30) + 1, st) if os.path.exists(f'{d}/f{i:05d}.jpg')]
h = round(w * 16 / 9); W = Image.new('RGB', (cols * (w + 4), -(-len(L) // cols) * (h + 4)), 'white'); q = ImageDraw.Draw(W)
for k, i in enumerate(L):
    im = Image.open(f'{d}/f{i:05d}.jpg'); im.draft('RGB', (w, h)); x, y = (k % cols) * (w + 4), (k // cols) * (h + 4)
    W.paste(im.convert('RGB').resize((w, h), Image.LANCZOS), (x, y)); q.text((x + 4, y + 3), f'{i / 30:.2f}', fill='yellow', stroke_width=2, stroke_fill='black')
W.save(out, quality=88); print(out, W.size, len(L))

"""Contact sheet from the preview server: python3 scripts/look.py out.jpg "t1,t2,..." [width=360] [cols=6] [reload=1] [extra query]"""
import sys, urllib.request, urllib.parse, os
from PIL import Image, ImageDraw
out, ts = sys.argv[1], sys.argv[2]
w = int(sys.argv[3]) if len(sys.argv) > 3 else 360
cols = int(sys.argv[4]) if len(sys.argv) > 4 else 6
rl = sys.argv[5] if len(sys.argv) > 5 else '1'
extra = sys.argv[6] if len(sys.argv) > 6 else ''
d = 'out/lab/s'
r = urllib.request.urlopen(f'http://localhost:7788/shot?film=Lava&t={ts}&w={w}&out={d}&reload={rl}&{extra}', timeout=280).read().decode()
print(' | '.join(r.strip().split('\n')))
L = [float(x) for x in ts.split(',')]
ims = [Image.open(f'{d}/t{t:06.2f}.jpg') for t in L]
h = ims[0].size[1]
rows = (len(L) + cols - 1) // cols
S = Image.new('RGB', (cols * (w + 6), rows * (h + 6)), 'white')
for i, im in enumerate(ims):
    x, y = (i % cols) * (w + 6), (i // cols) * (h + 6)
    S.paste(im, (x, y))
    ImageDraw.Draw(S).text((x + 6, y + 4), f'{L[i]:.2f}', fill='yellow', stroke_width=2, stroke_fill='black')
S.save(out, quality=90)

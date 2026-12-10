"""Cut a line-art character off a painted sky/cloud background.

Usage: python -I tools/skycut.py <in.jpg> <out.png>

Anime art outlines the figure in dark ink, so the background is the region that grows from the
image border through soft colour changes without crossing a dark or sharp edge. Enclosed pockets of
clear sky (between an arm and the body) are cleared too. Output is the full-size RGBA cut-out,
cropped to the figure.
"""
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
a = np.asarray(im).astype(np.int16)
h, w, _ = a.shape
lum = (a[..., 0] * 3 + a[..., 1] * 6 + a[..., 2]) // 10
# local contrast: biggest channel jump to the right/down neighbour
gx = np.zeros((h, w), np.int16); gy = np.zeros((h, w), np.int16)
gx[:, :-1] = np.abs(a[:, 1:] - a[:, :-1]).sum(2)
gy[:-1, :] = np.abs(a[1:, :] - a[:-1, :]).sum(2)
grad = np.maximum(gx, gy)
barrier = (lum < 120) | (grad > 70)
# close one-pixel gaps in the outline
b = Image.fromarray((barrier * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
barrier = np.asarray(b) > 0

bg = np.zeros((h, w), bool)
q = deque()
for x in range(w):
    q.append((0, x)); q.append((h - 1, x))
for y in range(h):
    q.append((y, 0)); q.append((y, w - 1))
while q:
    y, x = q.popleft()
    if bg[y, x] or barrier[y, x]:
        continue
    bg[y, x] = True
    if y > 0: q.append((y - 1, x))
    if y < h - 1: q.append((y + 1, x))
    if x > 0: q.append((y, x - 1))
    if x < w - 1: q.append((y, x + 1))

# enclosed pockets that are clearly sky (cyan/blue, bright): clear them
r, g, bl = a[..., 0], a[..., 1], a[..., 2]
skyish = (bl > r + 18) & (g > r + 12) & (lum > 140)
seen = bg | barrier
for sy in range(0, h, 2):
    for sx in range(0, w, 2):
        if seen[sy, sx]:
            continue
        comp = []; q2 = deque([(sy, sx)])
        while q2:
            y, x = q2.popleft()
            if seen[y, x]:
                continue
            seen[y, x] = True; comp.append((y, x))
            if y > 0: q2.append((y - 1, x))
            if y < h - 1: q2.append((y + 1, x))
            if x > 0: q2.append((y, x - 1))
            if x < w - 1: q2.append((y, x + 1))
        if len(comp) > 150:
            ys, xs = zip(*comp)
            if skyish[ys, xs].mean() > 0.7:
                bg[ys, xs] = True

# keep only the figure: the largest connected piece of foreground (drops stray cloud outlines).
# Thin bridges (a cloud line touching a helmet) are cut by labelling an eroded mask, then grown back.
fg_full = ~bg
fg = np.asarray(Image.fromarray((fg_full * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7))) > 0
lab = np.zeros((h, w), np.int32); best, bestn, n = 0, 0, 0
for sy in range(h):
    for sx in range(w):
        if not fg[sy, sx] or lab[sy, sx]:
            continue
        n += 1; cnt = 0; q3 = deque([(sy, sx)])
        while q3:
            y, x = q3.popleft()
            if lab[y, x] or not fg[y, x]:
                continue
            lab[y, x] = n; cnt += 1
            if y > 0: q3.append((y - 1, x))
            if y < h - 1: q3.append((y + 1, x))
            if x > 0: q3.append((y, x - 1))
            if x < w - 1: q3.append((y, x + 1))
        if cnt > bestn:
            best, bestn = n, cnt
core = Image.fromarray(((lab == best) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11))
bg = ~(fg_full & (np.asarray(core) > 0))

# the barrier band touching the background is the outline's outer half: keep it, then grow bg by 1 to trim halo
mask = Image.fromarray(((~bg) * 255).astype(np.uint8))
mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
# drop small specks left in the sky
m = np.asarray(mask).copy()
out = im.convert('RGBA'); out.putalpha(Image.fromarray(m))
box = Image.fromarray(m).point(lambda v: 255 if v > 40 else 0).getbbox()
out.crop(box).save(dst)
print(dst, out.crop(box).size, 'bg %.0f%%' % (bg.mean() * 100))

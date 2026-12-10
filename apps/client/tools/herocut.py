"""Cut a painted hero off its sky background, ground included, with OpenCV GrabCut.

Usage: python -I tools/herocut.py <in.jpg> <out.png> [--ground=<fraction>] [--rock] [--fg=boxes] [--sure=boxes] [--guide=small.png] [--mirror]

1. The sky: everything reachable from the border without crossing a dark ink line or a sharp edge
   (same idea as skycut.py) is certain background.
2. --ground=0.8: the image has rock or grass under the feet. The bottom rows from that height down,
   and the grass/rock band along the bottom edge, are marked as likely background so GrabCut learns
   the ground's colours and separates boots from it.
3. GrabCut refines the figure's edge from colour models of figure and background; the largest piece
   is kept and the edge feathered. Output: the RGBA cut-out cropped to the figure.
"""
import sys
import numpy as np
import cv2

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in sys.argv[1:] if a.startswith('--'))
src, dst = args[0], args[1]
img = cv2.imread(src)
img = cv2.resize(img, (img.shape[1] // 2, img.shape[0] // 2), interpolation=cv2.INTER_AREA)
h, w = img.shape[:2]
a = img.astype(np.int16)
lum = (a[..., 2] * 3 + a[..., 1] * 6 + a[..., 0]) // 10
gx = np.zeros((h, w), np.int16); gy = np.zeros((h, w), np.int16)
gx[:, :-1] = np.abs(a[:, 1:] - a[:, :-1]).sum(2)
gy[:-1, :] = np.abs(a[1:, :] - a[:-1, :]).sum(2)
barrier = ((lum < 110) | (np.maximum(gx, gy) > 70)).astype(np.uint8)
barrier = cv2.dilate(barrier, np.ones((3, 3), np.uint8))

# sky = open regions touching the top or side borders (not the bottom when there is ground)
ground = float(opts.get('ground', 0))


def boxes(spec):
    m = np.zeros((h, w), bool)
    for box in filter(None, spec.split(';')):
        x0, y0b, x1, y1 = (float(v) for v in box.split(','))
        m[int(y0b * h): int(y1 * h), int(x0 * w): int(x1 * w)] = True
    return m

n, lab = cv2.connectedComponents((1 - barrier).astype(np.uint8), connectivity=4)
edge = set(np.unique(lab[0, :])) | set(np.unique(lab[:, 0])) | set(np.unique(lab[:, -1]))
if not ground:
    edge |= set(np.unique(lab[-1, :]))
edge.discard(0)
sky = np.isin(lab, list(edge))
# big enclosed pockets of plain sky (between arm and body)
b, g, r = a[..., 0], a[..., 1], a[..., 2]
skyish = (b > r + 18) & (g > r + 8) & (lum > 140)
for i in range(1, n):
    if i in edge:
        continue
    comp = lab == i
    cnt = int(comp.sum())
    if cnt > 400 and skyish[comp].mean() > 0.75:
        sky |= comp

mask = np.full((h, w), cv2.GC_PR_FGD, np.uint8)
mask[cv2.erode(sky.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = cv2.GC_BGD
mask[sky & (mask != cv2.GC_BGD)] = cv2.GC_PR_BGD
if ground:
    y0 = int(h * ground)
    low = np.zeros((h, w), bool); low[y0:, :] = True
    mask[low & (mask == cv2.GC_PR_FGD)] = cv2.GC_PR_BGD
    # the bottom edge and the lower corners are ground for sure
    mask[h - 4:, :] = cv2.GC_BGD
    mask[y0:, : w // 8] = cv2.GC_BGD
    mask[y0:, w - w // 8:] = cv2.GC_BGD
    if 'rock' in opts:
        # --rock: sandy rock under the feet. Below the ground line, dull tan is ground for sure; bright gold
        # (saturated) and white/steel (unsaturated, bright) are kept for GrabCut to decide.
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.int16)
        hh_, ss, vv = hsv[..., 0], hsv[..., 1], hsv[..., 2]
        rock = (hh_ <= 26) & (ss > 45) & (ss < 150) & (vv < 225)
        rock = cv2.morphologyEx(rock.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
        mask[low & rock & ~boxes(opts.get('fg', ''))] = cv2.GC_BGD
# --fg=x0,y0,x1,y1[;...] (fractions of the picture): boxes that are probably figure (boots standing on rock).
# The ground rules skip them and GrabCut finds the edge along the ink outline inside.
fgbox = boxes(opts.get('fg', ''))
mask[fgbox & (mask != cv2.GC_BGD)] = cv2.GC_PR_FGD
# --sure=...: same box format, small seeds that are figure for certain (a toe the rock colours hide).
mask[boxes(opts.get('sure', ''))] = cv2.GC_FGD
# --guide=<png>: a small RGBA cut-out of the same picture (e.g. a background-remover preview). Its
# alpha, scaled up, replaces every rule above: well inside = figure, well outside = background,
# and GrabCut works out the exact edge in the band between.
if 'guide' in opts:
    gimg = cv2.imread(opts['guide'], cv2.IMREAD_UNCHANGED)
    ga = cv2.resize(gimg[..., 3], (w, h), interpolation=cv2.INTER_LINEAR) > 128
    k = max(3, w // 60)
    inner = cv2.erode(ga.astype(np.uint8), np.ones((k, k), np.uint8)) > 0
    outer = cv2.dilate(ga.astype(np.uint8), np.ones((k, k), np.uint8)) > 0
    mask[:] = cv2.GC_PR_BGD
    mask[ga] = cv2.GC_PR_FGD
    mask[inner] = cv2.GC_FGD
    mask[~outer] = cv2.GC_BGD
    sky[:] = ~outer
bgd = np.zeros((1, 65), np.float64); fgd = np.zeros((1, 65), np.float64)
cv2.grabCut(img, mask, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
fg = ((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)).astype(np.uint8)
# keep the largest piece (drops cloud outlines and ground crumbs)
fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
n2, lab2, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
if n2 > 1:
    best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    keep = lab2 == best
    # small detached bits close to the figure (a floating ribbon, a dagger) stay if big enough
    for i in range(1, n2):
        if i != best and stats[i, cv2.CC_STAT_AREA] > 600:
            keep |= lab2 == i
    fg = keep.astype(np.uint8)
# fill holes that are not sky
holes = (fg == 0) & ~sky
n3, lab3, st3, _ = cv2.connectedComponentsWithStats(holes.astype(np.uint8), connectivity=4)
for i in range(1, n3):
    x, y, ww, hh, area = st3[i]
    if x > 0 and y > 0 and x + ww < w and y + hh < h and area < 3000 and not ground:
        fg[lab3 == i] = 1
alpha = cv2.GaussianBlur(cv2.erode(fg * 255, np.ones((2, 2), np.uint8)), (3, 3), 0.8)
out = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
out[..., 3] = alpha
ys, xs = np.where(alpha > 40)
out = out[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1]
if 'mirror' in opts:
    out = out[:, ::-1]
cv2.imwrite(dst, out)
print(dst, out.shape[1], 'x', out.shape[0])

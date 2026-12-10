"""Head-and-shoulders portrait from a cut-out hero sprite (160x240, feet at 228).

Usage: python tools/heroface.py src/art/people/hero-kael.webp src/art/people/hero-kael-face.webp [dx]
(dx: optional sideways nudge as a fraction of the crop, e.g. 0.15 when long hair pulls the centre off the face)
Finds the top of the figure, centres on the head and saves a 192x192 square.
"""
import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA')
a = im.getchannel('A')
w, h = im.size
top = next(y for y in range(h) if a.crop((0, y, w, y + 1)).getextrema()[1] > 60)
bot = max(y for y in range(h) if a.crop((0, y, w, y + 1)).getextrema()[1] > 60)
fig = bot - top
# the head's centre: weighted x of opaque pixels in the top eighth of the figure
band = a.crop((0, top, w, top + max(8, fig // 8)))
xs = [x for x in range(w) for y in range(band.height) if band.getpixel((x, y)) > 60]
cx = sum(xs) / len(xs) if xs else w / 2
side = int(fig * 0.4)
x0 = int(cx - side / 2 + (float(sys.argv[3]) if len(sys.argv) > 3 else 0) * side)
y0 = max(0, top - int(side * 0.06))
out = Image.new('RGBA', (side, side), (0, 0, 0, 0))
out.paste(im.crop((x0, y0, x0 + side, y0 + side)), (0, 0))
out = out.resize((192, 192), Image.LANCZOS)
out.save(dst, 'WEBP', quality=88, method=6)
print(dst, out.size)

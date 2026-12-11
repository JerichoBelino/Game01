"""Turn a painted creature on a plain light background into a game sprite.

Usage: python -I tools/cutout.py <in.png> <out.png> [--mirror] [--keep-pockets] [--pale]

--keep-pockets keeps enclosed background-coloured areas (for white-bodied creatures).
--pale is for white or pale-furred creatures: a tight tolerance and no ground-shadow rule, so light fur is kept.

Removes the background by flood-filling from the borders (so light areas inside
the creature stay opaque), feathers the edge, crops to the creature and places it
on a 200x200 canvas with its feet at y=176 (the battle sprite origin).
"""
import sys
from collections import deque
from PIL import Image, ImageFilter

def main(src: str, dst: str, mirror: bool, pockets: bool = True) -> None:
    im = Image.open(src).convert('RGBA')
    if im.width < 400:  # upscale small previews first so the edge stays smooth
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    w, h = im.size
    px = im.load()
    bg = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    br = sum(c[0] for c in bg) / 4; bgc = sum(c[1] for c in bg) / 4; bb = sum(c[2] for c in bg) / 4

    def dist(c):
        return abs(c[0] - br) + abs(c[1] - bgc) + abs(c[2] - bb)

    TOL = 26 if PALE else 60
    seen = bytearray(w * h)
    mask = Image.new('L', (w, h), 255)
    mp = mask.load()
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        c = px[x, y]
        low = y > h * 0.72
        greyish = max(c[:3]) - min(c[:3]) < (30 if low else 22) and sum(c[:3]) > 3 * (130 if low else 168)  # pale ground shadow
        if dist(c) > TOL and (PALE or not greyish):
            continue
        mp[x, y] = 0
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    # enclosed pockets of pure background (gaps between wings, smoke loops): clear large ones
    seen2 = bytearray(w * h)
    for sy in range(h if pockets else 0):
        for sx in range(w):
            i0 = sy * w + sx
            if seen2[i0] or mp[sx, sy] == 0 or dist(px[sx, sy]) > 24:
                continue
            comp = []; q2 = deque([(sx, sy)])
            while q2:
                x, y = q2.popleft(); i = y * w + x
                if seen2[i]: continue
                seen2[i] = 1
                if mp[x, y] == 0 or dist(px[x, y]) > 24: continue
                comp.append((x, y))
                if x > 0: q2.append((x - 1, y))
                if x < w - 1: q2.append((x + 1, y))
                if y > 0: q2.append((x, y - 1))
                if y < h - 1: q2.append((x, y + 1))
            if len(comp) > (w * h) // 900:
                for x, y in comp: mp[x, y] = 0
    # feather: shrink one pixel then blur so no light halo remains
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    im.putalpha(mask)
    # pull the light fringe toward the creature's own colour
    bbox = mask.point(lambda a: 255 if a > 40 else 0).getbbox()
    if not bbox:
        raise SystemExit('nothing left after cutout')
    im = im.crop(bbox)
    if mirror:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if PERSON:
        # people: 160x240 frame (the 80x120 sprite at 2x), feet at y=228
        SW, SH, FEET, MAXW, MAXH = 160, 240, 228, 156, 222
    else:
        SW, SH, FEET, MAXW, MAXH = 200, 200, 176, 188, 170
    k = min(MAXW / im.width, MAXH / im.height)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    out = Image.new('RGBA', (SW, SH), (0, 0, 0, 0))
    out.paste(im, ((SW - im.width) // 2, FEET - im.height), im)
    out.save(dst, 'WEBP', quality=86, method=6) if dst.endswith('.webp') else out.save(dst, optimize=True)
    print(dst, out.size)

PERSON = '--person' in sys.argv
PALE = '--pale' in sys.argv

if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    main(a[0], a[1], '--mirror' in sys.argv, '--keep-pockets' not in sys.argv)

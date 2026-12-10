"""Turn a small painted scene into a soft arena backdrop (seen far below, out of focus).

Usage: python -I tools/backdrop.py <in.png> <out.webp>
"""
import sys
from PIL import Image, ImageFilter

im = Image.open(sys.argv[1]).convert('RGB')
k = max(1, round(800 / im.width))
im = im.resize((im.width * k, im.height * k), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2))
im.save(sys.argv[2], 'WEBP', quality=82)
print(sys.argv[2], im.size)

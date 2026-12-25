#!/usr/bin/env python3
"""Create ascended card art from the Stage 3 art.

Every normal card gets its own image: the Stage 3 picture with a warm gold and
white aura, a bright inner ring and sparkles. This keeps the existing painted
style and makes the Ascended form look clearly stronger.
"""
import hashlib
import math
import os
import sys
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

SIZE = 256
SRC_DIR = os.path.join('app', 'images', 'evolved3')
OUT_DIR = os.path.join('app', 'images', 'ascended')


def radial_glow(color, outer=1.0):
    # A hollow halo: dark in the middle so the creature stays sharp, bright in a
    # ring around it, and soft at the edge.
    small = 96
    layer = Image.new('RGB', (small, small), (0, 0, 0))
    draw = ImageDraw.Draw(layer)
    c = small // 2
    for i in range(c, 0, -1):
        t = i / c
        k = (math.sin(math.pi * t) ** 1.25) * outer
        draw.ellipse((c - i, c - i, c + i, c + i), fill=tuple(int(ch * k) for ch in color))
    layer = layer.filter(ImageFilter.GaussianBlur(2))
    return layer.resize((SIZE, SIZE), Image.BICUBIC).filter(ImageFilter.GaussianBlur(8))


def make_ascended(src_path, card_id):
    base = Image.open(src_path).convert('RGB')
    if base.size != (SIZE, SIZE):
        base = base.resize((SIZE, SIZE), Image.LANCZOS)
    base = ImageEnhance.Color(base).enhance(1.22)
    base = ImageEnhance.Contrast(base).enhance(1.07)
    base = ImageEnhance.Brightness(base).enhance(1.03)

    seed = int(hashlib.sha256(card_id.encode('utf-8')).hexdigest()[:8], 16)

    # Warm aura behind/around the creature: gold at the edge, soft white in the middle.
    aura = ImageChops.screen(
        radial_glow((255, 186, 52), 0.95),
        radial_glow((255, 238, 186), 0.55),
    )
    aura = ImageChops.offset(aura, ((seed % 9) - 4), (((seed >> 4) % 9) - 4))
    out = ImageChops.screen(base, aura)

    # Bright gold edge and inner ring, blurred first as a glow then drawn crisp.
    glow = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.rounded_rectangle((5, 5, SIZE - 6, SIZE - 6), radius=28, outline=(255, 214, 100), width=12)
    gd.rounded_rectangle((20, 20, SIZE - 21, SIZE - 21), radius=20, outline=(255, 246, 210), width=5)
    glow = glow.filter(ImageFilter.GaussianBlur(8))
    out = ImageChops.screen(out, glow)

    crisp = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    cd = ImageDraw.Draw(crisp)
    cd.rounded_rectangle((4, 4, SIZE - 5, SIZE - 5), radius=28, outline=(255, 224, 128), width=2)
    cd.rounded_rectangle((19, 19, SIZE - 20, SIZE - 20), radius=20, outline=(255, 250, 224), width=1)

    # Sparkles: small four-point stars, extra bright near the edge.
    spark = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    sd = ImageDraw.Draw(spark)
    spark_glow = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    sgd = ImageDraw.Draw(spark_glow)
    for i in range(22):
        h = hashlib.sha256(f'{card_id}:{i}'.encode('utf-8')).hexdigest()
        x = 14 + int(h[0:2], 16) % (SIZE - 28)
        y = 14 + int(h[2:4], 16) % (SIZE - 28)
        # Keep most sparkles out of the very middle so the creature stays clear.
        if 70 < x < 186 and 70 < y < 186 and i % 3 != 0:
            x = 12 + (x * 7) % 26 if i % 2 else SIZE - 12 - (x * 7) % 26
        r = 3 + int(h[4:6], 16) % 5
        color = (255, 250, 226) if i % 3 else (255, 220, 120)
        sd.line((x - r, y, x + r, y), fill=color, width=1)
        sd.line((x, y - r, x, y + r), fill=color, width=1)
        sd.line((x - r // 2, y - r // 2, x + r // 2, y + r // 2), fill=color, width=1)
        sd.line((x - r // 2, y + r // 2, x + r // 2, y - r // 2), fill=color, width=1)
        sgd.ellipse((x - r, y - r, x + r, y + r), fill=tuple(int(ch * 0.65) for ch in color))
    spark_glow = spark_glow.filter(ImageFilter.GaussianBlur(4))
    out = ImageChops.screen(out, spark_glow)
    out = ImageChops.screen(out, spark)
    out = ImageChops.screen(out, crisp)
    # Tiny highlight shine at the top left.
    shine = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    shd = ImageDraw.Draw(shine)
    shd.arc((10, 10, SIZE - 11, SIZE - 11), start=200, end=270, fill=(255, 250, 220), width=3)
    out = ImageChops.screen(out, shine.filter(ImageFilter.GaussianBlur(1)))
    out = ImageEnhance.Contrast(out).enhance(1.09)
    out = ImageEnhance.Color(out).enhance(1.08)
    return out


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    os.makedirs(OUT_DIR, exist_ok=True)
    names = sorted(f[:-4] for f in os.listdir(SRC_DIR) if f.endswith('.jpg'))
    made = 0
    for card_id in names:
        if limit and made >= limit:
            break
        src = os.path.join(SRC_DIR, f'{card_id}.jpg')
        out = make_ascended(src, card_id)
        out.save(os.path.join(OUT_DIR, f'{card_id}.jpg'), 'JPEG', quality=82, optimize=True, progressive=True)
        made += 1
    print('ascended art made', made)


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Create stage-3 evolved card art from the base painted card art.
Each picture keeps the creature and scene, adds a radiant golden aura, an ornate
crown frame and sparkles. Batched by index range for commits.
Usage: make_stage3.py <cards-dir> <out-dir> [start] [end]
"""
import sys, os, json, math, random
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

def make_stage3(im, seed):
    rnd = random.Random(seed)
    size = im.size[0]
    out = ImageEnhance.Color(im).enhance(1.22)
    out = ImageEnhance.Brightness(out).enhance(1.07)
    out = ImageEnhance.Contrast(out).enhance(1.06)
    # Radiant aura: warm top glow plus soft rotating light rays.
    aura = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ad = ImageDraw.Draw(aura)
    cx, cy = size // 2, int(size * 0.48)
    for k in range(16):
        ang = k * (math.pi * 2 / 16) + 0.2
        r1, r2 = 30, size
        x1, y1 = cx + math.cos(ang) * r1, cy + math.sin(ang) * r1
        x2, y2 = cx + math.cos(ang) * r2, cy + math.sin(ang) * r2
        ad.line([x1, y1, x2, y2], fill=(255, 226, 140, 30), width=12)
    aura = aura.filter(ImageFilter.GaussianBlur(10))
    out = Image.alpha_composite(out.convert('RGBA'), aura)
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for i in range(12):
        rad = int(size * (0.85 - i * 0.055))
        a = 8 + i * 4
        gd.ellipse([cx - rad, -rad, cx + rad, rad + rad // 2], fill=(255, 210, 105, a))
    glow = glow.filter(ImageFilter.GaussianBlur(14))
    out = Image.alpha_composite(out, glow)
    d = ImageDraw.Draw(out)
    # Ornate golden frame: dark edge, gold band, bright inner bevel.
    layers = [(2, (92, 58, 10, 255), 7), (4, (255, 196, 64, 255), 5), (7, (255, 240, 175, 255), 2), (9, (196, 132, 30, 255), 2)]
    for inset, col, w in layers:
        d.rounded_rectangle([inset, inset, size - 1 - inset, size - 1 - inset], radius=24 - inset, outline=col, width=w)
    # Corner gems.
    for gx, gy in [(18, 18), (size - 19, 18), (18, size - 19), (size - 19, size - 19)]:
        d.ellipse([gx - 5, gy - 5, gx + 5, gy + 5], fill=(255, 226, 120, 255), outline=(110, 70, 15, 255), width=2)
        d.ellipse([gx - 2, gy - 2, gx + 1, gy + 1], fill=(255, 255, 235, 255))
    # Small golden crown at the top centre.
    cxk, cyk = size // 2, 12
    d.polygon([(cxk - 16, cyk + 14), (cxk - 18, cyk - 2), (cxk - 8, cyk + 6), (cxk, cyk - 6), (cxk + 8, cyk + 6), (cxk + 18, cyk - 2), (cxk + 16, cyk + 14)],
              fill=(255, 214, 82, 255), outline=(110, 70, 15, 255))
    d.rectangle([cxk - 15, cyk + 11, cxk + 15, cyk + 16], fill=(255, 240, 170, 255), outline=(110, 70, 15, 255))
    for jx in (-10, 0, 10):
        d.ellipse([cxk + jx - 2, cyk + 10, cxk + jx + 2, cyk + 14], fill=(255, 90, 120, 255))
    # Sparkles.
    for _ in range(16):
        x = rnd.randint(18, size - 22)
        y = rnd.randint(24, size - 22)
        r = rnd.choice([3, 4, 5, 6, 8])
        col = rnd.choice([(255, 255, 255, 240), (255, 243, 190, 240), (255, 226, 120, 230), (255, 190, 230, 220)])
        d.line([x - r, y, x + r, y], fill=col, width=2)
        d.line([x, y - r, x, y + r], fill=col, width=2)
        if r >= 5:
            d.line([x - 2, y - 2, x + 2, y + 2], fill=col, width=1)
            d.line([x - 2, y + 2, x + 2, y - 2], fill=col, width=1)
        d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=(255, 255, 255, 255))
    return out.convert('RGB')

def main():
    cards_dir, out_dir = sys.argv[1], sys.argv[2]
    start = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    end = int(sys.argv[4]) if len(sys.argv) > 4 else 10 ** 9
    cards = json.load(open('/tmp/normal500.json'))
    os.makedirs(out_dir, exist_ok=True)
    made = 0
    for i, c in enumerate(cards):
        if i < start or i >= end:
            continue
        src = os.path.join(cards_dir, c['id'] + '.jpg')
        im = Image.open(src).convert('RGB')
        ev = make_stage3(im, __import__("zlib").crc32(c["id"].encode()))
        ev.save(os.path.join(out_dir, c['id'] + '.jpg'), 'JPEG', quality=82, optimize=True, progressive=True)
        made += 1
    print('stage3 made', made)

if __name__ == '__main__':
    main()

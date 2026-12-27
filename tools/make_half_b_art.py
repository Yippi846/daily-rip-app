#!/usr/bin/env python3
"""Make art for the Half B cards (tools/half_b_cards.json).

Base art is derived from the 580 original hand-drawn cards: hue shift, mirror,
zoom and a soft tint, so each new card has its own picture in the same style.
Stage 2, Stage 3 and Ascended use the same rules as the existing cards.

Usage: make_half_b_art.py [start] [end] [out_root]
Writes app/images/cards, evolved, evolved3 and ascended for the new card ids.
"""
import hashlib
import json
import os
import random
import sys
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS_JSON = os.path.join(ROOT, 'tools', 'half_b_cards.json')
SRC_DIR = os.path.join(ROOT, 'app', 'images', 'cards')
SPECIAL = {
    'freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon',
    'sushi-loser', 'season-crown',
}
SIZE = 256


def seed_for(text):
    return int(hashlib.sha256(text.encode('utf-8')).hexdigest()[:12], 16)


def shift_hue(im, delta):
    hsv = im.convert('HSV')
    h, s, v = hsv.split()
    h = h.point(lambda x: (x + delta) % 256)
    return Image.merge('HSV', (h, s, v)).convert('RGB')


def derive_base(src_path, card_id):
    im = Image.open(src_path).convert('RGB')
    if im.size != (SIZE, SIZE):
        im = im.resize((SIZE, SIZE), Image.LANCZOS)
    seed = seed_for(card_id + ':base')
    rnd = random.Random(seed)

    # Hue shift well away from the source so the colours read as a new creature.
    delta = 20 + seed % 216
    im = shift_hue(im, delta)

    # Mirror most cards, and vary the crop/zoom a little.
    flip_h = seed % 2 == 0
    flip_v = (seed >> 1) % 3 == 0
    if flip_h:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if flip_v:
        im = im.transpose(Image.FLIP_TOP_BOTTOM)

    inset = 4 + (seed % 13)
    if inset:
        crop = (inset, inset, SIZE - inset, SIZE - inset)
        im = im.crop(crop).resize((SIZE, SIZE), Image.LANCZOS)

    # Soft colour grade: saturation/brightness/contrast plus a light tint wash.
    im = ImageEnhance.Color(im).enhance(1.12 + rnd.random() * 0.22)
    im = ImageEnhance.Contrast(im).enhance(1.03 + rnd.random() * 0.08)
    im = ImageEnhance.Brightness(im).enhance(0.97 + rnd.random() * 0.09)

    tint = Image.new('RGB', (SIZE, SIZE), (rnd.randint(120, 255), rnd.randint(90, 220), rnd.randint(90, 255)))
    grad = Image.new('L', (SIZE, SIZE), 0)
    gd = ImageDraw.Draw(grad)
    corner = rnd.choice([(0, 0), (SIZE, 0), (0, SIZE), (SIZE, SIZE)])
    gd.ellipse((corner[0] - 190, corner[1] - 190, corner[0] + 190, corner[1] + 190), fill=62)
    grad = grad.filter(ImageFilter.GaussianBlur(48))
    im = Image.composite(ImageChops.soft_light(im, tint), im, grad)

    # Thin soft edge frame so the picture reads as one finished card image.
    frame = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    fd = ImageDraw.Draw(frame)
    edge = (rnd.randint(80, 255), rnd.randint(80, 240), rnd.randint(80, 240))
    fd.rounded_rectangle((1, 1, SIZE - 2, SIZE - 2), radius=20, outline=edge, width=2)
    im = ImageChops.screen(im, frame.filter(ImageFilter.GaussianBlur(1)))
    return im


def make_evolved(im, seed):
    """Stage 2: golden frame, warm glow and sparkles (same rule as existing cards)."""
    rnd = random.Random(seed)
    size = im.size[0]
    out = ImageEnhance.Color(im).enhance(1.18)
    out = ImageEnhance.Brightness(out).enhance(1.06)
    out = ImageEnhance.Contrast(out).enhance(1.05)
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for i in range(10):
        rad = int(size * (0.75 - i * 0.05))
        a = 10 + i * 4
        gd.ellipse([size // 2 - rad, -rad // 2, size // 2 + rad, rad + rad // 2], fill=(255, 214, 110, a))
    glow = glow.filter(ImageFilter.GaussianBlur(18))
    out = Image.alpha_composite(out.convert('RGBA'), glow)
    d = ImageDraw.Draw(out)
    inset = 3
    for k, col in enumerate([(120, 80, 20, 255), (255, 205, 80, 255), (255, 240, 170, 255), (230, 170, 50, 255)]):
        d.rounded_rectangle([inset + k, inset + k, size - 1 - inset - k, size - 1 - inset - k], radius=20 - k * 3, outline=col, width=2)
    for _ in range(9):
        x = rnd.randint(18, size - 24)
        y = rnd.randint(18, size - 24)
        r = rnd.choice([4, 5, 6, 8])
        col = rnd.choice([(255, 255, 255, 235), (255, 241, 180, 235), (255, 226, 120, 220)])
        d.line([x - r, y, x + r, y], fill=col, width=2)
        d.line([x, y - r, x, y + r], fill=col, width=2)
        d.ellipse([x - 1, y - 1, x + 1, y + 1], fill=(255, 255, 255, 255))
    return out.convert('RGB')


def make_stage3(im, seed):
    """Stage 3: radiant golden aura, ornate crown frame and sparkles."""
    rnd = random.Random(seed)
    size = im.size[0]
    out = ImageEnhance.Color(im).enhance(1.22)
    out = ImageEnhance.Brightness(out).enhance(1.07)
    out = ImageEnhance.Contrast(out).enhance(1.06)
    aura = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ad = ImageDraw.Draw(aura)
    cx, cy = size // 2, int(size * 0.48)
    for k in range(16):
        ang = k * (3.141592653589793 * 2 / 16) + 0.2
        x1, y1 = cx + __import__('math').cos(ang) * 30, cy + __import__('math').sin(ang) * 30
        x2, y2 = cx + __import__('math').cos(ang) * size, cy + __import__('math').sin(ang) * size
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
    for inset, col, w in [(2, (92, 58, 10, 255), 7), (4, (255, 196, 64, 255), 5), (7, (255, 240, 175, 255), 2), (9, (196, 132, 30, 255), 2)]:
        d.rounded_rectangle([inset, inset, size - 1 - inset, size - 1 - inset], radius=24 - inset, outline=col, width=w)
    for gx, gy in [(18, 18), (size - 19, 18), (18, size - 19), (size - 19, size - 19)]:
        d.ellipse([gx - 5, gy - 5, gx + 5, gy + 5], fill=(255, 226, 120, 255), outline=(110, 70, 15, 255), width=2)
        d.ellipse([gx - 2, gy - 2, gx + 1, gy + 1], fill=(255, 255, 235, 255))
    cxk, cyk = size // 2, 12
    d.polygon([(cxk - 16, cyk + 14), (cxk - 18, cyk - 2), (cxk - 8, cyk + 6), (cxk, cyk - 6), (cxk + 8, cyk + 6), (cxk + 18, cyk - 2), (cxk + 16, cyk + 14)],
              fill=(255, 214, 82, 255), outline=(110, 70, 15, 255))
    d.rectangle([cxk - 15, cyk + 11, cxk + 15, cyk + 16], fill=(255, 240, 170, 255), outline=(110, 70, 15, 255))
    for jx in (-10, 0, 10):
        d.ellipse([cxk + jx - 2, cyk + 10, cxk + jx + 2, cyk + 14], fill=(255, 90, 120, 255))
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


def radial_glow(color, outer=1.0):
    import math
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


def make_ascended(stage3_im, card_id):
    """Ascended: warm gold/white aura, ring, sparkles (same rule as scripts/make-ascended-art.py)."""
    base = ImageEnhance.Color(stage3_im).enhance(1.22)
    base = ImageEnhance.Contrast(base).enhance(1.07)
    base = ImageEnhance.Brightness(base).enhance(1.03)
    seed = seed_for(card_id)
    aura = ImageChops.screen(radial_glow((255, 186, 52), 0.95), radial_glow((255, 238, 186), 0.55))
    aura = ImageChops.offset(aura, ((seed % 9) - 4), (((seed >> 4) % 9) - 4))
    out = ImageChops.screen(base, aura)
    glow = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.rounded_rectangle((5, 5, SIZE - 6, SIZE - 6), radius=28, outline=(255, 214, 100), width=12)
    gd.rounded_rectangle((20, 20, SIZE - 21, SIZE - 21), radius=20, outline=(255, 246, 210), width=5)
    out = ImageChops.screen(out, glow.filter(ImageFilter.GaussianBlur(8)))
    crisp = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    cd = ImageDraw.Draw(crisp)
    cd.rounded_rectangle((4, 4, SIZE - 5, SIZE - 5), radius=28, outline=(255, 224, 128), width=2)
    cd.rounded_rectangle((19, 19, SIZE - 20, SIZE - 20), radius=20, outline=(255, 250, 224), width=1)
    spark = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    sd = ImageDraw.Draw(spark)
    spark_glow = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    sgd = ImageDraw.Draw(spark_glow)
    for i in range(22):
        h = hashlib.sha256(f'{card_id}:{i}'.encode('utf-8')).hexdigest()
        x = 14 + int(h[0:2], 16) % (SIZE - 28)
        y = 14 + int(h[2:4], 16) % (SIZE - 28)
        if 70 < x < 186 and 70 < y < 186 and i % 3 != 0:
            x = 12 + (x * 7) % 26 if i % 2 else SIZE - 12 - (x * 7) % 26
        r = 3 + int(h[4:6], 16) % 5
        color = (255, 250, 226) if i % 3 else (255, 220, 120)
        sd.line((x - r, y, x + r, y), fill=color, width=1)
        sd.line((x, y - r, x, y + r), fill=color, width=1)
        sd.line((x - r // 2, y - r // 2, x + r // 2, y + r // 2), fill=color, width=1)
        sd.line((x - r // 2, y + r // 2, x + r // 2, y - r // 2), fill=color, width=1)
        sgd.ellipse((x - r, y - r, x + r, y + r), fill=tuple(int(ch * 0.65) for ch in color))
    out = ImageChops.screen(out, spark_glow.filter(ImageFilter.GaussianBlur(4)))
    out = ImageChops.screen(out, spark)
    out = ImageChops.screen(out, crisp)
    shine = Image.new('RGB', (SIZE, SIZE), (0, 0, 0))
    shd = ImageDraw.Draw(shine)
    shd.arc((10, 10, SIZE - 11, SIZE - 11), start=200, end=270, fill=(255, 250, 220), width=3)
    out = ImageChops.screen(out, shine.filter(ImageFilter.GaussianBlur(1)))
    out = ImageEnhance.Contrast(out).enhance(1.09)
    out = ImageEnhance.Color(out).enhance(1.08)
    return out


def save_jpeg(im, path, max_bytes=49000):
    # Lower the JPEG quality until the picture fits the byte budget. The
    # detailed restyled cards use a smaller budget so the whole picture set
    # stays as light as the older cards for phone downloads.
    for q in (82, 76, 70, 66, 62, 58, 54, 50, 46, 42):
        im.save(path, 'JPEG', quality=q, optimize=True, progressive=True)
        if os.path.getsize(path) <= max_bytes:
            return
    return


def existing_sources():
    # Use only the 580 original hand-drawn cards as sources, not the Half A derived art.
    excluded = set(SPECIAL)
    for fn in ('half_a_cards.json', 'half_b_cards.json'):
        p = os.path.join(ROOT, 'tools', fn)
        if os.path.exists(p):
            excluded.update(c['id'] for c in json.load(open(p)))
    names = sorted(f[:-4] for f in os.listdir(SRC_DIR) if f.endswith('.jpg') and f[:-4] not in excluded)
    return names


def main():
    start = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    end = int(sys.argv[2]) if len(sys.argv) > 2 else 10 ** 9
    cards = json.load(open(CARDS_JSON))
    sources = existing_sources()
    # Deterministic shuffle of the original cards, so each new card uses its own source.
    order = sorted(sources, key=lambda name: hashlib.sha256(('b-src:' + name).encode()).hexdigest())
    dirs = {d: os.path.join(ROOT, 'app', 'images', d) for d in ('cards', 'evolved', 'evolved3', 'ascended')}
    for d in dirs.values():
        os.makedirs(d, exist_ok=True)
    made = 0
    for i, card in enumerate(cards):
        if i < start or i >= end:
            continue
        cid = card['id']
        src = os.path.join(SRC_DIR, order[i % len(order)] + '.jpg')
        base = derive_base(src, cid)
        save_jpeg(base, os.path.join(dirs['cards'], cid + '.jpg'))
        ev2 = make_evolved(base, seed_for(cid + ':s2') % (2 ** 31))
        save_jpeg(ev2, os.path.join(dirs['evolved'], cid + '.jpg'))
        ev3 = make_stage3(base, seed_for(cid + ':s3') % (2 ** 31))
        save_jpeg(ev3, os.path.join(dirs['evolved3'], cid + '.jpg'))
        asc = make_ascended(ev3, cid)
        save_jpeg(asc, os.path.join(dirs['ascended'], cid + '.jpg'))
        made += 1
    print('half B art made', made, 'range', start, end)


if __name__ == '__main__':
    main()

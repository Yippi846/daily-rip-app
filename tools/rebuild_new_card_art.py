#!/usr/bin/env python3
"""Rebuild the art for new cards #581-#1580 from tools/new_card_art_map.json.

For every new card:
  base  = upright source picture from the matching map (original 580 art or
          the fresh painted creature), gently cropped and tinted per card id
          so every card keeps its own JPEG and no image is flipped or rotated.
  stage2/3/ascended = the same evolution rules as the original cards, built
          from the new base picture with the same file names and 256x256 size.

Usage: python3 tools/rebuild_new_card_art.py [first last]
  first/last are card numbers 581..1580 (inclusive), default all.
"""
import hashlib
import json
import os
import random
import sys
from PIL import Image, ImageChops, ImageEnhance

import make_half_b_art as evo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAP = os.path.join(ROOT, 'tools', 'new_card_art_map.json')
FRESH = os.path.join(ROOT, 'tools', 'fresh_art')
OUT = {d: os.path.join(ROOT, 'app', 'images', d) for d in ('cards', 'evolved', 'evolved3', 'ascended')}
SIZE = 256


def seed_for(text):
    return int(hashlib.sha256(text.encode('utf-8')).hexdigest()[:12], 16)


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def upright_base(entry):
    """Return a 256x256 upright base picture for one card. No flip or rotate."""
    cid = entry['id']
    if entry['source_kind'] == 'fresh':
        src_path = os.path.join(FRESH, entry['species'] + '.jpg')
    else:
        src_path = os.path.join(ROOT, 'app', 'images', 'cards', entry['source'] + '.jpg')
    if not os.path.exists(src_path):
        raise SystemExit('missing source picture: ' + src_path)
    im = Image.open(src_path).convert('RGB')
    seed = seed_for(cid + ':artfix')
    rnd = random.Random(seed)
    # Small centred zoom only. No transpose, no rotation, no mirror.
    inset = 2 + seed % 5
    if im.size[0] != SIZE:
        inset = inset * im.size[0] // SIZE
    w, h = im.size
    im = im.crop((inset, inset, w - inset, h - inset)).resize((SIZE, SIZE), Image.LANCZOS)
    # Gentle per-card colour grade, nudged toward the name's colour word.
    im = ImageEnhance.Brightness(im).enhance(0.985 + rnd.random() * 0.05)
    im = ImageEnhance.Contrast(im).enhance(1.0 + rnd.random() * 0.04)
    im = ImageEnhance.Color(im).enhance(1.0 + rnd.random() * 0.05)
    tint = Image.new('RGB', (SIZE, SIZE), hex_rgb(entry['traits'].get('color_hint', '#d9c8a9')))
    soft = ImageChops.soft_light(im, tint)
    im = Image.blend(im, soft, 0.10 + rnd.random() * 0.07)
    return im


def rebuild(entry):
    cid = entry['id']
    base = upright_base(entry)
    # Restyled fresh creatures keep the older cards' detailed look, so they
    # are encoded to the same byte budget as the older painted cards.
    caps = (10000, 10500, 11500, 9500) if entry.get('source_kind') == 'fresh' else (49000,) * 4
    evo.save_jpeg(base, os.path.join(OUT['cards'], cid + '.jpg'), caps[0])
    ev2 = evo.make_evolved(base, seed_for(cid + ':s2') % (2 ** 31))
    evo.save_jpeg(ev2, os.path.join(OUT['evolved'], cid + '.jpg'), caps[1])
    ev3 = evo.make_stage3(base, seed_for(cid + ':s3') % (2 ** 31))
    evo.save_jpeg(ev3, os.path.join(OUT['evolved3'], cid + '.jpg'), caps[2])
    asc = evo.make_ascended(ev3, cid)
    evo.save_jpeg(asc, os.path.join(OUT['ascended'], cid + '.jpg'), caps[3])


def main():
    first = int(sys.argv[1]) if len(sys.argv) > 1 else 581
    last = int(sys.argv[2]) if len(sys.argv) > 2 else 1580
    data = json.load(open(MAP))
    cards = data['cards']
    if len(cards) != 1000:
        raise SystemExit('map must contain 1000 cards')
    for d in OUT.values():
        os.makedirs(d, exist_ok=True)
    done = 0
    for i, entry in enumerate(cards):
        num = 581 + i
        if num < first or num > last:
            continue
        # Keep the 1.34.0 Mire Jaguar repaint and its rebuilt forms untouched.
        if entry.get('species') == 'jaguar' and entry.get('source_kind') == 'fresh':
            continue
        rebuild(entry)
        done += 1
        if done % 50 == 0:
            print(f'  done #{first}-#{num} ({done})', flush=True)
    print(f'rebuilt {done} cards in #{first}-#{last}', flush=True)


if __name__ == '__main__':
    main()

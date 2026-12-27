#!/usr/bin/env python3
"""Redraw card pictures in the Daily Rip anime card art style (1.46.0).

Usage:
  python3 tools/anime_restyle.py [first last] [--samples] [--no-evolve]

For every card number in [first, last] (default 1..500):
  - base picture: if tools/anime_samples/<id>.jpg exists (AI anime redraw for
    the 6 sample cards) use it; else apply the deterministic anime style pass
    to the current 1.43.0 base picture (cel colour bands, dark ink edge lines,
    bold saturation, dramatic warm light, vignette, white rounded frame kept).
  - Stage 2, Stage 3 and Ascended: rebuilt from the new base with the same
    evolution rules as the other cards (tools/make_half_b_art.py).
  - Each JPEG is capped at about the 1.43.0 size for that file, so total size
    and load speed stay about the same.

The 6 sample cards (#58, #182, #334, #445, #501, #541) are always processed
when --samples is given, even if they are outside the range. Protected
pictures (Queen band, Sushi, Boss Crown, Season Crown, Mire Jaguar) are never
in these ranges and the script refuses to touch them.
"""
import hashlib
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

import make_half_b_art as evo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLE_DIRS = [os.path.join(ROOT, 'tools', 'anime_samples'),
               os.path.join(ROOT, 'tools', 'anime_samples2'),
               os.path.join(ROOT, 'tools', 'anime_samples3')]
OUT = {d: os.path.join(ROOT, 'app', 'images', d) for d in ('cards', 'evolved', 'evolved3', 'ascended')}
SAMPLE_IDS = ['grumpy-snake', 'sir-waffles', 'cuddle-kraken', 'solar-lion', 'ember-griffin', 'starfall-dragon']
PROTECTED = {
    'freddie-mercury', 'brian-may', 'roger-taylor', 'john-deacon',
    'sushi-loser', 'boss-crown', 'season-crown', 'mire-jaguar',
}
_prot_file = os.path.join(ROOT, 'tools', 'anime_protected_cards.json')
if os.path.exists(_prot_file):
    PROTECTED |= set(json.load(open(_prot_file)))


def load_card_ids():
    """Read card ids in card-number order from app/js/cards-data.js."""
    import re
    text = open(os.path.join(ROOT, 'app', 'js', 'cards-data.js'), encoding='utf-8').read()
    start = text.index('export const CARD_ROWS = [')
    rows = re.findall(r'\["([a-z0-9-]+)","', text[start:])
    return rows[:3080]


def seed_for(text):
    return int(hashlib.sha256(text.encode('utf-8')).hexdigest()[:12], 16)


def frame_mask(orig):
    """Mask of the white rounded card frame connected to the picture edge."""
    hsv = cv2.cvtColor(orig, cv2.COLOR_BGR2HSV)
    white = ((hsv[..., 2] > 215) & (hsv[..., 1] < 45)).astype(np.uint8) * 255
    num, labels = cv2.connectedComponents(white)
    keep = np.zeros_like(white)
    h, w = white.shape
    for lab in range(1, num):
        ys, xs = np.where(labels == lab)
        if len(xs) < 150:
            continue
        if ys.min() == 0 or xs.min() == 0 or ys.max() == h - 1 or xs.max() == w - 1:
            keep[labels == lab] = 255
    keep = cv2.GaussianBlur(keep, (0, 0), 0.6).astype(np.float32) / 255.0
    return keep


def anime_base(src_bgr):
    """Apply the anime cel + ink + dramatic light style to one 256x256 base."""
    orig = src_bgr.copy()
    up = cv2.resize(src_bgr, (512, 512), interpolation=cv2.INTER_CUBIC)
    sm = cv2.bilateralFilter(up, d=9, sigmaColor=55, sigmaSpace=9)
    sm = cv2.bilateralFilter(sm, d=9, sigmaColor=45, sigmaSpace=9)
    # bold saturated colour and punchy contrast
    hsv = cv2.cvtColor(sm, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[..., 1] = np.clip(hsv[..., 1] * 1.55 + 6, 0, 255)
    hsv[..., 2] = np.clip((hsv[..., 2] - 128) * 1.16 + 132, 0, 255)
    col = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)
    # cel shading: 5 crisp lightness bands with a little original softness
    lab = cv2.cvtColor(col, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0]
    levels = 5
    band = np.floor(L / 255 * (levels - 1) + 0.5) / (levels - 1) * 255
    lab[..., 0] = np.clip(L * 0.35 + band * 0.65, 0, 255)
    cel = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR)
    # flat cel colour clusters (no dither) for a drawn anime look
    pil = Image.fromarray(cv2.cvtColor(cel, cv2.COLOR_BGR2RGB))
    pil = pil.quantize(colors=64, method=Image.Quantize.MEDIANCUT,
                       dither=Image.Dither.NONE).convert('RGB')
    cel = cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)
    # sharp dark navy ink lines from edges
    gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
    g2 = cv2.GaussianBlur(gray, (0, 0), 0.8)
    edges = cv2.Canny(g2, 55, 130)
    edges = cv2.GaussianBlur(edges, (0, 0), 0.55).astype(np.float32) / 255.0
    ink = np.zeros_like(cel, dtype=np.float32)
    ink[..., 0], ink[..., 1], ink[..., 2] = 28, 22, 20
    a = (edges * 0.6)[..., None]
    out = (cel.astype(np.float32) * (1 - a) + ink * a).clip(0, 255)
    # crisp unsharp mask
    out = out.astype(np.uint8)
    blur = cv2.GaussianBlur(out, (0, 0), 1.0)
    out = cv2.addWeighted(out, 1.55, blur, -0.55, 0)
    # dramatic warm light from the upper right, dark vignette at the corners
    h, w = out.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w * 0.72, h * 0.22
    dist = np.sqrt(((xx - cx) / w) ** 2 + ((yy - cy) / h) ** 2)
    glow = np.clip(1 - dist * 1.7, 0, 1) ** 2
    o = out.astype(np.float32)
    o[..., 2] += glow * 38
    o[..., 1] += glow * 20
    o[..., 0] += glow * 4
    d2 = np.sqrt(((xx - w / 2) / (w * 0.62)) ** 2 + ((yy - h / 2) / (h * 0.62)) ** 2)
    vig = np.clip(1.0 - np.clip(d2 - 0.55, 0, 1) * 0.45, 0.62, 1)
    o = (o * vig[..., None]).clip(0, 255).astype(np.uint8)
    # keep the white rounded card frame exactly as before
    keep = frame_mask(orig)
    small = cv2.resize(o, (256, 256), interpolation=cv2.INTER_AREA)
    small = (small.astype(np.float32) * (1 - keep[..., None])
             + orig.astype(np.float32) * keep[..., None]).clip(0, 255).astype(np.uint8)
    return small


def save_capped(im, path, cap):
    cap = max(9000, min(49000, int(cap)))
    for q in (88, 82, 76, 70, 64, 58, 52, 46, 40, 36, 32, 28, 24):
        im.save(path, 'JPEG', quality=q, optimize=True, progressive=True)
        if os.path.getsize(path) < cap:
            return
    raise SystemExit('image too large: ' + path)


def size_of(path):
    return os.path.getsize(path) if os.path.exists(path) else 15000


def restyle_card(cid, use_samples=True):
    if cid in PROTECTED:
        print('skip protected', cid)
        return False
    base_path = os.path.join(OUT['cards'], cid + '.jpg')
    evo_paths = {d: os.path.join(OUT[d], cid + '.jpg') for d in ('evolved', 'evolved3', 'ascended')}
    before = {d: size_of(os.path.join(OUT[d], cid + '.jpg'))
              for d in ('cards', 'evolved', 'evolved3', 'ascended')}
    sample = None
    for d in SAMPLE_DIRS:
        p = os.path.join(d, cid + '.jpg')
        if os.path.exists(p):
            sample = p
            break
    if use_samples and sample:
        im = Image.open(sample).convert('RGB')
        if im.size != (256, 256):
            im = im.resize((256, 256), Image.LANCZOS)
        base_bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
        source = 'ai-sample'
    else:
        raw = cv2.imread(base_path)
        if raw is None:
            raise SystemExit('missing base picture: ' + base_path)
        base_bgr = anime_base(raw)
        source = 'anime-style-pass'
    boost = source == 'ai-sample'

    def cap_of(d):
        c = before[d] * 0.95
        return max(c, 12000) if boost else c

    base_pil = Image.fromarray(cv2.cvtColor(base_bgr, cv2.COLOR_BGR2RGB))
    save_capped(base_pil, base_path, cap_of('cards'))
    base256 = Image.open(base_path).convert('RGB')
    ev2 = evo.make_evolved(base256, seed_for(cid + ':s2') % (2 ** 31))
    save_capped(ev2, evo_paths['evolved'], cap_of('evolved'))
    ev3 = evo.make_stage3(base256, seed_for(cid + ':s3') % (2 ** 31))
    save_capped(ev3, evo_paths['evolved3'], cap_of('evolved3'))
    asc = evo.make_ascended(ev3, cid)
    save_capped(asc, evo_paths['ascended'], cap_of('ascended'))
    return source


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    flags = {a for a in sys.argv[1:] if a.startswith('--')}
    first = int(args[0]) if len(args) > 0 else 1
    last = int(args[1]) if len(args) > 1 else 500
    ids = load_card_ids()
    nums = list(range(first, min(last, len(ids)) + 1))
    if '--only-ai' in flags:
        ai_dir = SAMPLE_DIRS[1]
        nums = [ids.index(f[:-4]) + 1 for f in sorted(os.listdir(ai_dir))
                if f.endswith('.jpg') and f[:-4] in ids]
    if '--only-ai3' in flags:
        ai_dir = SAMPLE_DIRS[2]
        nums = [ids.index(f[:-4]) + 1 for f in sorted(os.listdir(ai_dir))
                if f.endswith('.jpg') and f[:-4] in ids]
    if '--samples' in flags:
        for cid in SAMPLE_IDS:
            if cid in ids:
                n = ids.index(cid) + 1
                if n not in nums:
                    nums.append(n)
    done = 0
    for n in nums:
        cid = ids[n - 1]
        src = restyle_card(cid, use_samples='--no-samples' not in flags)
        if src:
            done += 1
            print(f'#{n} {cid} -> {src}', flush=True)
    print(f'redrew {done} cards in #{first}-#{last}' + (' (+samples)' if '--samples' in flags else ''), flush=True)


if __name__ == '__main__':
    main()

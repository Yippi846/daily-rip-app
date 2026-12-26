#!/usr/bin/env python3
"""Paint the fresh creature pictures for the 20 new creatures of batch 3
(cards #1581-#3080). Same hand-drawn, inked, soft-colour style as the 1.29.0
fresh art. Each creature is drawn upright once; no picture is rotated or mirrored.

Usage: python3 tools/paint_batch3_art.py [species ...]
Writes tools/fresh_art3/<species>.jpg (512x512 JPEG).
"""
import os
import sys
from PIL import Image, ImageFilter

from fresh_art_lib import Painter, background, INK, light, dark

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'tools', 'fresh_art3')

RECIPES = {}


def recipe(fn):
    def run(fn=fn):
        p = Painter()
        out = fn(p)
        return out if isinstance(out, Painter) else p
    RECIPES[fn.__name__] = run
    return run


def eyes(p, cx, cy, sep=18, r=9, col='#2b1d1a', shine=True, lashes=False):
    for x in (cx - sep, cx + sep):
        p.circle(x, cy, r, r * 1.12, fill=col, outline=INK, width=2.5)
        if shine:
            p.circle(x - r * 0.3, cy - r * 0.35, r * 0.34, fill='#ffffff', outline=None)
            p.circle(x + r * 0.32, cy + r * 0.36, r * 0.16, fill='#ffffff', outline=None)
        if lashes:
            p.line([(x - r, cy - r * 0.9), (x - r - 5, cy - r * 1.5)], fill=INK, width=2)


def blush(p, cx, cy, sep=26, rx=11, ry=6, col=(255, 130, 135, 95)):
    for x in (cx - sep, cx + sep):
        p.soft((x - rx, cy - ry, x + rx, cy + ry), col, blur=1)


def smile(p, cx, cy, w=16, h=11, col=INK, width=3):
    p.arc((cx - w, cy - h, cx + w, cy + h), 18, 162, fill=col, width=width)


def nose(p, cx, cy, w=8, h=5, col=INK):
    p.ellipse((cx - w, cy - h, cx + w, cy + h), col, None)


def legs(p, xs, top, bottom, w, col, hoof='#4a3a32'):
    for i, x in enumerate(xs):
        shade = light(col, 0.12) if i >= len(xs) // 2 else dark(col, 0.08)
        p.rect((x - w, top, x + w, bottom), shade, INK, 3.5, radius=w * 0.7)
    for x in xs:
        p.ellipse((x - w - 2, bottom - 14, x + w + 2, bottom + 5), hoof, INK, 2.5)


def finish3(p, name, size=512):
    os.makedirs(OUT_DIR, exist_ok=True)
    im = p.im
    grain = Image.effect_noise(im.size, 14).convert('L')
    grain = grain.filter(ImageFilter.GaussianBlur(0.6))
    shade = Image.new('RGB', im.size, '#fff8e8')
    im = Image.composite(im, Image.blend(im, shade, 0.08), grain.point(lambda v: 30 if v > 128 else 0))
    im = im.resize((size, size), Image.LANCZOS)
    path = os.path.join(OUT_DIR, name + '.jpg')
    im.save(path, 'JPEG', quality=90, optimize=True, progressive=True)
    return path


# ---------------------------------------------------------------------------
# Birds
# ---------------------------------------------------------------------------

@recipe
def puffin(p):
    p = background('ice')
    p.rock(268, 438, 132, 36, '#9aa2ad')
    p.shadow(264, 444, 108)
    black = '#2f323d'
    white = '#fffdf4'
    # feet
    for x in (230, 292):
        p.line([(x, 408), (x, 438)], fill='#f2882e', width=12)
        p.line([(x, 408), (x, 438)], fill='#ffb44d', width=7)
        for dx in (-16, 0, 16):
            p.line([(x, 436), (x + dx, 448)], fill='#f2882e', width=7)
    # body (upright)
    p.ellipse((184, 266, 344, 424), black, INK, 5)
    # white belly
    p.ellipse((212, 300, 316, 418), white, INK, 3.5)
    # folded wing
    p.poly([(188, 290), (168, 360), (204, 404), (232, 340)], dark(black, 0.15), INK, 4)
    p.poly([(338, 290), (358, 360), (322, 404), (296, 340)], black, INK, 4)
    # head
    hx, hy = 264, 220
    p.ellipse((hx - 64, hy - 58, hx + 64, hy + 60), black, INK, 5)
    # big white cheek patch on the front of the face
    p.ellipse((hx - 6, hy - 22, hx + 62, hy + 50), white, INK, 3.5)
    # eyes
    p.circle(hx - 18, hy - 14, 10, 11, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 21, hy - 18, 3.4, fill='#ffffff', outline=None)
    # little red eye ring
    p.arc((hx - 31, hy - 27, hx - 5, hy - 1), 0, 360, fill='#e64a3a', width=2)
    # big striped beak pointing right
    p.poly([(hx + 24, hy - 20), (hx + 94, hy - 4), (hx + 98, hy + 26), (hx + 58, hy + 44), (hx + 22, hy + 34)],
           '#f2882e', INK, 4)
    p.poly([(hx + 58, hy - 12), (hx + 96, hy - 4), (hx + 98, hy + 24), (hx + 62, hy + 30)], '#e64a3a', INK, 3)
    p.line([(hx + 26, hy + 10), (hx + 90, hy + 12)], fill='#8a3b1f', width=3)
    p.poly([(hx + 22, hy - 22), (hx + 48, hy - 18), (hx + 44, hy + 6), (hx + 20, hy + 2)], '#3b4a5a', INK, 3)
    p.circle(hx + 70, hy + 4, 5, 4, fill='#ffd24d', outline=None)
    blush(p, hx + 14, hy + 28, sep=26, rx=9, ry=5)
    return p


@recipe
def peacock(p):
    p = background('garden')
    p.shadow(268, 456, 128)
    teal = '#2f9e8f'
    deep = '#1f6f7a'
    gold = '#ffd24d'
    # fan tail behind the body
    fan = [(266, 392), (108, 352), (58, 244), (118, 138), (196, 84), (276, 62), (356, 84), (430, 140),
           (474, 240), (418, 350), (266, 392)]
    p.poly(fan, teal, INK, 5)
    p.poly([(266, 380), (140, 336), (108, 244), (156, 168), (216, 124), (280, 108), (346, 126),
            (402, 172), (424, 250), (394, 330)], light(teal, 0.12), None)
    # feather eyes on the fan
    for fx, fy, r in [(276, 92, 22), (198, 112, 22), (354, 112, 22), (140, 148, 21), (406, 152, 21),
                      (106, 222, 22), (438, 224, 22), (122, 300, 20), (414, 300, 20)]:
        p.circle(fx, fy, r, r * 0.86, fill=deep, outline=INK, width=3)
        p.circle(fx, fy, r * 0.62, r * 0.56, fill=gold, outline=INK, width=2)
        p.circle(fx, fy, r * 0.3, r * 0.34, fill='#7a4bd0', outline=None)
        p.circle(fx - r * 0.2, fy - r * 0.24, r * 0.14, fill='#ffffff', outline=None)
    # body and neck
    p.ellipse((210, 340, 326, 448), '#2f6fd0', INK, 5)
    p.ellipse((236, 372, 300, 442), light('#2f6fd0', 0.3), None)
    neck = [(268, 388), (270, 320), (264, 270), (266, 244)]
    p.line(neck, fill=INK, width=38)
    p.line(neck, fill='#2f6fd0', width=28)
    p.line([(258, 342), (258, 292)], fill=light('#2f6fd0', 0.25), width=6)
    # head
    hx, hy = 266, 226
    p.ellipse((hx - 42, hy - 36, hx + 42, hy + 40), '#2f6fd0', INK, 4.5)
    # white face patch and eye stripes
    p.ellipse((hx - 28, hy - 8, hx + 26, hy + 30), '#fffdf4', None)
    p.circle(hx - 16, hy - 2, 8, 9, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx + 16, hy - 2, 8, 9, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 18, hy - 5, 2.6, fill='#ffffff', outline=None)
    p.circle(hx + 14, hy - 5, 2.6, fill='#ffffff', outline=None)
    # beak
    p.poly([(hx + 36, hy + 4), (hx + 66, hy + 12), (hx + 34, hy + 20)], '#f2c14e', INK, 3)
    # crest feathers on top
    for dx, dy in [(-16, -60), (0, -72), (16, -60)]:
        p.line([(hx + dx * 0.4, hy - 34), (hx + dx, hy + dy)], fill='#1f6f7a', width=4)
        p.circle(hx + dx, hy + dy, 6, 6, fill=gold, outline=INK, width=2)
    blush(p, hx, hy + 20, sep=24, rx=8, ry=4)
    # legs
    for x in (240, 292):
        p.line([(x, 434), (x, 468)], fill='#c98f4a', width=7)
        for dx in (-12, 0, 12):
            p.line([(x, 466), (x + dx, 474)], fill='#c98f4a', width=5)
    return p


@recipe
def ostrich(p):
    p = background('savanna')
    p.shadow(268, 458, 132)
    pink = '#f2c4b0'
    # long legs
    for x in (226, 302):
        p.line([(x, 390), (x - 4, 448)], fill=INK, width=16)
        p.line([(x, 390), (x - 4, 448)], fill=pink, width=9)
        for dx in (-16, 0, 14):
            p.line([(x - 4, 448), (x - 4 + dx, 458)], fill=pink, width=7)
        p.line([(x, 420), (x - 2, 420)], fill=INK, width=9)
    # tail plumes
    for i, col in enumerate(['#fff7e8', '#f2e2c4', '#fffdf4']):
        p.ellipse((120 + i * 8, 300 + i * 14, 210 + i * 8, 356 + i * 16), col, INK, 3.5)
    # round feathery body
    p.ellipse((156, 276, 348, 424), '#3b3b46', INK, 5)
    p.ellipse((204, 320, 330, 414), '#5a5a68', None)
    p.ellipse((190, 336, 300, 412), '#efe6d8', None)
    for i in range(4):
        p.arc((180 + i * 12, 330 + i * 10, 300 + i * 8, 410 + i * 8), 200, 330, fill='#cfc4b4', width=3)
    # folded wing
    p.poly([(176, 300), (150, 366), (200, 410), (244, 340)], '#2b2b34', INK, 4)
    # long neck
    neck = [(300, 330), (318, 270), (300, 210), (322, 168)]
    p.line(neck, fill=INK, width=38)
    p.line(neck, fill=pink, width=28)
    p.line([(312, 316), (304, 270), (308, 222)], fill=light(pink, 0.35), width=6)
    # head
    hx, hy = 324, 158
    p.ellipse((hx - 40, hy - 34, hx + 40, hy + 36), pink, INK, 4.5)
    p.ellipse((hx - 28, hy - 30, hx + 14, hy - 10), light(pink, 0.3), None)
    # eyes with lashes
    for ex in (hx - 4, hx + 24):
        p.circle(ex, hy - 6, 9, 10, fill='#2b1d1a', outline=INK, width=2.5)
        p.circle(ex - 3, hy - 9, 3, fill='#ffffff', outline=None)
        p.line([(ex - 6, hy - 14), (ex - 10, hy - 20)], fill=INK, width=2)
    # flat beak
    p.poly([(hx + 30, hy + 2), (hx + 88, hy + 12), (hx + 82, hy + 26), (hx + 28, hy + 22)], '#f2b84b', INK, 3.5)
    p.line([(hx + 36, hy + 10), (hx + 76, hy + 14)], fill='#a8742a', width=2.5)
    blush(p, hx + 4, hy + 16, sep=26, rx=9, ry=5)
    return p


# ---------------------------------------------------------------------------
# Land mammals
# ---------------------------------------------------------------------------

@recipe
def capybara(p):
    p = background('wetland')
    p.shadow(266, 456, 138)
    col = '#a9774c'
    darkc = '#7a5434'
    lightc = '#d9b48c'
    p.gradient('#6fc1da', '#3f9cbb', 380, 512)
    # body
    p.ellipse((148, 300, 390, 454), col, INK, 5)
    p.ellipse((190, 348, 330, 446), lightc, None)
    # legs
    p.ellipse((196, 414, 258, 462), darkc, INK, 3.5)
    p.ellipse((298, 414, 360, 462), darkc, INK, 3.5)
    # blocky head with a big blunt muzzle
    hx, hy = 268, 246
    p.rect((hx - 88, hy - 54, hx + 88, hy + 66), col, INK, 5, radius=40)
    # tiny ears on top
    for ex in (hx - 66, hx + 66):
        p.circle(ex, hy - 52, 11, 10, fill=darkc, outline=INK, width=3.5)
        p.circle(ex, hy - 52, 4.5, 4, fill='#e9a8b8', outline=None)
    # huge blunt muzzle
    p.ellipse((hx - 70, hy + 4, hx + 70, hy + 74), lightc, INK, 4.5)
    p.ellipse((hx - 48, hy + 14, hx + 48, hy + 34), light(lightc, 0.35), None)
    # nostrils
    nose(p, hx - 24, hy + 26, 9, 5.5, '#3b2b26')
    nose(p, hx + 24, hy + 26, 9, 5.5, '#3b2b26')
    smile(p, hx, hy + 42, 30, 14, INK, 3.5)
    eyes(p, hx, hy - 14, sep=50, r=8.5)
    blush(p, hx, hy + 16, sep=74, rx=12, ry=6)
    # sprig of grass at the mouth
    p.line([(hx + 10, hy + 50), (hx + 30, hy + 72)], fill='#4f8f4b', width=4)
    p.ellipse((hx + 24, hy + 62, hx + 44, hy + 78), '#6fbf5a', INK, 2)
    return p


@recipe
def quokka(p):
    p = background('meadow')
    p.shadow(268, 456, 118)
    col = '#b07a4a'
    lightc = '#f0d3a8'
    # body sitting upright
    p.ellipse((188, 296, 344, 456), col, INK, 5)
    p.ellipse((224, 340, 308, 448), lightc, None)
    # feet
    p.ellipse((204, 434, 258, 468), dark(col, 0.1), INK, 3.5)
    p.ellipse((276, 434, 330, 468), dark(col, 0.1), INK, 3.5)
    # little arms and paws
    p.poly([(210, 344), (180, 374), (206, 390), (238, 362)], col, INK, 3.5)
    p.poly([(322, 344), (352, 374), (326, 390), (294, 362)], col, INK, 3.5)
    # head
    hx, hy = 266, 246
    p.ellipse((hx - 76, hy - 66, hx + 76, hy + 70), col, INK, 5)
    # round ears
    for ex in (hx - 58, hx + 58):
        p.circle(ex, hy - 56, 22, 20, fill=col, outline=INK, width=4)
        p.circle(ex, hy - 56, 11, 10, fill='#f2a8b0', outline=None)
    # cheek fluff and pale muzzle
    p.ellipse((hx - 42, hy + 8, hx + 42, hy + 58), lightc, None)
    p.ellipse((hx - 30, hy - 18, hx + 30, hy + 10), light('#f0d3a8', 0.2), None)
    # big dark eyes
    eyes(p, hx, hy - 12, sep=30, r=11)
    # black nose and big happy smile
    p.ellipse((hx - 14, hy + 12, hx + 14, hy + 32), '#3b2b26', INK, 2.5)
    p.circle(hx - 5, hy + 18, 3, fill='#ffffff', outline=None)
    smile(p, hx - 4, hy + 28, 34, 22, INK, 4)
    blush(p, hx, hy + 14, sep=50, rx=12, ry=6)
    # a little leaf in one paw
    p.poly([(334, 350), (376, 336), (386, 364), (346, 376)], '#5fae52', INK, 3)
    p.line([(338, 360), (378, 350)], fill='#3f8f46', width=2.5)
    return p


@recipe
def wombat(p):
    p = background('forest')
    p.rock(268, 440, 136, 34, '#9aa2ad')
    p.shadow(268, 452, 138)
    col = '#8a745f'
    darkc = '#5f4f40'
    lightc = '#c9b39a'
    # chunky body
    p.ellipse((156, 286, 382, 456), col, INK, 5)
    p.ellipse((206, 346, 334, 448), lightc, None)
    # short sturdy legs
    p.ellipse((188, 414, 252, 462), darkc, INK, 3.5)
    p.ellipse((290, 414, 354, 462), darkc, INK, 3.5)
    for x in (200, 224, 310, 334):
        p.line([(x, 452), (x, 466)], fill='#3b2b26', width=4)
    # big blocky head
    hx, hy = 268, 250
    p.ellipse((hx - 78, hy - 66, hx + 78, hy + 68), col, INK, 5)
    p.ellipse((hx - 52, hy + 4, hx + 52, hy + 62), lightc, None)
    # small rounded ears
    for ex in (hx - 56, hx + 56):
        p.circle(ex, hy - 56, 20, 18, fill=darkc, outline=INK, width=4)
        p.circle(ex, hy - 56, 9, 8, fill='#e9a8b8', outline=None)
    eyes(p, hx, hy - 14, sep=30, r=9)
    # big broad nose
    p.ellipse((hx - 20, hy + 10, hx + 20, hy + 36), '#3b2b26', INK, 3)
    p.circle(hx - 7, hy + 18, 4, fill='#ffffff', outline=None)
    smile(p, hx, hy + 30, 24, 13, INK, 3)
    blush(p, hx, hy + 12, sep=50, rx=12, ry=6)
    return p


@recipe
def lemur(p):
    p = background('rainforest')
    p.shadow(266, 456, 120)
    grey = '#8f96a3'
    darkc = '#4a4f5c'
    white = '#fffdf4'
    # long ringed tail curling up behind
    tail = [(280, 400), (360, 418), (426, 376), (442, 296), (414, 232), (372, 204)]
    p.line(tail, fill=INK, width=38)
    p.line(tail, fill=grey, width=28)
    for i, t in enumerate([0.12, 0.28, 0.44, 0.60, 0.76, 0.90]):
        idx = t * (len(tail) - 1)
        a = tail[int(idx)]
        b = tail[min(len(tail) - 1, int(idx) + 1)]
        p.line([a, b], fill=darkc, width=28)
    p.ellipse((350, 186, 396, 228), grey, INK, 3)
    # body
    p.ellipse((182, 300, 336, 452), grey, INK, 5)
    p.ellipse((220, 340, 310, 446), white, None)
    # legs and feet
    p.ellipse((200, 428, 250, 462), darkc, INK, 3.5)
    p.ellipse((276, 428, 326, 462), darkc, INK, 3.5)
    # arms
    p.poly([(206, 344), (176, 376), (204, 392), (238, 360)], grey, INK, 3.5)
    p.poly([(318, 344), (348, 376), (320, 392), (288, 360)], grey, INK, 3.5)
    # head
    hx, hy = 258, 246
    p.ellipse((hx - 68, hy - 62, hx + 68, hy + 64), grey, INK, 5)
    # ears
    for ex in (hx - 54, hx + 54):
        p.circle(ex, hy - 54, 18, 17, fill=grey, outline=INK, width=3.5)
        p.circle(ex, hy - 54, 8, 8, fill='#f0b8b0', outline=None)
    # white face mask
    p.ellipse((hx - 46, hy - 24, hx + 46, hy + 50), white, INK, 3.5)
    # dark eye patches
    for ex in (hx - 26, hx + 26):
        p.ellipse((ex - 17, hy - 22, ex + 17, hy + 14), darkc, None)
    # big golden eyes
    for ex in (hx - 26, hx + 26):
        p.circle(ex, hy - 4, 11, 12, fill='#ffb31f', outline=INK, width=2.5)
        p.circle(ex, hy - 4, 6, 7, fill='#2b1d1a', outline=None)
        p.circle(ex - 2, hy - 7, 2.6, fill='#ffffff', outline=None)
    # dark nose and smile
    p.ellipse((hx - 11, hy + 16, hx + 11, hy + 34), '#2b2630', INK, 2.5)
    smile(p, hx, hy + 30, 22, 12, INK, 3)
    blush(p, hx, hy + 18, sep=38, rx=10, ry=5)
    return p


@recipe
def skunk(p):
    p = background('forest')
    p.shadow(266, 456, 130)
    black = '#2f2c3a'
    white = '#fffdf4'
    # big bushy tail behind, raised and curled
    p.ellipse((300, 158, 452, 396), black, INK, 5)
    p.ellipse((330, 190, 420, 356), white, INK, 3.5)
    p.ellipse((350, 154, 430, 240), white, None)
    # body
    p.ellipse((166, 296, 356, 456), black, INK, 5)
    p.ellipse((206, 350, 302, 446), '#4a4658', None)
    # legs
    for x in (206, 312):
        p.ellipse((x - 26, 424, x + 26, 462), black, INK, 3.5)
        for dx in (-12, 0, 12):
            p.line([(x + dx, 450), (x + dx, 466)], fill='#cfc9d8', width=4)
    # head
    hx, hy = 256, 252
    p.ellipse((hx - 66, hy - 60, hx + 66, hy + 62), black, INK, 5)
    # white stripe from nose up over the head
    p.poly([(hx - 14, hy - 60), (hx + 14, hy - 60), (hx + 24, hy - 20), (hx + 10, hy + 6), (hx - 10, hy + 6), (hx - 24, hy - 20)],
           white, INK, 3)
    # ears
    for ex in (hx - 52, hx + 52):
        p.circle(ex, hy - 44, 16, 15, fill=black, outline=INK, width=3.5)
        p.circle(ex, hy - 44, 8, 7, fill='#b08a99', outline=None)
    eyes(p, hx, hy - 8, sep=30, r=10)
    # white muzzle
    p.ellipse((hx - 28, hy + 14, hx + 28, hy + 48), white, INK, 3)
    p.ellipse((hx - 10, hy + 18, hx + 10, hy + 32), '#2b2630', INK, 2.5)
    smile(p, hx, hy + 30, 16, 9, INK, 2.5)
    blush(p, hx, hy + 16, sep=46, rx=11, ry=6)
    return p


@recipe
def porcupine(p):
    p = background('forest')
    p.shadow(266, 456, 132)
    quill = '#f2e3c4'
    quill2 = '#c9a36a'
    brown = '#9a7048'
    # long quills fanning out behind the body (a clear spiky halo)
    import math
    qx, qy = 264, 330
    for i in range(15):
        ang = math.radians(188 + i * (164 / 14))
        dx, dy = math.cos(ang), math.sin(ang)
        px, py = -dy, dx
        r0, r1 = 70, 186 + (i % 3) * 10
        bx, by = qx + dx * r0, qy + dy * r0
        tipx, tipy = qx + dx * r1, qy + dy * r1
        col = quill if i % 2 == 0 else quill2
        p.poly([(bx + px * 17, by + py * 17), (tipx, tipy), (bx - px * 17, by - py * 17)], col, INK, 4)
    for sx in (-1, 1):
        for i in range(4):
            ang = math.radians(90 - sx * (14 + i * 17))
            dx, dy = math.cos(ang) * sx, abs(math.sin(ang))
            px, py = -dy * sx, abs(dx)
            r0, r1 = 90, 168 + (i % 2) * 10
            bx, by = qx + dx * r0, 360 + dy * r0
            tipx, tipy = qx + dx * r1, 360 + dy * r1
            col = quill if i % 2 == 0 else quill2
            p.poly([(bx + px * 15, by - py * 15), (tipx, tipy), (bx - px * 15, by + py * 15)], col, INK, 4)
    # round body
    p.ellipse((178, 288, 350, 456), brown, INK, 5)
    p.ellipse((220, 344, 310, 448), light(brown, 0.3), None)
    # feet
    p.ellipse((198, 430, 250, 464), dark(brown, 0.16), INK, 3.5)
    p.ellipse((280, 430, 332, 464), dark(brown, 0.16), INK, 3.5)
    # face
    hx, hy = 264, 274
    p.ellipse((hx - 56, hy - 50, hx + 56, hy + 54), light(brown, 0.3), INK, 5)
    for ex in (hx - 44, hx + 44):
        p.circle(ex, hy - 44, 15, 14, fill=brown, outline=INK, width=3.5)
        p.circle(ex, hy - 44, 7, 6, fill='#e9a8b8', outline=None)
    eyes(p, hx, hy - 10, sep=26, r=9)
    p.ellipse((hx - 13, hy + 10, hx + 13, hy + 30), '#3b2b26', INK, 2.5)
    p.circle(hx - 4, hy + 15, 3, fill='#ffffff', outline=None)
    smile(p, hx, hy + 26, 20, 11, INK, 3)
    blush(p, hx, hy + 12, sep=40, rx=10, ry=5)
    return p


@recipe
def yak(p):
    p = background('mountain')
    p.shadow(268, 458, 142)
    fur = '#5a4030'
    darkf = '#3f2c20'
    lightc = '#d9b48c'
    # legs
    legs(p, [200, 236, 312, 348], 372, 452, 19, darkf, '#2b2018')
    # big shaggy body
    p.ellipse((148, 284, 388, 432), fur, INK, 5)
    p.ellipse((296, 256, 392, 350), darkf, INK, 4)
    # long shaggy fringe along the belly
    for x in range(180, 372, 26):
        y = 404 + (x % 3) * 6
        p.poly([(x - 16, y - 22), (x + 2, y + 30), (x + 20, y - 18)], darkf, INK, 2.5)
    # head
    hx, hy = 280, 256
    p.ellipse((hx - 74, hy - 66, hx + 74, hy + 70), fur, INK, 5)
    # shaggy fringe over the forehead
    for i in range(7):
        x = hx - 54 + i * 18
        p.poly([(x - 14, hy - 46), (x + 2, hy - 6 - (i % 2) * 8), (x + 16, hy - 44)], darkf, INK, 2.5)
    # curved horns
    for sx in (-1, 1):
        pts = [(hx + sx * 46, hy - 36), (hx + sx * 88, hy - 52), (hx + sx * 116, hy - 98),
               (hx + sx * 124, hy - 70), (hx + sx * 98, hy - 22), (hx + sx * 58, hy - 12)]
        p.poly(pts, '#efe4cc', INK, 4)
        p.line([(hx + sx * 56, hy - 30), (hx + sx * 88, hy - 40), (hx + sx * 110, hy - 76)], fill='#c9b48a', width=2.5)
    # ears
    for sx in (-1, 1):
        p.ellipse((hx + sx * 78 - 18, hy - 14, hx + sx * 78 + 18, hy + 14), fur, INK, 3.5)
    # muzzle
    p.ellipse((hx - 40, hy + 12, hx + 40, hy + 58), lightc, INK, 3.5)
    nose(p, hx - 14, hy + 30, 7, 4.5, '#3b2b26')
    nose(p, hx + 14, hy + 30, 7, 4.5, '#3b2b26')
    smile(p, hx, hy + 40, 22, 11, INK, 3)
    eyes(p, hx, hy - 12, sep=34, r=8)
    blush(p, hx, hy + 14, sep=54, rx=11, ry=5)
    return p


@recipe
def armadillo(p):
    p = background('plains')
    p.shadow(270, 452, 138)
    tan = '#c9a26b'
    darkt = '#96744a'
    # pointed banded tail
    p.poly([(150, 332), (66, 380), (80, 410), (172, 384)], tan, INK, 4)
    for x, y in [(120, 362), (100, 376)]:
        p.line([(x - 4, y - 16), (x + 8, y + 18)], fill=darkt, width=4)
    # short legs with claws
    legs(p, [196, 232, 310, 346], 390, 450, 16, darkt, '#4a3a32')
    # domed armored shell
    p.ellipse((140, 292, 380, 430), tan, INK, 5)
    # shell bands
    for i in range(4):
        x = 186 + i * 42
        p.arc((x, 288, x + 70, 428), 180, 340, fill=darkt, width=4)
    p.arc((142, 288, 378, 400), 200, 340, fill=light(tan, 0.35), width=5)
    # head with long snout
    hx, hy = 348, 356
    p.ellipse((hx - 54, hy - 46, hx + 42, hy + 42), tan, INK, 4.5)
    p.poly([(hx + 16, hy - 16), (hx + 114, hy + 8), (hx + 112, hy + 26), (hx + 16, hy + 20)], tan, INK, 4)
    p.ellipse((hx + 92, hy + 8, hx + 114, hy + 22), darkt, INK, 2.5)
    # ear
    p.ellipse((hx - 22, hy - 58, hx + 8, hy - 30), darkt, INK, 3)
    # eye, blush, smile
    p.circle(hx - 6, hy - 10, 8, 9, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 8.5, hy - 13, 2.8, fill='#ffffff', outline=None)
    blush(p, hx - 2, hy + 10, sep=24, rx=9, ry=5)
    smile(p, hx + 40, hy + 18, 16, 7, INK, 2.5)
    # little front claw
    p.ellipse((298, 398, 344, 428), darkt, INK, 3.5)
    return p


@recipe
def pangolin(p):
    p = background('rainforest')
    p.rock(270, 438, 132, 36, '#9aa2ad')
    p.shadow(274, 450, 128)
    olive = '#9a8a54'
    darko = '#6f633c'
    lightc = '#d9c99a'
    # curled tail with scales
    p.poly([(160, 360), (86, 426), (114, 452), (188, 402)], darko, INK, 4)
    for i in range(3):
        p.arc((88 + i * 18, 372 - i * 8, 176 + i * 10, 448 - i * 14), 200, 320, fill=lightc, width=3)
    # upright sitting body covered in scales
    p.ellipse((160, 268, 356, 452), olive, INK, 5)
    p.ellipse((206, 336, 312, 444), lightc, None)
    # overlapping scale rows
    rnd = p.rnd
    rnd.seed(41)
    for row in range(6):
        y0 = 292 + row * 26
        for col in range(5):
            x0 = 174 + col * 34 + (row % 2) * 14
            if x0 > 330:
                continue
            p.arc((x0, y0, x0 + 40, y0 + 36), 190, 350, fill=darko, width=3.5)
            p.soft((x0 + 6, y0 + 8, x0 + 24, y0 + 18), (255, 245, 210, 60), blur=1)
    # little clawed feet
    p.ellipse((188, 426, 248, 462), darko, INK, 3.5)
    p.ellipse((274, 426, 334, 462), darko, INK, 3.5)
    for x in (200, 222, 286, 308):
        p.line([(x, 450), (x, 468)], fill='#efe4cc', width=5)
    # head with long tapering snout
    hx, hy = 264, 250
    p.ellipse((hx - 56, hy - 48, hx + 56, hy + 44), olive, INK, 4.5)
    p.poly([(hx - 20, hy + 8), (hx + 6, hy + 96), (hx + 32, hy + 8)], lightc, INK, 4)
    # small ear
    p.ellipse((hx - 58, hy - 40, hx - 30, hy - 12), darko, INK, 3)
    # close-set eye and gentle smile
    p.circle(hx + 16, hy - 12, 8, 9, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx + 13.5, hy - 15, 2.8, fill='#ffffff', outline=None)
    smile(p, hx + 26, hy + 6, 12, 6, INK, 2.5)
    blush(p, hx + 14, hy + 2, sep=24, rx=9, ry=5)
    return p


@recipe
def anteater(p):
    p = background('savanna')
    p.shadow(266, 452, 138)
    grey = '#9a8f80'
    darkg = '#5f5548'
    black = '#3b3530'
    # huge bushy tail behind
    p.ellipse((66, 236, 232, 448), darkg, INK, 5)
    for i in range(4):
        p.poly([(86 + i * 16, 300 + i * 18), (74 + i * 20, 390 + i * 10), (120 + i * 18, 360 + i * 16)],
               light(darkg, 0.25), INK, 2.5)
    # sturdy legs
    legs(p, [196, 236, 304, 342], 388, 452, 17, darkg, '#3b2d24')
    # body
    p.ellipse((158, 288, 388, 434), grey, INK, 5)
    # dark diagonal shoulder stripe
    p.poly([(214, 292), (250, 288), (330, 430), (288, 432)], black, None, 0)
    p.line([(214, 292), (250, 288)], fill=INK, width=3)
    p.line([(330, 430), (288, 432)], fill=INK, width=3)
    # big curved front claws
    p.poly([(316, 384), (370, 420), (360, 448), (322, 432)], light(grey, 0.25), INK, 3.5)
    for i in range(3):
        p.line([(330 + i * 10, 412), (344 + i * 12, 448)], fill='#fff7e6', width=5)
    # head and long tube snout
    hx, hy = 354, 318
    p.ellipse((hx - 46, hy - 44, hx + 40, hy + 38), grey, INK, 4.5)
    p.poly([(hx + 14, hy - 12), (hx + 108, hy - 34), (hx + 114, hy - 14), (hx + 20, hy + 18)], grey, INK, 4)
    p.ellipse((hx + 100, hy - 32, hx + 122, hy - 16), '#3b2b26', INK, 2.5)
    # long tongue flicking out
    p.line([(hx + 116, hy - 22), (hx + 152, hy - 44), (hx + 162, hy - 34)], fill=INK, width=8)
    p.line([(hx + 116, hy - 22), (hx + 152, hy - 44), (hx + 162, hy - 34)], fill='#ff8fa8', width=4)
    # ear, eye, blush
    p.ellipse((hx - 34, hy - 58, hx - 6, hy - 30), darkg, INK, 3)
    p.circle(hx + 4, hy - 10, 8, 9, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx + 1.5, hy - 13, 2.8, fill='#ffffff', outline=None)
    blush(p, hx + 2, hy + 8, sep=22, rx=9, ry=5)
    smile(p, hx + 16, hy + 14, 10, 6, INK, 2.5)
    return p


# ---------------------------------------------------------------------------
# Sea creatures
# ---------------------------------------------------------------------------

@recipe
def narwhal(p):
    p = background('ice')
    p.gradient('#6fc1da', '#3f9cbb', 400, 512)
    p.shadow(268, 464, 106, 16, 70)
    blue = '#8fa9c4'
    darkb = '#6a88a8'
    belly = '#e3f3fb'
    # long spiral tusk pointing up
    p.poly([(246, 166), (260, 30), (272, 20), (282, 32), (292, 166)], '#fff3d6', INK, 4.5)
    for i in range(6):
        y = 44 + i * 20
        p.line([(250 + i * 1.2, y + 10), (288 - i * 0.8, y)], fill='#d9c49a', width=3.5)
    p.line([(256, 152), (266, 44)], fill='#ffffff', width=3)
    # tail fluke at the bottom
    p.poly([(272, 414), (212, 448), (228, 472), (274, 448), (320, 472), (336, 448)], blue, INK, 4.5)
    # body
    p.ellipse((212, 206, 334, 438), blue, INK, 5)
    p.ellipse((240, 240, 314, 434), belly, None)
    # side flippers
    p.poly([(214, 320), (160, 348), (168, 378), (230, 360)], darkb, INK, 4)
    p.poly([(330, 320), (384, 348), (376, 378), (316, 360)], blue, INK, 4)
    # head
    hx, hy = 272, 226
    p.ellipse((hx - 64, hy - 58, hx + 64, hy + 52), blue, INK, 5)
    p.ellipse((hx - 54, hy + 2, hx + 54, hy + 48), belly, None)
    # eye and happy face
    p.circle(hx - 22, hy - 12, 9, 11, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 25, hy - 16, 3.2, fill='#ffffff', outline=None)
    p.circle(hx + 24, hy - 12, 9, 11, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx + 21, hy - 16, 3.2, fill='#ffffff', outline=None)
    smile(p, hx, hy + 18, 22, 12, INK, 3)
    blush(p, hx, hy + 8, sep=42, rx=11, ry=5)
    # little tusks/smirk dots
    p.circle(hx - 26, hy + 28, 3, fill='#6a88a8', outline=None)
    p.circle(hx + 26, hy + 28, 3, fill='#6a88a8', outline=None)
    # water splash
    p.soft((186, 438, 366, 486), (230, 248, 255, 150), blur=2)
    for x, y in [(214, 444), (340, 448), (256, 464)]:
        p.circle(x, y, 5, fill='#e3f7ff', outline='#7cc6df', width=2)
    return p


@recipe
def seahorse(p):
    p = background('underwater')
    p.soft((176, 410, 356, 490), (8, 40, 70, 90), blur=14)
    gold = '#f2a83a'
    darkg = '#c47a22'
    lightg = '#ffd98a'
    # curled tail (stack of shrinking ellipses)
    for cx, cy, rx, ry in [(252, 418, 32, 26), (282, 444, 24, 20), (262, 466, 17, 14), (236, 470, 11, 9)]:
        p.circle(cx, cy, rx, ry, fill=gold, outline=INK, width=4)
    # ridges on the tail
    for cx, cy in [(252, 418), (282, 444), (262, 466)]:
        p.arc((cx - 14, cy - 10, cx + 14, cy + 10), 200, 340, fill=darkg, width=2.5)
    # upright body
    p.ellipse((214, 232, 318, 420), gold, INK, 5)
    p.ellipse((240, 260, 300, 400), lightg, None)
    # tummy ridges
    for i in range(5):
        p.arc((226, 268 + i * 22, 306, 300 + i * 22), 20, 160, fill=darkg, width=3)
    # back fin
    p.poly([(310, 300), (356, 312), (348, 348), (314, 356)], gold, INK, 4)
    p.line([(320, 318), (344, 326)], fill=darkg, width=2.5)
    # head
    hx, hy = 262, 196
    p.ellipse((hx - 50, hy - 44, hx + 56, hy + 34), gold, INK, 5)
    # crown spikes
    for dx, h in [(-22, 26), (0, 34), (22, 26)]:
        p.poly([(hx + dx - 9, hy - 34), (hx + dx, hy - 34 - h), (hx + dx + 9, hy - 34)], lightg, INK, 3)
    # tube snout
    p.poly([(hx + 34, hy + 2), (hx + 112, hy + 22), (hx + 108, hy + 42), (hx + 30, hy + 26)], gold, INK, 4)
    p.circle(hx + 104, hy + 24, 5, 5, fill=darkg, outline=INK, width=2)
    # eye
    p.circle(hx - 4, hy - 4, 11, 13, fill='#fffdf4', outline=INK, width=3)
    p.circle(hx - 2, hy - 4, 6.5, 7.5, fill='#2b1d1a', outline=None)
    p.circle(hx - 4, hy - 7, 2.4, fill='#ffffff', outline=None)
    blush(p, hx + 2, hy + 18, sep=24, rx=9, ry=5)
    smile(p, hx + 8, hy + 14, 12, 7, INK, 2.5)
    # bubbles
    p.bubbles([(356, 190, 10), (380, 150, 6), (396, 214, 5)])
    return p


@recipe
def starfish(p):
    p = background('underwater')
    p.soft((110, 420, 420, 500), (8, 40, 70, 100), blur=14)
    # sand mound
    p.ellipse((100, 424, 430, 512), '#e9cf9a', None)
    cx, cy = 258, 302
    red = '#ff8a4d'
    darkr = '#d9622f'
    lightr = '#ffc28a'
    # five arms radiating from the center (upright star)
    arms = [(0.0, 1.0), (0.95, 0.31), (0.59, -0.81), (-0.59, -0.81), (-0.95, 0.31)]
    for dx, dy in arms:
        R = 168
        px, py = -dy, dx
        tipx, tipy = cx + dx * R, cy + dy * R
        bx, by = cx + dx * R * 0.66, cy + dy * R * 0.66
        p.poly([(cx + px * 40, cy + py * 40), (bx + px * 26, by + py * 26), (tipx, tipy),
                (bx - px * 26, by - py * 26), (cx - px * 40, cy - py * 40)], red, INK, 4.5)
        p.circle(tipx, tipy, 26, fill=red, outline=INK, width=4.5)
        # dots along each arm
        for t in (0.42, 0.62, 0.8):
            px = cx + dx * 168 * t
            py = cy + dy * 156 * t
            p.circle(px, py, 7, 6, fill=lightr, outline=None)
    # rounder center
    p.circle(cx, cy, 62, 56, fill=red, outline=INK, width=5)
    p.circle(cx, cy, 44, 40, fill=lightr, outline=None)
    # cute face
    eyes(p, cx, cy - 6, sep=20, r=9)
    smile(p, cx, cy + 14, 18, 10, INK, 3)
    blush(p, cx, cy + 6, sep=34, rx=9, ry=5)
    # bubbles
    p.bubbles([(88, 180, 8), (112, 148, 5), (420, 210, 7)])
    return p


@recipe
def manatee(p):
    p = background('underwater')
    p.soft((110, 420, 420, 500), (8, 40, 70, 100), blur=14)
    grey = '#9aa7b0'
    darkg = '#74838f'
    lightg = '#d9e4ea'
    # paddle tail
    p.ellipse((74, 328, 220, 470), grey, INK, 5)
    p.ellipse((96, 356, 184, 452), lightg, None)
    p.arc((130, 360, 180, 440), 180, 340, fill=darkg, width=4)
    # big round body
    p.ellipse((158, 268, 386, 464), grey, INK, 5)
    p.ellipse((206, 344, 356, 448), lightg, None)
    # flippers
    p.poly([(206, 360), (146, 404), (162, 440), (238, 402)], darkg, INK, 4)
    p.poly([(338, 360), (400, 406), (386, 442), (306, 402)], grey, INK, 4)
    # head merged with body, round face
    hx, hy = 302, 306
    p.ellipse((hx - 96, hy - 78, hx + 92, hy + 70), grey, INK, 5)
    # big whiskery snout
    p.ellipse((hx - 40, hy + 6, hx + 86, hy + 64), lightg, INK, 4)
    for sx in (-1, 1):
        for i in range(3):
            p.line([(hx + 22 + sx * 16, hy + 38 + i * 6), (hx + 22 + sx * 44, hy + 32 + i * 9)], fill='#5a6670', width=2)
    nose(p, hx + 22, hy + 18, 8, 5, '#4a5560')
    nose(p, hx + 48, hy + 18, 8, 5, '#4a5560')
    smile(p, hx + 30, hy + 36, 22, 12, INK, 3)
    # eyes high on the head
    eyes(p, hx + 10, hy - 30, sep=38, r=8)
    blush(p, hx + 14, hy - 6, sep=58, rx=12, ry=6)
    # bubbles and sea grass
    p.bubbles([(86, 180, 9), (110, 148, 5), (420, 190, 7), (442, 230, 4)])
    p.grass([48, 74, 100, 440, 470], 470, '#2c9a7a', 34)
    return p


# ---------------------------------------------------------------------------
# Small creatures
# ---------------------------------------------------------------------------

@recipe
def ladybug(p):
    p = background('garden')
    # big green leaf under the ladybug
    p.ellipse((100, 350, 420, 492), '#6fbf5a', INK, 4)
    p.line([(110, 430), (410, 430)], fill='#3f8f46', width=4)
    for x in range(150, 400, 50):
        p.line([(x, 430), (x + 26, 396)], fill='#3f8f46', width=2.5)
    p.shadow(268, 452, 120)
    red = '#e64a3a'
    darkr = '#b32d24'
    # little legs
    for sx in (-1, 1):
        for i in range(3):
            x = 268 + sx * 88
            y = 356 + i * 26
            p.line([(x - sx * 14, y), (x + sx * 22, y + 8)], fill=INK, width=9)
            p.line([(x - sx * 14, y), (x + sx * 22, y + 8)], fill='#2f2c3a', width=4)
    # red domed shell
    p.ellipse((174, 232, 362, 448), red, INK, 5.5)
    # center seam
    p.line([(268, 244), (268, 444)], fill=INK, width=4)
    # black spots
    for x, y, r in [(214, 296, 20), (322, 296, 20), (204, 360, 17), (332, 360, 17), (232, 406, 14), (304, 406, 14)]:
        p.circle(x, y, r, r * 0.92, fill='#2f2c3a', outline=None)
        p.circle(x - r * 0.3, y - r * 0.32, r * 0.22, fill='#5a5668', outline=None)
    # shiny highlight on the shell
    p.arc((198, 248, 338, 420), 200, 260, fill='#ffb3a0', width=6)
    # black head with cute eyes
    hx, hy = 268, 214
    p.ellipse((hx - 54, hy - 44, hx + 54, hy + 44), '#2f2c3a', INK, 5)
    eyes(p, hx, hy - 4, sep=22, r=11, col='#fffdf4')
    for ex in (hx - 22, hx + 22):
        p.circle(ex, hy - 2, 6, 7, fill='#2b1d1a', outline=None)
        p.circle(ex - 2, hy - 5, 2.2, fill='#ffffff', outline=None)
    smile(p, hx, hy + 20, 16, 9, '#fffdf4', 3)
    # antennae
    p.arc((hx - 76, hy - 120, hx - 16, hy - 30), 190, 280, fill=INK, width=5)
    p.arc((hx + 16, hy - 120, hx + 76, hy - 30), 260, 350, fill=INK, width=5)
    p.circle(hx - 58, hy - 104, 8, fill='#2f2c3a', outline=INK, width=2.5)
    p.circle(hx + 58, hy - 104, 8, fill='#2f2c3a', outline=INK, width=2.5)
    blush(p, hx, hy + 10, sep=32, rx=9, ry=5, col=(255, 160, 140, 120))
    return p


@recipe
def dragonfly(p):
    p = background('meadow')
    p.shadow(268, 466, 84, 12, 55)
    teal = '#3fb8b0'
    darkt = '#1f7f80'
    wing = '#dff4ff'
    # four clear wings behind the body
    for sx in (-1, 1):
        p.ellipse((min(268 + sx * 14, 268 + sx * 178), 246, max(268 + sx * 14, 268 + sx * 178), 296), wing, INK, 3.5)
        p.ellipse((min(268 + sx * 14, 268 + sx * 150), 294, max(268 + sx * 14, 268 + sx * 150), 344), wing, INK, 3.5)
        for i in range(3):
            p.line([(268 + sx * 36, 262 + i * 10), (268 + sx * 150, 252 + i * 8)], fill='#8fc4dd', width=2)
            p.line([(268 + sx * 36, 306 + i * 9), (268 + sx * 128, 302 + i * 8)], fill='#8fc4dd', width=2)
    # long segmented abdomen
    p.ellipse((244, 316, 292, 474), teal, INK, 4.5)
    for i in range(6):
        p.line([(246, 340 + i * 22), (290, 340 + i * 22)], fill=darkt, width=4)
    p.poly([(252, 464), (268, 490), (284, 464)], teal, INK, 4)
    # thorax and legs
    p.circle(268, 288, 30, 28, fill=teal, outline=INK, width=4.5)
    for sx in (-1, 1):
        for i in range(3):
            p.line([(268 + sx * 26, 280 + i * 12), (268 + sx * 64, 300 + i * 18)], fill=INK, width=6)
            p.line([(268 + sx * 26, 280 + i * 12), (268 + sx * 64, 300 + i * 18)], fill=darkt, width=3)
    # big head with huge compound eyes
    hx, hy = 268, 232
    p.ellipse((hx - 50, hy - 44, hx + 50, hy + 40), teal, INK, 4.5)
    for ex in (hx - 26, hx + 26):
        p.circle(ex, hy - 6, 24, 26, fill='#fffdf4', outline=INK, width=3.5)
        p.circle(ex, hy - 4, 14, 12, fill='#2b6f9a', outline=None)
        p.circle(ex - 4, hy - 12, 4.5, fill='#ffffff', outline=None)
    smile(p, hx, hy + 22, 16, 8, INK, 2.5)
    blush(p, hx, hy + 12, sep=32, rx=9, ry=5)
    return p


@recipe
def chameleon(p):
    p = background('rainforest')
    green = '#5fbf5a'
    darkg = '#3a8f46'
    lightg = '#c9f0a8'
    # branch across the scene
    p.line([(40, 408), (250, 396), (472, 410)], fill=INK, width=26)
    p.line([(40, 408), (250, 396), (472, 410)], fill='#8a5a3b', width=16)
    p.line([(60, 400), (230, 390)], fill='#b07c52', width=5)
    # leaf on the branch
    p.poly([(404, 392), (446, 344), (478, 366), (432, 404)], '#4f9f55', INK, 3.5)
    p.line([(418, 388), (452, 356)], fill='#2f7045', width=2.5)
    p.shadow(266, 436, 96, 14, 60)
    # curled tail (spiral of shrinking circles on the left)
    for cx, cy, r in [(166, 384, 34), (134, 372, 28), (122, 340, 22), (138, 316, 15)]:
        p.circle(cx, cy, r, fill=green, outline=INK, width=4.5)
    # body arching over the branch
    p.ellipse((178, 286, 372, 420), green, INK, 5)
    p.ellipse((224, 340, 336, 404), lightg, None)
    # stripes and spots
    for i in range(5):
        p.line([(212 + i * 30, 296), (206 + i * 30, 350)], fill=darkg, width=6)
    # gripping feet
    for x in (226, 330):
        p.ellipse((x - 26, 386, x + 26, 428), darkg, INK, 3.5)
        for dx in (-14, 0, 14):
            p.line([(x + dx, 420), (x + dx, 438)], fill=darkg, width=6)
    # head with casque crest
    hx, hy = 352, 274
    p.poly([(hx - 46, hy - 34), (hx - 4, hy - 78), (hx + 8, hy - 34)], darkg, INK, 4)
    p.ellipse((hx - 50, hy - 42, hx + 52, hy + 42), green, INK, 5)
    # big turret eye
    p.circle(hx + 16, hy - 4, 26, 26, fill=green, outline=INK, width=4.5)
    p.circle(hx + 16, hy - 4, 15, 15, fill='#ffd24d', outline=INK, width=3)
    p.circle(hx + 18, hy - 4, 8.5, 9, fill='#2b1d1a', outline=None)
    p.circle(hx + 14, hy - 9, 3, fill='#ffffff', outline=None)
    # smile and blush
    smile(p, hx + 12, hy + 22, 22, 10, INK, 3)
    blush(p, hx - 8, hy + 14, sep=26, rx=9, ry=5)
    return p


def main():
    names = sys.argv[1:] or sorted(RECIPES)
    for name in names:
        fn = RECIPES.get(name)
        if not fn:
            raise SystemExit('unknown creature: ' + name)
        p = fn()
        path = finish3(p, name)
        print(name, '->', path)


if __name__ == '__main__':
    main()

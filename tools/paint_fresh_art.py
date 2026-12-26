#!/usr/bin/env python3
"""Paint the fresh creature pictures for the 29 creatures missing from the
original 580 cards. Same hand-drawn, inked, soft-colour style as the original
set. Each creature is drawn upright once; no picture is rotated or mirrored.

Usage: python3 tools/paint_fresh_art.py [species ...]
Writes tools/fresh_art/<species>.jpg (512x512 JPEG).
"""
import sys
from fresh_art_lib import Painter, background, finish, INK, light, dark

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


def cheek_spot(p, pts, col, r=8, ry=None):
    for x, y in pts:
        p.ellipse((x - r, y - (ry or r), x + r, y + (ry or r)), col, None)


def hooves(p, boxes, col='#4a3a32'):
    for x0, y0, x1, y1 in boxes:
        p.ellipse((x0 - 2, y1 - 10, x1 + 2, y1 + 5), col, INK, 2.5)


def legs(p, xs, top, bottom, w, col, hoof='#4a3a32'):
    for i, x in enumerate(xs):
        shade = light(col, 0.12) if i >= len(xs) // 2 else dark(col, 0.08)
        p.rect((x - w, top, x + w, bottom), shade, INK, 3.5, radius=w * 0.7)
    hooves(p, [(x - w, bottom - 14, x + w, bottom) for x in xs], hoof)


def draw_horse(p, body, mane, muzzle, legs_h=72, w=15, chubby=0, fluffy=False,
               ear_len=1.0, patch=False, blaze=True, tail_kind='hair', eye_r=8):
    # tail first
    tc = mane
    if tail_kind == 'tuft':
        p.line([(176, 300), (150, 320), (142, 356)], fill=tc, width=22)
        p.line([(176, 300), (150, 320), (142, 356)], fill=light(tc, 0.15), width=12)
        p.ellipse((122, 344, 160, 386), dark(tc, 0.2), INK, 3)
    else:
        p.poly([(180, 296), (150, 310), (128, 372), (154, 388), (178, 340)], tc, INK, 3.5)
        p.poly([(170, 316), (140, 352), (136, 378), (152, 372), (168, 334)], light(tc, 0.3), None)
    ground = 448
    body_cy = 330 - chubby * 6
    rx, ry = 94 + chubby * 10, 64 + chubby * 8
    # back legs
    legs(p, [192, 228], body_cy + ry * 0.45, ground, w, dark(body, 0.08))
    p.ellipse((270 - rx + 8, body_cy - ry, 270 + rx - 4, body_cy + ry), body, INK, 4.5)
    # belly highlight
    p.ellipse((215, body_cy + 6, 325, body_cy + ry - 6), light(body, 0.25), None)
    if patch:
        for x, y, r in [(222, 312, 26), (310, 355, 22), (255, 290, 18), (300, 302, 14)]:
            p.circle(x, y, r, r * 0.86, fill='#6b432b', outline=None)
    # front legs
    legs(p, [318, 352], body_cy + ry * 0.35, ground, w, body)
    # neck
    p.poly([(315, 318), (342, 232), (386, 214), (410, 252), (352, 338)], body, INK, 4.5)
    p.poly([(328, 300), (350, 244), (370, 236), (384, 260), (348, 314)], light(body, 0.18), None)
    # head
    hx, hy = 382, 216
    p.ellipse((hx - 48, hy - 34, hx + 46, hy + 38), body, INK, 4.5)
    # ears
    for ex, tilt in [(hx - 28, -1), (hx + 24, 1)]:
        p.poly([(ex - 9, hy - 28), (ex + tilt * 8, hy - 28 - 34 * ear_len),
                (ex + 11, hy - 26)], body, INK, 3.5)
        p.poly([(ex - 3, hy - 30), (ex + tilt * 6, hy - 26 - 26 * ear_len),
                (ex + 6, hy - 28)], '#f3b7aa', None)
    # muzzle
    p.ellipse((hx + 8, hy + 2, hx + 48, hy + 36), muzzle, INK, 3.5)
    nose(p, hx + 33, hy + 13, 4.5, 3.2, INK)
    smile(p, hx + 26, hy + 24, 10, 7, INK, 2.5)
    # blaze
    if blaze:
        p.poly([(hx - 4, hy - 26), (hx + 10, hy - 26), (hx + 20, hy + 14), (hx + 6, hy + 8)],
               '#fff4df', None)
    # eye
    p.circle(hx - 8, hy - 6, eye_r, eye_r * 1.15, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 8 - eye_r * 0.3, hy - 6 - eye_r * 0.35, eye_r * 0.35, fill='#ffffff', outline=None)
    blush(p, hx - 12, hy + 16, sep=27, rx=10, ry=5)
    # mane
    if fluffy:
        for i in range(6):
            p.circle(348 - i * 5 + (i % 2) * 8, 214 + i * 17, 19 - i * 1.2, fill=mane, outline=INK, width=3)
        p.circle(356, 196, 22, fill=mane, outline=INK, width=3)
    else:
        p.poly([(340, 190), (370, 180), (365, 208), (392, 214), (356, 232), (372, 258),
                (344, 270), (356, 296), (322, 310), (330, 246)], mane, INK, 3.5)
    p.ellipse((hx - 28, hy - 36, hx + 4, hy - 14), mane, INK, 3)
    return ground


@recipe
def foal(p):
    p.gradient('#a9dcf5', '#e9f7d9', 0, 310)
    p.sun(430, 72, 24); p.cloud(95, 86, 0.9); p.cloud(300, 58, 0.65)
    p.ellipse((-80, 260, 590, 430), '#a8d88c', None)
    p.ellipse((-120, 320, 640, 610), '#82c272', INK, 0)
    p.ellipse((-40, 370, 420, 630), '#78b868', None)
    p.grass([45, 75, 110, 420, 455, 480], 394, '#4f8f4b')
    p.flower(64, 402); p.flower(438, 410, '#ffe37a')
    p.shadow(278, 456, 128)
    draw_horse(p, '#d9a05f', '#7a4a2c', '#f0c9a4', legs_h=82, w=13, chubby=0,
               ear_len=1.05, blaze=True, eye_r=10)
    # white sock and star
    for x in (228, 352):
        p.rect((x - 15, 424, x + 15, 445), '#fff4e2', INK, 3, radius=8)
    p.poly([(373, 186), (383, 172), (393, 186), (383, 192)], '#fff4e2', None)


@recipe
def colt(p):
    p.gradient('#a9dcf5', '#e9f7d9', 0, 310)
    p.sun(430, 72, 24); p.cloud(95, 86, 0.9); p.cloud(300, 58, 0.65)
    p.ellipse((-80, 260, 590, 430), '#a8d88c', None)
    p.ellipse((-120, 320, 640, 610), '#82c272', INK, 0)
    p.ellipse((-40, 370, 420, 630), '#78b868', None)
    p.grass([45, 75, 110, 420, 455, 480], 394, '#4f8f4b')
    p.flower(64, 402); p.flower(438, 410, '#ffe37a')
    p.shadow(278, 456, 128)
    draw_horse(p, '#9a643c', '#3d2a22', '#e8c5a2', legs_h=80, w=14, chubby=0,
               ear_len=0.9, blaze=True, eye_r=9)
    for x in (228, 352):
        p.rect((x - 14, 426, x + 14, 445), '#4a3328', INK, 3, radius=8)
    # little forelock tuft
    p.poly([(360, 182), (384, 170), (392, 194), (372, 190)], '#3d2a22', INK, 2.5)


@recipe
def pony(p):
    p.gradient('#a9dcf5', '#e9f7d9', 0, 310)
    p.sun(430, 72, 24); p.cloud(95, 86, 0.9); p.cloud(300, 58, 0.65)
    p.ellipse((-80, 260, 590, 430), '#a8d88c', None)
    p.ellipse((-120, 320, 640, 610), '#82c272', INK, 0)
    p.ellipse((-40, 370, 420, 630), '#78b868', None)
    p.grass([45, 75, 110, 420, 455, 480], 394, '#4f8f4b')
    p.flower(64, 402, '#ff9ec4'); p.flower(438, 410, '#ffe37a')
    p.shadow(278, 456, 132)
    draw_horse(p, '#f0d391', '#fff0c4', '#e8b996', legs_h=52, w=16, chubby=1.0,
               fluffy=True, ear_len=0.85, blaze=True, eye_r=9)
    # ribbons in mane
    for x, y, c in [(330, 232, '#ff8fb1'), (305, 268, '#8fd0ff')]:
        p.circle(x, y, 8, 6, fill=c, outline=INK, width=2)
        p.circle(x - 6, y + 4, 5, 4, fill=c, outline=INK, width=2)


@recipe
def donkey(p):
    p.gradient('#9dd7f4', '#e6f6e0', 0, 300)
    p.sun(432, 66, 23); p.cloud(110, 80, 0.9); p.cloud(290, 58, 0.6)
    p.ellipse((-60, 270, 360, 400), '#b7d98f', None)
    p.ellipse((180, 280, 620, 420), '#a3cf84', None)
    p.rect((340, 238, 410, 300), '#d9584a', INK, 3)
    p.poly([(332, 240), (375, 204), (418, 240)], '#a53c35', INK, 3)
    p.rect((368, 262, 388, 300), '#f7e6c4', INK, 2)
    p.ellipse((-100, 330, 650, 610), '#86c576', INK, 0)
    p.grass([40, 72, 442, 474], 398, '#4f8f4b')
    p.shadow(278, 456, 128)
    draw_horse(p, '#a9adb5', '#6b625f', '#f1ebe2', legs_h=62, w=14, chubby=0.2,
               ear_len=1.7, patch=False, blaze=False, tail_kind='tuft', eye_r=8)
    # cross stripe on back
    p.line([(270, 278), (270, 372)], fill='#5b5350', width=5)
    p.line([(215, 322), (325, 322)], fill='#5b5350', width=5)
    # soft muzzle smile and nostrils
    nose(p, 412, 224, 4, 3, '#5a4a44')
    nose(p, 420, 224, 4, 3, '#5a4a44')
    smile(p, 404, 236, 9, 6, INK, 2.5)


@recipe
def mule(p):
    p.gradient('#9dd7f4', '#e6f6e0', 0, 300)
    p.sun(432, 66, 23); p.cloud(110, 80, 0.9); p.cloud(290, 58, 0.6)
    p.ellipse((-60, 270, 360, 400), '#b7d98f', None)
    p.ellipse((180, 280, 620, 420), '#a3cf84', None)
    p.rect((340, 238, 410, 300), '#d9584a', INK, 3)
    p.poly([(332, 240), (375, 204), (418, 240)], '#a53c35', INK, 3)
    p.rect((368, 262, 388, 300), '#f7e6c4', INK, 2)
    p.ellipse((-100, 330, 650, 610), '#86c576', INK, 0)
    p.grass([40, 72, 442, 474], 398, '#4f8f4b')
    p.shadow(278, 456, 130)
    draw_horse(p, '#9a7b62', '#4d3b31', '#e9d4bd', legs_h=68, w=14, chubby=0.15,
               ear_len=1.55, patch=False, blaze=True, tail_kind='tuft', eye_r=8)
    for x in (228, 352):
        p.rect((x - 14, 424, x + 14, 445), '#e9d4bd', INK, 3, radius=8)
    # dark muzzle with pale nose
    p.ellipse((393, 221, 428, 249), '#4d3b31', INK, 3)
    nose(p, 411, 231, 4, 3, '#d9c8b8')


@recipe
def calf(p):
    p.gradient('#9dd7f4', '#e6f6e0', 0, 300)
    p.sun(432, 66, 23); p.cloud(110, 80, 0.9); p.cloud(290, 58, 0.6)
    p.ellipse((-60, 270, 360, 400), '#b7d98f', None)
    p.ellipse((180, 280, 620, 420), '#a3cf84', None)
    p.rect((340, 238, 410, 300), '#d9584a', INK, 3)
    p.poly([(332, 240), (375, 204), (418, 240)], '#a53c35', INK, 3)
    p.rect((368, 262, 388, 300), '#f7e6c4', INK, 2)
    p.ellipse((-100, 330, 650, 610), '#86c576', INK, 0)
    p.grass([40, 72, 442, 474], 398, '#4f8f4b')
    p.shadow(265, 456, 125)
    body = '#fff2df'
    patch = '#8a5a3b'
    # tail
    p.line([(176, 322), (146, 340), (142, 376)], fill=body, width=12)
    p.ellipse((130, 364, 154, 392), patch, INK, 3)
    # body
    p.ellipse((170, 275, 360, 402), body, INK, 4.5)
    p.ellipse((196, 292, 280, 372), patch, None)
    p.ellipse((306, 340, 356, 400), patch, None)
    # legs
    legs(p, [196, 232, 312, 348], 380, 448, 16, body, '#6b4d3b')
    p.rect((182, 424, 212, 448), body, INK, 3, radius=6)
    p.rect((332, 424, 364, 448), body, INK, 3, radius=6)
    # head front-facing
    hx, hy = 280, 232
    for ex, tilt in [(hx - 58, -1), (hx + 58, 1)]:
        p.ellipse((ex - 26, hy - 16, ex + 26, hy + 20), body, INK, 4)
        p.ellipse((ex - 15, hy - 6, ex + 15, hy + 14), '#f6b9b0', None)
    p.ellipse((hx - 58, hy - 34, hx + 58, hy + 50), body, INK, 4.5)
    p.ellipse((hx - 26, hy - 38, hx - 2, hy - 6), patch, None)
    p.ellipse((hx + 20, hy - 24, hx + 42, hy + 2), patch, None)
    # rosy muzzle
    p.ellipse((hx - 28, hy + 10, hx + 28, hy + 42), '#ffc2bb', INK, 3.5)
    nose(p, hx - 10, hy + 21, 5, 3.5, '#a15a5a')
    nose(p, hx + 10, hy + 21, 5, 3.5, '#a15a5a')
    smile(p, hx, hy + 30, 13, 8, INK, 2.5)
    eyes(p, hx, hy - 6, sep=27, r=9)
    blush(p, hx, hy + 12, sep=36, rx=11, ry=6)
    # little tuft
    p.poly([(hx - 14, hy - 34), (hx - 2, hy - 48), (hx + 4, hy - 34),
            (hx + 14, hy - 44), (hx + 18, hy - 30)], patch, INK, 3)
    # bell
    p.circle(hx, hy + 50, 7, fill='#ffd24d', outline=INK, width=2)


@recipe
def moose(p):
    p = background('forest')
    p.shadow(278, 456, 132)
    brown = '#8a5a3b'
    # tail
    p.ellipse((150, 300, 178, 326), dark(brown, 0.2), INK, 3)
    # legs
    legs(p, [192, 230, 314, 352], 355, 448, 16, dark(brown, 0.12), '#3d2c22')
    # body and shoulder hump
    p.ellipse((158, 262, 372, 392), brown, INK, 4.5)
    p.ellipse((290, 248, 382, 338), light(brown, 0.14), INK, 4)
    # neck and head
    p.poly([(325, 300), (350, 238), (404, 226), (420, 280), (360, 340)], brown, INK, 4.5)
    p.ellipse((338, 208, 444, 306), brown, INK, 4.5)
    p.ellipse((398, 252, 468, 312), light(brown, 0.18), INK, 4)
    # dewlap
    p.poly([(372, 300), (398, 344), (412, 304)], dark(brown, 0.12), INK, 3)
    # ears
    p.ellipse((330, 218, 362, 246), '#b98a62', INK, 3)
    p.ellipse((418, 204, 450, 232), '#b98a62', INK, 3)
    # eyes and face
    p.circle(382, 246, 7, 8, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(380, 244, 2.6, fill='#ffffff', outline=None)
    nose(p, 446, 270, 6, 4, '#3b2b26')
    smile(p, 430, 288, 13, 7, INK, 3)
    blush(p, 386, 270, sep=30, rx=10, ry=5)
    # broad palmate antlers
    ant = '#d9b77a'
    for pts in [
        [(358, 208), (330, 150), (300, 126), (286, 150), (306, 166), (282, 176), (308, 190), (300, 208), (336, 220)],
        [(386, 200), (398, 140), (420, 102), (442, 116), (430, 144), (456, 142), (440, 170), (456, 190), (414, 218)],
    ]:
        p.poly(pts, ant, INK, 4)
    for pts in [[(336, 190), (326, 160)], [(348, 200), (319, 188)], [(402, 184), (410, 144)], [(394, 196), (436, 172)]]:
        p.line(pts, fill=dark(ant, 0.25), width=2.5)
    return p


@recipe
def bison(p):
    p = background('plains')
    p.shadow(285, 458, 140)
    brown = '#6f4a32'
    darkb = '#4d3222'
    # tail with tuft
    p.line([(160, 315), (132, 350), (136, 392)], fill=brown, width=8)
    p.ellipse((122, 382, 154, 420), darkb, INK, 3)
    # sturdy legs
    legs(p, [190, 232, 320, 360], 368, 450, 19, darkb, '#2e2119')
    # huge body and shoulder hump
    p.ellipse((146, 278, 388, 420), brown, INK, 5)
    p.ellipse((268, 226, 396, 342), darkb, INK, 5)
    p.ellipse((286, 232, 376, 300), light(brown, 0.15), None)
    # shaggy mane fringe
    for x, y in [(300, 330), (326, 344), (350, 336), (374, 348), (394, 336)]:
        p.poly([(x - 16, y - 20), (x, y + 22), (x + 18, y - 16)], darkb, INK, 2.5)
    # head low in front
    p.ellipse((346, 288, 458, 384), darkb, INK, 5)
    p.ellipse((408, 318, 468, 378), '#8a644a', INK, 4)
    # shaggy forelock and beard
    p.poly([(366, 290), (392, 262), (420, 286), (444, 292), (412, 312)], darkb, INK, 3)
    p.poly([(388, 374), (408, 424), (430, 378)], darkb, INK, 3)
    # horns
    for pts in [[(352, 292), (322, 268), (302, 272), (324, 286), (350, 306)],
                [(386, 286), (404, 254), (424, 250), (412, 270), (398, 296)]]:
        p.poly(pts, '#e8dcc4', INK, 3.5)
    # little bull horns on head
    p.ellipse((436, 284, 466, 304), '#e8dcc4', INK, 3)
    # face
    p.circle(398, 324, 6.5, 7.5, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(396.5, 322, 2.4, fill='#ffffff', outline=None)
    blush(p, 398, 344, sep=26, rx=9, ry=5)
    nose(p, 446, 344, 12, 7, '#2e2119')
    smile(p, 432, 360, 12, 7, INK, 2.5)
    return p


@recipe
def giraffe(p):
    p = background('savanna')
    p.shadow(272, 458, 118)
    gold = '#f2c14e'
    spot = '#a9682f'
    # tail
    p.line([(188, 330), (160, 372), (166, 414)], fill=gold, width=8)
    p.ellipse((154, 402, 182, 430), spot, INK, 3)
    # long legs
    legs(p, [206, 246, 310, 350], 360, 450, 15, gold, '#5a3d28')
    # body
    p.ellipse((176, 292, 368, 408), gold, INK, 4.5)
    # long neck
    p.poly([(306, 336), (332, 170), (384, 162), (394, 214), (366, 356)], gold, INK, 4.5)
    # patches on neck and body
    for x, y, rx, ry in [(252, 330, 22, 18), (300, 358, 20, 16), (216, 364, 15, 12),
                         (342, 218, 17, 19), (358, 276, 16, 20), (350, 322, 16, 16)]:
        p.ellipse((x - rx, y - ry, x + rx, y + ry), spot, None)
    # head
    hx, hy = 382, 150
    p.ellipse((hx - 36, hy - 26, hx + 44, hy + 38), gold, INK, 4)
    p.ellipse((hx + 6, hy + 2, hx + 46, hy + 34), '#f6dcae', INK, 3.5)
    # ossicones (little horns)
    for dx, col in [(-16, spot), (10, spot)]:
        p.line([(hx + dx, hy - 22), (hx + dx - 4, hy - 48)], fill=col, width=6)
        p.circle(hx + dx - 4, hy - 50, 7, fill=col, outline=INK, width=3)
    # ears
    p.ellipse((hx - 48, hy - 18, hx - 18, hy + 6), gold, INK, 3)
    p.ellipse((hx + 28, hy - 22, hx + 58, hy + 2), gold, INK, 3)
    # eye and face
    p.circle(hx + 6, hy - 4, 7, 8, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx + 4.5, hy - 6, 2.5, fill='#ffffff', outline=None)
    nose(p, hx + 28, hy + 14, 4.5, 3, '#5a3d28')
    smile(p, hx + 22, hy + 25, 11, 7, INK, 2.5)
    blush(p, hx + 4, hy + 16, sep=26, rx=9, ry=5)
    # mane
    for i in range(6):
        p.circle(338 - i * 2, 170 + i * 22, 9, fill=spot, outline=INK, width=2.5)
    return p


@recipe
def hippo(p):
    p = background('river')
    p.shadow(266, 452, 138)
    col = '#9d8fb5'
    darkc = '#7a6c93'
    # short legs
    legs(p, [188, 228, 328, 362], 382, 450, 21, darkc, '#5b4e70')
    # round barrel body
    p.ellipse((142, 286, 396, 438), col, INK, 5)
    p.ellipse((210, 340, 360, 426), light(col, 0.25), None)
    # big head
    hx, hy = 268, 280
    p.ellipse((hx - 100, hy - 66, hx + 100, hy + 72), col, INK, 5)
    # tiny ears on top
    for ex in (hx - 66, hx + 66):
        p.ellipse((ex - 17, hy - 82, ex + 17, hy - 48), col, INK, 3.5)
        p.ellipse((ex - 8, hy - 74, ex + 8, hy - 56), '#e9a8b8', None)
    # huge round snout
    p.ellipse((hx - 82, hy + 4, hx + 82, hy + 78), light(col, 0.14), INK, 4.5)
    # nostrils
    for nx in (hx - 36, hx + 36):
        p.ellipse((nx - 12, hy + 24, nx + 12, hy + 42), darkc, INK, 2.5)
    # smile and cheeks
    smile(p, hx, hy + 46, 44, 22, INK, 3.5)
    for tx in (hx - 18, hx + 18):
        p.rect((tx - 6, hy + 64, tx + 6, hy + 76), '#fff8ec', INK, 2, radius=3)
    # eyes high on head
    eyes(p, hx, hy - 34, sep=46, r=8)
    blush(p, hx, hy + 6, sep=68, rx=12, ry=7)
    # little water splash at feet
    p.soft((140, 440, 400, 470), (210, 240, 255, 120), blur=2)
    return p


@recipe
def walrus(p):
    p = background('ice')
    p.shadow(262, 456, 136)
    col = '#a98a78'
    darkc = '#7d6052'
    # back flippers
    p.ellipse((150, 380, 238, 458), darkc, INK, 4)
    p.ellipse((286, 380, 374, 458), darkc, INK, 4)
    # big sitting body
    p.ellipse((158, 246, 380, 466), col, INK, 5)
    p.ellipse((206, 320, 336, 448), light(col, 0.24), None)
    # side flippers
    p.ellipse((112, 344, 190, 420), darkc, INK, 4.5)
    p.ellipse((346, 344, 424, 420), darkc, INK, 4.5)
    # head
    hx, hy = 268, 240
    p.ellipse((hx - 78, hy - 66, hx + 78, hy + 66), col, INK, 5)
    # muzzle
    p.ellipse((hx - 56, hy + 2, hx + 56, hy + 60), '#d9c2b0', INK, 4)
    # cheeks / whisker pads
    for sx in (-1, 1):
        cx = hx + sx * 34
        p.ellipse((cx - 26, hy + 14, cx + 26, hy + 48), '#e8d5c6', None)
        for i in range(3):
            p.line([(cx + sx * 6, hy + 26 + i * 6), (cx + sx * 44, hy + 18 + i * 10)], fill='#5a4438', width=2)
            p.circle(cx + sx * 46, hy + 18 + i * 10, 2, fill='#5a4438', outline=None)
    # long white tusks pointing down
    for sx in (-1, 1):
        x = hx + sx * 25
        p.poly([(x - 9, hy + 44), (x + 9, hy + 44), (x + 5, hy + 126), (x - 2, hy + 142), (x - 8, hy + 122)],
               '#fff7e6', INK, 3.5)
        p.line([(x - 2, hy + 52), (x - 2, hy + 116)], fill='#e6d5bb', width=2)
    # nose
    p.ellipse((hx - 15, hy + 8, hx + 15, hy + 28), '#5a4438', INK, 3)
    # eyes
    eyes(p, hx, hy - 28, sep=34, r=7.5)
    blush(p, hx, hy - 4, sep=52, rx=10, ry=6)
    # wrinkles
    p.arc((hx - 54, hy - 12, hx - 22, hy + 16), 200, 330, fill=darkc, width=2.5)
    p.arc((hx + 22, hy - 12, hx + 54, hy + 16), 210, 340, fill=darkc, width=2.5)
    return p



@recipe
def meerkat(p):
    p = background('savanna')
    p.shadow(256, 452, 78)
    col = '#c99a62'
    lightc = '#f0d5a8'
    p.line([(236, 414), (180, 436), (146, 414), (134, 390)], fill=col, width=10)
    p.line([(236, 414), (180, 436), (146, 414), (134, 390)], fill=light(col, 0.2), width=4)
    p.ellipse((214, 408, 256, 452), dark(col, 0.12), INK, 3.5)
    p.ellipse((270, 408, 312, 452), col, INK, 3.5)
    p.ellipse((206, 268, 318, 430), col, INK, 4.5)
    p.ellipse((240, 300, 296, 420), lightc, None)
    p.poly([(228, 298), (196, 330), (210, 348), (248, 328)], col, INK, 3.5)
    p.poly([(292, 298), (322, 332), (308, 350), (272, 328)], col, INK, 3.5)
    p.ellipse((196, 328, 220, 352), dark(col, 0.12), INK, 3)
    p.ellipse((300, 330, 324, 354), dark(col, 0.12), INK, 3)
    hx, hy = 262, 240
    p.ellipse((hx - 48, hy - 42, hx + 48, hy + 42), col, INK, 4.5)
    p.ellipse((hx - 32, hy + 2, hx + 32, hy + 38), lightc, None)
    for ex in (hx - 44, hx + 44):
        p.circle(ex, hy - 30, 15, 12, fill=dark(col, 0.18), outline=INK, width=3)
        p.circle(ex, hy - 30, 7, 6, fill='#e9a8b8', outline=None)
    for sx in (-1, 1):
        p.ellipse((hx + sx * 24 - 16, hy - 18, hx + sx * 24 + 16, hy + 10), '#6b4a35', None)
    eyes(p, hx, hy - 4, sep=24, r=7.5, col='#1f1614')
    p.ellipse((hx - 17, hy + 10, hx + 17, hy + 34), lightc, INK, 2.5)
    nose(p, hx, hy + 16, 6, 4, '#4a3328')
    smile(p, hx, hy + 22, 13, 8, INK, 2.5)
    blush(p, hx, hy + 10, sep=34, rx=9, ry=5)
    p.circle(134, 390, 8, fill='#4a3328', outline=INK, width=2.5)
    return p


@recipe
def marmot(p):
    p = background('mountain')
    p.shadow(266, 458, 122)
    p.rock(270, 438, 128, 34, '#9aa2ad')
    col = '#9a6b45'
    lightc = '#d9b28a'
    p.ellipse((158, 366, 208, 406), dark(col, 0.15), INK, 3.5)
    p.ellipse((158, 296, 378, 444), col, INK, 5)
    p.ellipse((214, 336, 336, 430), lightc, None)
    p.ellipse((222, 350, 314, 430), lightc, None)
    p.ellipse((208, 338, 250, 378), dark(col, 0.08), INK, 3.5)
    p.ellipse((286, 338, 328, 378), dark(col, 0.08), INK, 3.5)
    hx, hy = 268, 262
    p.ellipse((hx - 76, hy - 62, hx + 76, hy + 66), col, INK, 5)
    for sx in (-1, 1):
        p.ellipse((hx + sx * 52 - 30, hy + 2, hx + sx * 52 + 30, hy + 52), lightc, INK, 3.5)
        p.ellipse((hx + sx * 72 - 26, hy + 14, hx + sx * 72 + 26, hy + 50), '#f0d5b8', None)
    for ex in (hx - 54, hx + 54):
        p.circle(ex, hy - 52, 19, 16, fill=dark(col, 0.12), outline=INK, width=3.5)
        p.circle(ex, hy - 52, 9, 7, fill='#e9a8b8', outline=None)
    eyes(p, hx, hy - 12, sep=28, r=8.5)
    p.ellipse((hx - 14, hy + 4, hx + 14, hy + 24), '#5a3c2a', INK, 2.5)
    p.ellipse((hx - 18, hy + 22, hx + 18, hy + 44), '#f0d5b8', None)
    p.rect((hx - 13, hy + 30, hx - 1, hy + 52), '#fffaf0', INK, 2.5, radius=4)
    p.rect((hx + 1, hy + 30, hx + 13, hy + 52), '#fffaf0', INK, 2.5, radius=4)
    smile(p, hx, hy + 24, 16, 9, INK, 2.5)
    blush(p, hx, hy + 10, sep=50, rx=12, ry=6)
    p.poly([(hx - 10, hy - 62), (hx, hy - 76), (hx + 8, hy - 62), (hx + 18, hy - 72), (hx + 22, hy - 58)],
           dark(col, 0.15), INK, 2.5)
    return p


@recipe
def stoat(p):
    p = background('meadow')
    p.rock(268, 438, 122, 32, '#9aa2ad')
    p.shadow(276, 456, 110)
    col = '#a8703f'
    p.line([(200, 402), (160, 414), (132, 392), (126, 366)], fill=col, width=14)
    p.line([(200, 402), (160, 414), (132, 392), (126, 366)], fill=light(col, 0.15), width=6)
    p.circle(124, 360, 12, fill='#2f2622', outline=INK, width=3)
    p.ellipse((204, 286, 326, 432), col, INK, 4.5)
    p.ellipse((246, 306, 318, 428), '#fff5e4', None)
    p.ellipse((210, 418, 262, 446), '#4a3528', INK, 3)
    p.ellipse((268, 418, 322, 446), '#4a3528', INK, 3)
    p.ellipse((214, 326, 250, 360), dark(col, 0.1), INK, 3)
    p.ellipse((286, 326, 322, 360), dark(col, 0.1), INK, 3)
    hx, hy = 270, 252
    p.ellipse((hx - 50, hy - 42, hx + 50, hy + 40), col, INK, 4.5)
    p.ellipse((hx - 26, hy + 2, hx + 26, hy + 38), '#fff5e4', None)
    for ex in (hx - 40, hx + 40):
        p.circle(ex, hy - 30, 15, 13, fill=dark(col, 0.14), outline=INK, width=3)
        p.circle(ex, hy - 30, 7, 5, fill='#e9a8b8', outline=None)
    eyes(p, hx, hy - 8, sep=24, r=7.5)
    nose(p, hx, hy + 10, 6, 4, '#e07f8a')
    smile(p, hx, hy + 18, 12, 7, INK, 2.5)
    for sx in (-1, 1):
        for dy in (12, 19):
            p.line([(hx + sx * 16, hy + dy), (hx + sx * 42, hy + dy - 3)], fill='#5a4438', width=1.8)
    blush(p, hx, hy + 2, sep=34, rx=9, ry=5)
    return p


@recipe
def marten(p):
    p = background('forest')
    p.shadow(270, 452, 126)
    col = '#b5713c'
    lightc = '#f2d7ad'
    p.poly([(184, 356), (118, 330), (84, 268), (110, 240), (158, 286), (204, 316)], dark(col, 0.12), INK, 4.5)
    p.poly([(166, 330), (118, 302), (102, 268), (118, 260), (152, 292), (188, 314)], light(col, 0.2), None)
    legs(p, [212, 252, 314, 350], 382, 446, 14, dark(col, 0.12), '#3d2c22')
    p.ellipse((182, 300, 370, 408), col, INK, 4.5)
    p.ellipse((214, 350, 342, 400), lightc, None)
    p.ellipse((296, 312, 360, 370), '#fff0d6', None)
    hx, hy = 356, 286
    p.ellipse((hx - 46, hy - 36, hx + 48, hy + 38), col, INK, 4.5)
    for ex, ey in [(hx - 32, hy - 30), (hx + 28, hy - 32)]:
        p.circle(ex, ey, 17, 15, fill=dark(col, 0.14), outline=INK, width=3.5)
        p.circle(ex, ey, 8, 6, fill='#e9a8b8', outline=None)
    p.ellipse((hx + 4, hy + 6, hx + 46, hy + 34), lightc, INK, 3)
    nose(p, hx + 37, hy + 16, 5.5, 4, '#3b2b26')
    smile(p, hx + 28, hy + 24, 10, 6, INK, 2.5)
    p.ellipse((hx - 22, hy + 2, hx + 10, hy + 28), '#f7e3c2', None)
    p.circle(hx - 4, hy - 4, 7.5, 9, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 6, hy - 7, 2.7, fill='#ffffff', outline=None)
    blush(p, hx + 8, hy + 14, sep=28, rx=9, ry=5)
    return p


@recipe
def vole(p):
    p = background('meadow')
    p.shadow(268, 454, 104)
    col = '#9a7350'
    lightc = '#e9d3b0'
    p.ellipse((358, 384, 396, 410), dark(col, 0.16), INK, 3)
    p.ellipse((174, 296, 386, 444), col, INK, 5)
    p.ellipse((214, 346, 344, 434), lightc, None)
    p.ellipse((208, 426, 258, 452), '#d9a98a', INK, 3)
    p.ellipse((298, 426, 348, 452), '#d9a98a', INK, 3)
    hx, hy = 274, 274
    p.ellipse((hx - 66, hy - 54, hx + 66, hy + 58), col, INK, 5)
    p.ellipse((hx - 38, hy + 4, hx + 38, hy + 52), lightc, None)
    for ex in (hx - 48, hx + 48):
        p.circle(ex, hy - 44, 18, 16, fill=dark(col, 0.12), outline=INK, width=3.5)
        p.circle(ex, hy - 44, 9, 7, fill='#e9a8b8', outline=None)
    eyes(p, hx, hy - 10, sep=25, r=8)
    p.ellipse((hx - 15, hy + 8, hx + 15, hy + 28), '#f5d9bc', INK, 2.5)
    nose(p, hx, hy + 14, 6, 4.5, '#e07f8a')
    smile(p, hx, hy + 23, 13, 8, INK, 2.5)
    for sx in (-1, 1):
        for dy in (14, 20):
            p.line([(hx + sx * 16, hy + dy), (hx + sx * 44, hy + dy - 2)], fill='#5a4438', width=1.8)
    blush(p, hx, hy + 6, sep=42, rx=10, ry=5)
    p.ellipse((hx - 32, hy + 52, hx - 10, hy + 72), dark(col, 0.08), INK, 3)
    p.ellipse((hx + 10, hy + 52, hx + 32, hy + 72), dark(col, 0.08), INK, 3)
    return p


def draw_big_cat(p, base, belly, spot, head, kind='leopard'):
    # tail
    if kind == 'leopard':
        p.line([(356, 322), (402, 334), (430, 388), (414, 432)], fill=base, width=18)
        p.line([(356, 322), (402, 334), (430, 388), (414, 432)], fill=light(base, 0.2), width=8)
        for x, y in [(388, 328), (412, 348), (428, 380), (424, 408)]:
            p.circle(x, y, 5, 5.5, fill=spot, outline=None)
    elif kind == 'jaguar':
        p.line([(354, 324), (398, 348), (412, 402), (390, 438)], fill=base, width=22)
        for x, y in [(380, 342), (402, 372), (408, 406)]:
            p.circle(x, y, 7, 7.5, fill=spot, outline=None)
    else:
        p.line([(352, 326), (404, 332), (438, 370), (436, 424)], fill=base, width=15)
        for x, y in [(372, 326), (396, 334), (420, 352), (434, 380), (434, 408)]:
            p.line([(x - 6, y), (x + 6, y + 2)], fill=spot, width=7)
    # back legs and body
    legs(p, [200, 236], 372, 446, 17, dark(base, 0.08), '#3d2c22')
    p.ellipse((156, 286, 372, 408), base, INK, 5)
    p.ellipse((200, 346, 330, 398), belly, None)
    legs(p, [310, 344], 378, 446, 17, base, '#3d2c22')
    # spots on body
    rnd = p.rnd
    rnd.seed(11 if kind == 'leopard' else 23 if kind == 'jaguar' else 37)
    for i in range(11 if kind != 'ocelot' else 14):
        x = rnd.randint(180, 350); y = rnd.randint(296, 374)
        if 210 < x < 320 and 344 < y < 392:
            continue
        if kind == 'jaguar':
            p.circle(x, y, 12, 10, fill=dark(spot, 0.1), outline=None)
            p.circle(x, y, 5, 4, fill=spot, outline=None)
        elif kind == 'leopard':
            p.circle(x, y, 9, 8, fill=spot, outline=None)
            p.circle(x + 1, y - 1, 4, 3.5, fill=base, outline=None)
        else:
            p.ellipse((x - 4, y - 9, x + 4, y + 9), spot, None)
    # head
    hx, hy = 262, 246
    p.ellipse((hx - 64, hy - 54, hx + 64, hy + 58), base, INK, 5)
    # ears
    for ex in (hx - 46, hx + 46):
        p.circle(ex, hy - 42, 21, 19, fill=base, outline=INK, width=4)
        p.circle(ex, hy - 42, 10, 9, fill='#f0b8b0', outline=None)
    # forehead spots
    for x, y in [(hx - 16, hy - 34), (hx, hy - 40), (hx + 16, hy - 34), (hx - 28, hy - 22), (hx + 28, hy - 22)]:
        p.ellipse((x - 5, y - 5, x + 5, y + 5), spot, None)
    # cheeks, muzzle
    p.ellipse((hx - 32, hy + 10, hx + 32, hy + 46), belly, INK, 3)
    p.poly([(hx - 13, hy + 14), (hx + 13, hy + 14), (hx, hy + 27)], '#d97b7b', INK, 2.5)
    smile(p, hx, hy + 26, 17, 9, INK, 2.5)
    eyes(p, hx, hy - 4, sep=26, r=8.5, col='#2b1d1a')
    blush(p, hx, hy + 18, sep=42, rx=11, ry=5)
    for sx in (-1, 1):
        for dy in (24, 31):
            p.line([(hx + sx * 28, hy + dy), (hx + sx * 56, hy + dy - 3)], fill='#5a4438', width=2)
    return hx, hy


@recipe
def leopard(p):
    p = background('savanna')
    p.shadow(278, 452, 130)
    draw_big_cat(p, '#e8b45c', '#f7dfb0', '#5a3c26', '#e8b45c', 'leopard')
    return p


@recipe
def jaguar(p):
    p = background('rainforest')
    p.shadow(278, 452, 132)
    draw_big_cat(p, '#d99b4e', '#f5dfb5', '#3b2a22', '#d99b4e', 'jaguar')
    return p


@recipe
def ocelot(p):
    p = background('rainforest')
    p.shadow(276, 452, 122)
    draw_big_cat(p, '#e3b172', '#f8e6c4', '#4a3628', '#e3b172', 'ocelot')
    return p


@recipe
def eagle(p):
    p = background('mountain')
    p.shadow(276, 456, 128)
    brown = '#6b4a35'
    darkb = '#4a3226'
    # spread wings behind the body
    for sx in (-1, 1):
        pts = [(276 + sx * 38, 292), (276 + sx * 112, 238), (276 + sx * 168, 178),
               (276 + sx * 190, 200), (276 + sx * 176, 230), (276 + sx * 190, 246),
               (276 + sx * 158, 280), (276 + sx * 164, 304), (276 + sx * 112, 330),
               (276 + sx * 62, 360)]
        p.poly(pts, brown, INK, 4.5)
        for i in range(4):
            p.line([(276 + sx * (112 + i * 16), 262 + i * 16),
                    (276 + sx * (158 + i * 6), 222 + i * 18)], fill=darkb, width=3)
    # white tail feathers under body
    for i in range(5):
        x = 246 + i * 15
        p.poly([(x, 376), (x + 8, 430), (x + 20, 380)], '#fffdf2', INK, 3)
    # body
    p.ellipse((214, 260, 344, 410), brown, INK, 5)
    p.ellipse((238, 294, 318, 400), '#e9dcc4', None)
    # yellow talons on the branch
    p.line([(70, 432), (220, 420), (440, 430)], fill='#8a5a3b', width=16)
    p.line([(70, 432), (220, 420), (440, 430)], fill='#b07c52', width=8)
    for x in (252, 300):
        p.line([(x, 392), (x, 420)], fill='#f2c14e', width=8)
        for dx in (-12, 0, 12):
            p.line([(x, 420), (x + dx, 432)], fill='#f2c14e', width=6)
        p.line([(x, 392), (x, 420)], fill=INK, width=2)
    # white head and neck
    hx, hy = 278, 206
    p.ellipse((hx - 48, hy - 46, hx + 48, hy + 50), '#fffdf2', INK, 5)
    p.ellipse((hx - 54, hy + 18, hx + 18, hy + 78), '#fffdf2', INK, 4.5)
    # fierce but cute brow and eyes
    for sx in (-1, 1):
        ex = hx + sx * 22
        p.circle(ex, hy - 6, 8.5, 10, fill='#2b1d1a', outline=INK, width=2.5)
        p.circle(ex - 3, hy - 10, 3, fill='#ffffff', outline=None)
        p.line([(ex - 12 * sx, hy - 20), (ex + 14 * sx, hy - 12)], fill=darkb, width=5)
    # hooked yellow beak
    p.poly([(hx + 24, hy - 2), (hx + 72, hy + 10), (hx + 56, hy + 22), (hx + 64, hy + 42),
            (hx + 42, hy + 30), (hx + 22, hy + 20)], '#f2c14e', INK, 4)
    p.line([(hx + 32, hy + 14), (hx + 56, hy + 18)], fill='#b98a2e', width=2.5)
    blush(p, hx + 2, hy + 20, sep=34, rx=10, ry=5)
    # feather tuft on head
    p.poly([(hx - 16, hy - 44), (hx - 4, hy - 62), (hx + 6, hy - 44), (hx + 18, hy - 58), (hx + 20, hy - 40)],
           '#fffdf2', INK, 3)
    return p


@recipe
def falcon(p):
    p = background('mountain')
    p.rock(268, 438, 136, 34, '#9aa2ad')
    p.shadow(274, 454, 122)
    slate = '#6f7f96'
    darks = '#4d5a6e'
    cream = '#f4ead6'
    # long pointed tail down the rock
    p.poly([(238, 350), (246, 444), (276, 410), (304, 440), (316, 348)], darks, INK, 4)
    # sleek body
    p.ellipse((216, 260, 348, 416), slate, INK, 5)
    # cream chest with dark bars
    p.ellipse((250, 286, 326, 404), cream, INK, 3.5)
    for i in range(4):
        p.line([(262, 312 + i * 18), (312, 316 + i * 18)], fill=darks, width=5)
    # folded wing on the side
    p.poly([(222, 290), (196, 360), (224, 408), (262, 350), (268, 292)], darks, INK, 4)
    for i in range(3):
        p.line([(212, 330 + i * 20), (244, 350 + i * 14)], fill=light(darks, 0.25), width=2.5)
    p.poly([(330, 290), (356, 360), (330, 406), (300, 350), (296, 292)], slate, INK, 4)
    # yellow feet
    for x in (258, 306):
        p.line([(x, 396), (x, 428)], fill='#f2c14e', width=8)
        for dx in (-11, 0, 11):
            p.line([(x, 428), (x + dx, 440)], fill='#f2c14e', width=6)
    # head with dark helmet
    hx, hy = 280, 230
    p.ellipse((hx - 48, hy - 42, hx + 48, hy + 44), slate, INK, 5)
    p.ellipse((hx - 44, hy - 40, hx + 36, hy - 4), darks, None)
    # white cheeks and dark malar stripe
    p.ellipse((hx - 34, hy + 4, hx + 18, hy + 38), cream, None)
    p.poly([(hx - 8, hy + 12), (hx + 10, hy + 10), (hx + 2, hy + 38)], darks, INK, 2.5)
    # yellow hooked beak and eye ring
    p.poly([(hx + 14, hy - 6), (hx + 52, hy + 4), (hx + 38, hy + 14), (hx + 44, hy + 28),
            (hx + 28, hy + 18), (hx + 12, hy + 12)], '#f2c14e', INK, 3.5)
    p.circle(hx - 4, hy - 4, 10, 10, fill='#f2c14e', outline=INK, width=2.5)
    p.circle(hx - 4, hy - 4, 6, 7, fill='#2b1d1a', outline=None)
    p.circle(hx - 6, hy - 7, 2.4, fill='#ffffff', outline=None)
    blush(p, hx - 12, hy + 20, sep=26, rx=8, ry=4)
    return p


@recipe
def heron(p):
    p = background('wetland')
    # long legs standing in shallow water
    for x in (230, 286):
        p.line([(x, 360), (x - 4, 450)], fill=INK, width=9)
        p.line([(x, 360), (x - 4, 450)], fill='#d9c46a', width=4)
        for dx in (-14, 0, 14):
            p.line([(x - 4, 450), (x - 4 + dx, 462)], fill=INK, width=6)
            p.line([(x - 4, 450), (x - 4 + dx, 462)], fill='#d9c46a', width=2.5)
    p.shadow(268, 462, 90, 12, 60)
    # body
    col = '#8fa9bf'
    darks = '#5f7a94'
    p.ellipse((180, 280, 366, 390), col, INK, 5)
    p.ellipse((206, 304, 332, 376), '#d9e5ee', None)
    # folded wing with pointed feather tips
    p.poly([(190, 298), (260, 292), (340, 322), (332, 368), (250, 376), (186, 350)], darks, INK, 4)
    for i in range(3):
        p.arc((206 + i * 28, 312, 286 + i * 24, 372), 10, 120, fill=light(darks, 0.3), width=2.5)
    # S-curved neck
    neck = [(326, 300), (338, 250), (310, 200), (330, 160), (366, 148)]
    p.line(neck, fill=INK, width=26)
    p.line(neck, fill='#e9f1f6', width=18)
    # head
    hx, hy = 360, 148
    p.ellipse((hx - 38, hy - 30, hx + 38, hy + 30), '#f4f8fb', INK, 4.5)
    # dark crest plume
    p.poly([(hx - 24, hy - 26), (hx - 58, hy - 42), (hx - 32, hy - 12), (hx - 54, hy - 12), (hx - 24, hy - 2)],
           darks, INK, 3)
    p.circle(hx - 6, hy - 6, 8, 9, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 8, hy - 9, 2.8, fill='#ffffff', outline=None)
    # long dagger bill
    p.poly([(hx + 26, hy - 10), (hx + 128, hy + 10), (hx + 26, hy + 14)], '#f2c14e', INK, 4)
    p.line([(hx + 36, hy + 2), (hx + 110, hy + 9)], fill='#b98a2e', width=2.5)
    blush(p, hx - 12, hy + 12, sep=24, rx=8, ry=4)
    return p


@recipe
def crane(p):
    p = background('wetland')
    # long black legs in the water
    for x in (228, 290):
        p.line([(x, 356), (x - 2, 446)], fill=INK, width=8)
        p.line([(x, 356), (x - 2, 446)], fill='#3a3d46', width=3.5)
        for dx in (-14, 0, 14):
            p.line([(x - 2, 446), (x - 2 + dx, 458)], fill='#3a3d46', width=5)
    p.shadow(270, 458, 96, 12, 55)
    white = '#fffdf4'
    # slightly raised wing
    p.poly([(206, 300), (128, 258), (150, 306), (116, 320), (188, 350), (252, 332)], white, INK, 4.5)
    p.poly([(128, 258), (150, 306), (168, 288), (188, 308), (206, 300), (172, 276)], '#3a3d46', INK, 3)
    # body
    p.ellipse((184, 286, 362, 388), white, INK, 5)
    p.ellipse((212, 310, 330, 374), '#f0e9dc', None)
    # wing feathers with black tips
    p.poly([(216, 300), (330, 312), (350, 356), (322, 382), (250, 372), (210, 340)], '#fff9ec', INK, 4)
    for i in range(4):
        p.poly([(270 + i * 18, 356), (286 + i * 16, 388), (300 + i * 14, 354)], '#3a3d46', None)
    # S neck
    neck = [(328, 300), (334, 248), (302, 200), (318, 160), (350, 146)]
    p.line(neck, fill=INK, width=26)
    p.line(neck, fill=white, width=18)
    # head with red crown, black throat
    hx, hy = 350, 146
    p.ellipse((hx - 34, hy - 26, hx + 36, hy + 28), white, INK, 4.5)
    p.ellipse((hx - 22, hy + 8, hx + 10, hy + 28), '#3a3d46', None)
    p.ellipse((hx - 18, hy - 34, hx + 16, hy - 16), '#e64a4a', INK, 3)
    p.circle(hx - 6, hy - 4, 7.5, 8.5, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx - 8, hy - 7, 2.6, fill='#ffffff', outline=None)
    # long thin bill
    p.poly([(hx + 26, hy - 8), (hx + 120, hy + 6), (hx + 26, hy + 12)], '#d9c46a', INK, 3.5)
    p.line([(hx + 34, hy + 1), (hx + 104, hy + 5)], fill='#a8903a', width=2)
    blush(p, hx - 10, hy + 12, sep=22, rx=8, ry=4)
    return p


@recipe
def robin(p):
    p = background('garden')
    # branch already in the garden; add a small perch under the bird
    col = '#8a5a3b'
    back = '#7a6045'
    breast = '#f0713a'
    # tail pointing down-right
    p.poly([(318, 332), (384, 386), (364, 402), (300, 356)], back, INK, 4)
    # round body
    p.ellipse((212, 280, 350, 402), back, INK, 5)
    p.ellipse((236, 310, 330, 398), breast, INK, 4)
    p.ellipse((256, 318, 318, 380), light(breast, 0.24), None)
    # head
    hx, hy = 274, 252
    p.ellipse((hx - 48, hy - 42, hx + 48, hy + 42), back, INK, 5)
    # orange face patch
    p.ellipse((hx - 20, hy + 4, hx + 34, hy + 38), breast, None)
    eyes(p, hx - 2, hy - 8, sep=24, r=7.5)
    # short orange-yellow beak
    p.poly([(hx + 26, hy - 4), (hx + 58, hy + 4), (hx + 26, hy + 14)], '#f2b84b', INK, 3.5)
    p.line([(hx + 30, hy + 5), (hx + 50, hy + 5)], fill='#a8742a', width=2)
    # little feet on the branch
    for x in (262, 304):
        p.line([(x, 394), (x, 422)], fill='#5a4438', width=5)
        for dx in (-10, 0, 10):
            p.line([(x, 422), (x + dx, 430)], fill='#5a4438', width=4)
    blush(p, hx - 4, hy + 16, sep=32, rx=9, ry=5)
    return p


@recipe
def wren(p):
    p = background('garden')
    col = '#8f6b47'
    lightc = '#f0dfc2'
    # cocked-up short tail
    p.poly([(312, 320), (402, 248), (424, 274), (346, 344)], col, INK, 4.5)
    for i in range(4):
        p.line([(334 + i * 14, 314 - i * 12), (356 + i * 14, 300 - i * 10)], fill='#5a4438', width=3)
    # tiny round body
    p.ellipse((196, 292, 336, 410), col, INK, 5)
    p.ellipse((224, 326, 312, 404), lightc, INK, 3.5)
    for i in range(3):
        p.line([(236, 342 + i * 16), (296, 348 + i * 16)], fill='#b58a5f', width=4)
    # head
    hx, hy = 262, 272
    p.ellipse((hx - 52, hy - 44, hx + 52, hy + 44), col, INK, 5)
    # pale eye stripe and throat
    p.ellipse((hx - 34, hy - 8, hx + 20, hy + 16), light(lightc, 0.1), None)
    p.ellipse((hx - 20, hy + 12, hx + 38, hy + 42), lightc, None)
    eyes(p, hx, hy - 8, sep=23, r=7.5)
    # tiny thin bill
    p.poly([(hx + 26, hy - 4), (hx + 54, hy + 2), (hx + 26, hy + 12)], '#d9a13b', INK, 3)
    for x in (252, 286):
        p.line([(x, 402), (x, 430)], fill='#8a6a45', width=4)
        for dx in (-8, 0, 8):
            p.line([(x, 430), (x + dx, 437)], fill='#8a6a45', width=3.5)
    blush(p, hx - 4, hy + 14, sep=32, rx=9, ry=5)
    return p


@recipe
def dolphin(p):
    p = background('ocean')
    p.shadow(278, 462, 96, 16, 70)
    blue = '#5fa8d6'
    darkb = '#3f84b3'
    belly = '#e3f3fb'
    # upright leap: curved body with tail fluke at the bottom
    p.line([(280, 360), (286, 400), (280, 438)], fill=INK, width=38)
    p.line([(280, 360), (286, 400), (280, 438)], fill=blue, width=30)
    # tail fluke
    p.poly([(280, 424), (224, 456), (240, 478), (282, 454), (324, 478), (340, 456)], blue, INK, 4.5)
    # body
    p.ellipse((220, 190, 344, 392), blue, INK, 5)
    p.ellipse((250, 220, 330, 388), belly, None)
    # dorsal fin
    p.poly([(330, 250), (386, 224), (350, 300), (336, 306)], darkb, INK, 4)
    # side flippers
    p.poly([(224, 300), (170, 324), (178, 354), (238, 340)], darkb, INK, 4)
    p.poly([(338, 300), (390, 326), (382, 356), (326, 340)], blue, INK, 4)
    # head and beak
    hx, hy = 278, 206
    p.ellipse((hx - 58, hy - 54, hx + 58, hy + 50), blue, INK, 5)
    p.poly([(hx - 40, hy + 4), (hx - 112, hy + 10), (hx - 108, hy + 36), (hx - 38, hy + 42)], blue, INK, 4.5)
    p.poly([(hx - 100, hy + 28), (hx - 40, hy + 34), (hx - 96, hy + 38)], '#f7c9cf', None)
    # eye and happy look
    p.circle(hx + 6, hy - 8, 9, 11, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(hx + 3, hy - 12, 3.2, fill='#ffffff', outline=None)
    smile(p, hx - 12, hy + 20, 20, 12, INK, 3)
    blush(p, hx - 16, hy + 8, sep=30, rx=10, ry=5)
    # water splash
    p.soft((190, 444, 370, 486), (230, 248, 255, 150), blur=2)
    for x, y in [(216, 446), (342, 450), (258, 464)]:
        p.circle(x, y, 5, fill='#e3f7ff', outline='#7cc6df', width=2)
    return p


@recipe
def shark(p):
    p = background('underwater')
    p.shadow(270, 372, 142, 30, 70)
    blue = '#6f93ad'
    darkb = '#4d718c'
    belly = '#f0f6f8'
    # tail fin
    p.poly([(120, 292), (44, 214), (66, 290), (40, 372), (124, 322)], darkb, INK, 4.5)
    # body
    p.ellipse((104, 232, 396, 354), blue, INK, 5)
    p.poly([(352, 262), (432, 282), (398, 334), (352, 338)], blue, INK, 4.5)
    p.ellipse((198, 306, 388, 354), belly, None)
    # dorsal fin
    p.poly([(238, 244), (268, 158), (318, 238)], darkb, INK, 4.5)
    p.line([(264, 232), (272, 176)], fill=light(darkb, 0.25), width=3)
    # pectoral fin
    p.poly([(286, 332), (270, 410), (340, 356)], darkb, INK, 4.5)
    # gills
    for i in range(3):
        p.arc((240 + i * 20, 270, 268 + i * 20, 322), 280, 80, fill=darkb, width=3)
    # eye
    p.circle(326, 276, 8.5, 10, fill='#2b1d1a', outline=INK, width=2.5)
    p.circle(323.5, 272.5, 3, fill='#ffffff', outline=None)
    # big friendly toothy grin
    p.arc((338, 292, 424, 340), 12, 158, fill=INK, width=4)
    for i in range(5):
        x = 350 + i * 13
        p.poly([(x, 314), (x + 6, 328), (x + 12, 316)], '#fffdf2', INK, 1.8)
    blush(p, 340, 300, sep=22, rx=9, ry=4)
    # bubbles
    p.bubbles([(410, 200, 8), (432, 168, 5), (386, 162, 4)])
    return p


@recipe
def lobster(p):
    p = background('underwater')
    p.shadow(270, 462, 120, 18, 65)
    red = '#e5563c'
    darkr = '#b03a28'
    # tail fan
    for dx, dy in [(-46, 18), (0, 30), (46, 18)]:
        p.poly([(276, 412), (232 + dx, 470 + dy - 20), (276 + dx, 486 + dy - 26), (320 + dx, 470 + dy - 20)],
               darkr, INK, 4)
    # segmented tail body
    for i, (y, rx, ry) in enumerate([(398, 48, 24), (372, 52, 24), (346, 56, 24), (320, 60, 24)]):
        p.ellipse((276 - rx, y - ry, 276 + rx, y + ry), red if i % 2 == 0 else light(red, 0.12), INK, 4)
    # arms and big claws
    p.line([(238, 286), (160, 250), (130, 208)], fill=INK, width=24)
    p.line([(238, 286), (160, 250), (130, 208)], fill=red, width=16)
    p.line([(314, 286), (392, 250), (422, 208)], fill=INK, width=24)
    p.line([(314, 286), (392, 250), (422, 208)], fill=red, width=16)
    # left claw
    p.ellipse((82, 154, 170, 226), red, INK, 4.5)
    p.poly([(92, 178), (48, 164), (78, 208), (114, 214)], darkr, INK, 4)
    p.line([(90, 172), (122, 206)], fill=INK, width=3)
    # right claw
    p.ellipse((382, 154, 470, 226), red, INK, 4.5)
    p.poly([(460, 178), (504, 164), (474, 208), (438, 214)], darkr, INK, 4)
    p.line([(462, 172), (430, 206)], fill=INK, width=3)
    # head
    hx, hy = 276, 264
    p.ellipse((hx - 66, hy - 52, hx + 66, hy + 58), red, INK, 5)
    p.ellipse((hx - 44, hy + 4, hx + 44, hy + 48), light(red, 0.28), None)
    # eye stalks
    for sx in (-1, 1):
        p.line([(hx + sx * 24, hy - 34), (hx + sx * 30, hy - 62)], fill=INK, width=12)
        p.line([(hx + sx * 24, hy - 34), (hx + sx * 30, hy - 62)], fill=red, width=6)
        p.circle(hx + sx * 30, hy - 68, 12, 13, fill='#fffdf2', outline=INK, width=3)
        p.circle(hx + sx * 30 + sx * 2, hy - 68, 6, 7, fill='#2b1d1a', outline=None)
        p.circle(hx + sx * 30 + sx * 2 - 2, hy - 71, 2, fill='#ffffff', outline=None)
    # antennae
    p.arc((hx - 100, hy - 160, hx - 10, hy - 16), 190, 300, fill=INK, width=6)
    p.arc((hx - 100, hy - 160, hx - 10, hy - 16), 190, 300, fill=light(red, 0.2), width=2.5)
    p.arc((hx + 10, hy - 160, hx + 100, hy - 16), 240, 350, fill=INK, width=6)
    p.arc((hx + 10, hy - 160, hx + 100, hy - 16), 240, 350, fill=light(red, 0.2), width=2.5)
    # smile and little legs
    smile(p, hx, hy + 22, 22, 12, INK, 3)
    blush(p, hx, hy + 8, sep=38, rx=10, ry=5)
    for sx in (-1, 1):
        for i in range(3):
            p.line([(hx + sx * 48, 318 + i * 22), (hx + sx * 92, 330 + i * 24)], fill=INK, width=9)
            p.line([(hx + sx * 48, 318 + i * 22), (hx + sx * 92, 330 + i * 24)], fill=darkr, width=4.5)
    return p


@recipe
def platypus(p):
    p = background('river')
    p.shadow(268, 452, 128)
    col = '#8a6248'
    darkc = '#5f4232'
    lightc = '#c9a683'
    # flat beaver-like tail behind
    p.ellipse((92, 334, 214, 410), darkc, INK, 4.5)
    for i in range(3):
        p.line([(124, 352 + i * 14), (196, 348 + i * 16)], fill='#8a6a56', width=2.5)
    # webbed feet
    for x in (214, 320):
        p.poly([(x - 28, 430), (x, 414), (x + 30, 432), (x + 26, 454), (x - 28, 452)], '#d9a76a', INK, 3.5)
        p.line([(x - 12, 424), (x - 14, 450)], fill='#a67a45', width=2)
        p.line([(x + 8, 422), (x + 8, 450)], fill='#a67a45', width=2)
    # body
    p.ellipse((168, 288, 380, 440), col, INK, 5)
    p.ellipse((212, 344, 334, 430), lightc, None)
    # head
    hx, hy = 288, 266
    p.ellipse((hx - 62, hy - 54, hx + 62, hy + 52), col, INK, 5)
    # small round ears
    for ex in (hx - 46, hx + 42):
        p.circle(ex, hy - 44, 15, 14, fill=darkc, outline=INK, width=3.5)
    # broad duck bill
    p.ellipse((hx - 20, hy + 14, hx + 108, hy + 64), '#d9a353', INK, 4.5)
    p.ellipse((hx + 2, hy + 22, hx + 88, hy + 38), light('#d9a353', 0.35), None)
    for nx, ny in [(hx + 54, hy + 30), (hx + 78, hy + 34)]:
        p.circle(nx, ny, 3.2, 2.4, fill='#5a3c2a', outline=None)
    smile(p, hx + 42, hy + 44, 26, 10, INK, 2.5)
    eyes(p, hx - 2, hy - 12, sep=28, r=8)
    blush(p, hx - 4, hy + 4, sep=40, rx=10, ry=5)
    # little forepaws
    p.ellipse((196, 360, 232, 392), darkc, INK, 3.5)
    p.ellipse((322, 360, 358, 392), darkc, INK, 3.5)
    return p


def main():
    names = sys.argv[1:] or sorted(RECIPES)
    for name in names:
        fn = RECIPES.get(name)
        if not fn:
            raise SystemExit('unknown creature: ' + name)
        p = fn()
        path = finish(p, name)
        print(name, '->', path)


if __name__ == '__main__':
    main()

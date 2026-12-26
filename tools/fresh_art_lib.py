#!/usr/bin/env python3
"""Small drawing kit for the hand-drawn fresh creature pictures.

All shapes use one logical 512x512 canvas, drawn at 1024x1024 and then
smoothed down. Nothing here rotates or mirrors an image: every creature is
drawn upright from scratch with ink outlines, soft colours and a small scene.
"""
import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'tools', 'fresh_art')
INK = '#3b2b26'
W = 512
K = 2


def clamp(v):
    return max(0, min(255, int(v)))


def blend(a, b, t):
    a = tuple(int(a[i:i + 2], 16) for i in (1, 3, 5))
    b = tuple(int(b[i:i + 2], 16) for i in (1, 3, 5))
    c = tuple(clamp(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return '#%02x%02x%02x' % c


def dark(hexcol, t=0.25):
    return blend(hexcol, '#1a1210', t)


def light(hexcol, t=0.35):
    return blend(hexcol, '#fffdf5', t)


class Painter:
    def __init__(self):
        self.im = Image.new('RGB', (W * K, W * K), '#dff3ff')
        self.d = ImageDraw.Draw(self.im)
        self.rnd = random.Random(7)

    def _c(self, v):
        return int(round(v * K))

    def ellipse(self, box, fill, outline=INK, width=3):
        b = [self._c(v) for v in box]
        self.d.ellipse(b, fill=fill, outline=outline, width=self._c(width) if outline else 0)

    def circle(self, cx, cy, rx, ry=None, fill='#ffffff', outline=INK, width=3):
        ry = rx if ry is None else ry
        self.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill, outline, width)

    def rect(self, box, fill, outline=INK, width=3, radius=0):
        b = [self._c(v) for v in box]
        if radius:
            self.d.rounded_rectangle(b, radius=self._c(radius), fill=fill, outline=outline,
                                     width=self._c(width) if outline else 0)
        else:
            self.d.rectangle(b, fill=fill, outline=outline, width=self._c(width) if outline else 0)

    def poly(self, pts, fill, outline=INK, width=3):
        p = [(self._c(x), self._c(y)) for x, y in pts]
        self.d.polygon(p, fill=fill, outline=outline, width=self._c(width) if outline else 0)

    def line(self, pts, fill=INK, width=3):
        p = [(self._c(x), self._c(y)) for x, y in pts]
        self.d.line(p, fill=fill, width=self._c(width), joint='curve')

    def arc(self, box, start, end, fill=INK, width=4):
        b = [self._c(v) for v in box]
        self.d.arc(b, start=start, end=end, fill=fill, width=self._c(width))

    def soft(self, box, rgba, blur=0):
        layer = Image.new('RGBA', self.im.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        b = [self._c(v) for v in box]
        d.ellipse(b, fill=rgba)
        if blur:
            layer = layer.filter(ImageFilter.GaussianBlur(blur * K))
        self.im = Image.alpha_composite(self.im.convert('RGBA'), layer).convert('RGB')
        self.d = ImageDraw.Draw(self.im)

    def soft_poly(self, pts, rgba, blur=0):
        layer = Image.new('RGBA', self.im.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        d.polygon([(self._c(x), self._c(y)) for x, y in pts], fill=rgba)
        if blur:
            layer = layer.filter(ImageFilter.GaussianBlur(blur * K))
        self.im = Image.alpha_composite(self.im.convert('RGBA'), layer).convert('RGB')
        self.d = ImageDraw.Draw(self.im)

    def gradient(self, top, bottom, y0=0, y1=W):
        for y in range(self._c(y0), self._c(y1)):
            t = (y - self._c(y0)) / max(1, self._c(y1) - self._c(y0))
            col = blend(top, bottom, t)
            self.d.line([(0, y), (W * K, y)], fill=col)

    def shadow(self, cx, cy, rx, ry=None, alpha=70):
        ry = rx * 0.22 if ry is None else ry
        self.soft((cx - rx, cy - ry, cx + rx, cy + ry), (25, 20, 30, alpha), blur=2)

    def grass(self, xs, y, col='#5c9c55', h=12):
        for i, x in enumerate(xs):
            hh = h * (0.7 + (i % 3) * 0.25)
            self.line([(x, y), (x - 4, y - hh)], fill=col, width=2)
            self.line([(x + 3, y), (x + 8, y - hh * 0.8)], fill=col, width=2)

    def cloud(self, x, y, s=1.0, col='#ffffff'):
        self.ellipse((x - 34 * s, y - 12 * s, x + 30 * s, y + 12 * s), col, None)
        self.ellipse((x - 18 * s, y - 24 * s, x + 16 * s, y + 8 * s), col, None)
        self.ellipse((x + 2 * s, y - 16 * s, x + 38 * s, y + 10 * s), col, None)

    def sun(self, x, y, r=24, col='#ffe58a'):
        self.soft((x - r * 2.2, y - r * 2.2, x + r * 2.2, y + r * 2.2), (255, 236, 150, 70), blur=8)
        self.circle(x, y, r, fill=col, outline=None)

    def rock(self, cx, cy, w=60, h=36, col='#9aa2ad'):
        self.ellipse((cx - w, cy - h * 0.65, cx + w, cy + h * 0.65), col, INK, 3)
        self.ellipse((cx - w * 0.55, cy - h * 0.65, cx + w * 0.05, cy - h * 0.1), light(col, 0.4), None)

    def tree(self, x, y, s=1.0, leaf='#5b9b58'):
        self.rect((x - 5 * s, y - 34 * s, x + 5 * s, y), '#8a5a3b', INK, 2, radius=2)
        for dx, dy, r in [(-14, -42, 16), (12, -46, 18), (0, -60, 19), (-2, -38, 17)]:
            self.circle(x + dx * s, y + dy * s, r * s, fill=leaf, outline=INK, width=2.5)
        self.circle(x - 6 * s, y - 54 * s, 7 * s, fill=light(leaf, 0.35), outline=None)

    def flower(self, x, y, col='#ff9ec4'):
        self.line([(x, y), (x, y - 12)], fill='#4f8f4b', width=2)
        for dx, dy in [(-4, -13), (4, -13), (0, -17), (0, -9)]:
            self.circle(x + dx, y + dy, 3.4, fill=col, outline=INK, width=1.5)
        self.circle(x, y - 13, 2.2, fill='#ffe37a', outline=None)

    def waves(self, y, rows=3, col='#ffffff', alpha=150):
        for i in range(rows):
            yy = y + i * 16
            for x in range(-20, W + 40, 74):
                self.soft((x + (i % 2) * 24, yy - 3, x + 44 + (i % 2) * 24, yy + 4), (255, 255, 255, alpha), blur=1)

    def bubbles(self, pts):
        for x, y, r in pts:
            self.circle(x, y, r, fill='#d9f6ff', outline='#7cc6df', width=2)
            self.circle(x - r * 0.3, y - r * 0.3, r * 0.28, fill='#ffffff', outline=None)


def background(kind):
    p = Painter()
    rnd = p.rnd
    if kind == 'meadow':
        p.gradient('#a9dcf5', '#e9f7d9', 0, 310)
        p.sun(430, 72, 24)
        p.cloud(95, 86, 0.9); p.cloud(300, 58, 0.65)
        p.ellipse((-80, 260, 590, 430), '#a8d88c', None)
        p.ellipse((-120, 320, 640, 600), '#82c272', INK, 0)
        p.ellipse((-40, 360, 420, 620), '#78b868', None)
        p.ellipse((220, 370, 620, 640), '#8dcb7a', None)
        p.grass([45, 75, 110, 420, 455, 480], 392, '#4f8f4b')
        p.flower(64, 400); p.flower(438, 410, '#ffe37a'); p.flower(470, 386, '#ffffff')
        p.soft((140, 420, 380, 470), (30, 60, 25, 45), blur=12)
    elif kind == 'farm':
        p.gradient('#9dd7f4', '#e6f6e0', 0, 300)
        p.sun(432, 66, 23)
        p.cloud(110, 80, 0.9); p.cloud(290, 58, 0.6)
        p.ellipse((-60, 270, 360, 400), '#b7d98f', None)
        p.ellipse((180, 280, 620, 420), '#a3cf84', None)
        # little barn and fence
        p.rect((340, 238, 410, 300), '#d9584a', INK, 3)
        p.poly([(332, 240), (375, 204), (418, 240)], '#a53c35', INK, 3)
        p.rect((368, 262, 388, 300), '#f7e6c4', INK, 2)
        for x in range(28, 160, 28):
            p.line([(x, 300), (x, 340)], fill='#c79a6a', width=5)
        p.line([(24, 312), (160, 312)], fill='#c79a6a', width=4)
        p.line([(24, 326), (160, 326)], fill='#c79a6a', width=4)
        p.ellipse((-100, 330, 650, 610), '#86c576', INK, 0)
        p.grass([40, 72, 442, 474], 398, '#4f8f4b')
        p.soft((150, 425, 370, 470), (30, 60, 25, 45), blur=12)
    elif kind == 'forest':
        p.gradient('#9fd0e8', '#ddf0d2', 0, 320)
        p.sun(74, 64, 20)
        p.tree(56, 330, 1.4, '#4a8a56'); p.tree(462, 336, 1.5, '#3f7f4c')
        p.tree(130, 318, 1.0, '#5b9b58'); p.tree(394, 322, 1.05, '#589654')
        p.ellipse((-80, 310, 620, 600), '#6cae68', INK, 0)
        p.ellipse((-40, 380, 620, 660), '#5c9c5c', None)
        p.grass([36, 70, 452, 482], 396, '#3f7f46')
        p.flower(54, 410, '#ffe37a'); p.flower(458, 402, '#ffffff')
        p.soft((140, 420, 380, 470), (20, 45, 25, 55), blur=12)
    elif kind == 'savanna':
        p.gradient('#ffd9a0', '#fff1c9', 0, 300)
        p.sun(430, 74, 30, '#ffb65e')
        p.cloud(100, 82, 0.7, '#fff4de')
        p.poly([(78, 300), (90, 190), (110, 190), (120, 300)], '#8a5a3b', INK, 2)
        p.ellipse((34, 150, 164, 200), '#7a9b4b', INK, 3)
        p.ellipse((54, 132, 134, 178), '#8fb05a', INK, 2)
        p.ellipse((-80, 290, 600, 430), '#e8c47e', INK, 0)
        p.ellipse((-80, 345, 620, 620), '#d9ac62', None)
        p.ellipse((-40, 390, 430, 630), '#e3bb70', None)
        p.grass([40, 72, 446, 480], 396, '#b98a45', 14)
        p.soft((150, 422, 372, 468), (80, 50, 20, 55), blur=12)
    elif kind == 'mountain':
        p.gradient('#a9dcf5', '#ecf8ef', 0, 310)
        p.sun(430, 68, 22)
        p.poly([(-20, 320), (90, 150), (185, 320)], '#9fb1c4', INK, 3)
        p.poly([(75, 196), (90, 150), (118, 196), (98, 188), (86, 200), (74, 188)], '#f2f7ff', None)
        p.poly([(300, 320), (420, 120), (540, 320)], '#8fa3ba', INK, 3)
        p.poly([(400, 178), (420, 120), (452, 178), (430, 166), (414, 182), (398, 166)], '#f2f7ff', None)
        p.ellipse((-80, 280, 620, 470), '#9fc98c', INK, 0)
        p.ellipse((-60, 360, 640, 640), '#86b777', None)
        p.grass([44, 78, 438, 474], 398, '#4f8f4b')
        p.soft((150, 426, 372, 470), (25, 45, 30, 55), blur=12)
    elif kind == 'plains':
        p.gradient('#a9dcf5', '#fff0c4', 0, 310)
        p.sun(420, 74, 25)
        p.cloud(100, 78, 0.85); p.cloud(300, 54, 0.6)
        p.ellipse((-80, 275, 620, 410), '#e2cc84', INK, 0)
        p.ellipse((-80, 345, 640, 630), '#cdb266', None)
        p.ellipse((-30, 390, 470, 640), '#d9bf73', None)
        p.grass([40, 70, 105, 430, 462, 486], 398, '#a9883f', 16)
        p.soft((150, 424, 372, 468), (70, 50, 20, 55), blur=12)
    elif kind == 'ice':
        p.gradient('#bfe9ff', '#eefbff', 0, 310)
        p.sun(430, 66, 22, '#fff4c2')
        p.soft((20, 200, 500, 360), (255, 255, 255, 90), blur=14)
        p.poly([(-20, 380), (80, 210), (180, 380)], '#cfe8f7', INK, 3)
        p.poly([(350, 380), (440, 190), (540, 380)], '#c2e1f2', INK, 3)
        p.ellipse((-80, 330, 620, 620), '#e8f8ff', INK, 0)
        p.ellipse((20, 430, 510, 560), '#d4f0fb', None)
        p.soft((140, 432, 380, 476), (80, 130, 160, 45), blur=12)
    elif kind == 'ocean':
        p.gradient('#86d2f2', '#e4f8ff', 0, 300)
        p.sun(426, 68, 24)
        p.cloud(100, 82, 0.85); p.cloud(290, 56, 0.6)
        p.gradient('#58b9dd', '#2b8fb8', 292, 512)
        p.waves(300, 2, '#ffffff', 120)
        p.ellipse((60, 410, 460, 560), '#7fcce4', None)
        p.waves(430, 3, '#ffffff', 130)
        p.bubbles([(88, 360, 7), (100, 336, 4), (416, 360, 6), (430, 392, 4)])
    elif kind == 'wetland':
        p.gradient('#a9dcf5', '#e8f6de', 0, 280)
        p.sun(430, 68, 22)
        p.cloud(110, 78, 0.8)
        p.ellipse((-80, 270, 380, 380), '#93c67c', INK, 0)
        p.ellipse((160, 276, 620, 400), '#83b96f', INK, 0)
        p.gradient('#6fc1da', '#3f9cbb', 340, 512)
        p.waves(356, 3, '#ffffff', 110)
        for x in [44, 62, 448, 470]:
            p.line([(x, 420), (x + 3, 300)], fill='#5b8f4b', width=3)
            p.ellipse((x - 8, 330, x + 8, 360), '#8a6a3f', INK, 2)
        p.ellipse((170, 420, 260, 452), '#4f9f6b', INK, 2)
        p.ellipse((-40, 430, 160, 560), '#4f9f6b', INK, 0)
    elif kind == 'rainforest':
        p.gradient('#9bd8d2', '#e5f7df', 0, 300)
        for x, y, s in [(48, 330, 1.5), (464, 336, 1.6), (120, 310, 1.0)]:
            p.tree(x, y, s, '#2f8055')
        for lx, ly, lr in [(40, 44, 86), (128, 26, 66), (456, 40, 92), (358, 24, 70)]:
            p.circle(lx, ly, lr, lr * 0.62, fill='#3f8f5c', outline=INK, width=3)
        for lx in (18, 70, 430, 486):
            p.line([(lx, 70), (lx + 6, 132)], fill='#2f7045', width=4)
        p.ellipse((-80, 290, 620, 620), '#5aa866', INK, 0)
        p.ellipse((-40, 370, 640, 660), '#4a9558', None)
        p.grass([38, 72, 446, 480], 398, '#2f7045', 16)
        p.flower(58, 408, '#ffb36b'); p.flower(452, 410, '#ff9ec4')
        p.soft((150, 424, 372, 470), (15, 45, 25, 60), blur=12)
    elif kind == 'garden':
        p.gradient('#b1dff5', '#eff9df', 0, 300)
        p.sun(432, 64, 22)
        p.cloud(96, 76, 0.8)
        p.ellipse((-80, 286, 620, 500), '#9fd185', INK, 0)
        p.ellipse((-40, 360, 620, 620), '#86be72', None)
        # branch from the side
        p.line([(0, 300), (150, 330), (260, 320)], fill='#8a5a3b', width=10)
        p.line([(180, 326), (230, 270)], fill='#8a5a3b', width=6)
        p.ellipse((212, 246, 258, 282), '#5b9b58', INK, 3)
        p.ellipse((140, 292, 190, 326), '#5b9b58', INK, 3)
        p.grass([40, 74, 444, 476], 398, '#4f8f4b')
        p.flower(62, 408, '#ff9ec4'); p.flower(432, 412, '#ffe37a'); p.flower(462, 392, '#ffffff')
        p.soft((150, 424, 372, 470), (25, 55, 25, 50), blur=12)
    elif kind == 'river':
        p.gradient('#a9dcf5', '#e9f7d9', 0, 285)
        p.sun(430, 68, 22)
        p.cloud(100, 80, 0.8)
        p.ellipse((-80, 276, 300, 390), '#9bcf82', INK, 0)
        p.ellipse((220, 280, 620, 400), '#89c275', INK, 0)
        p.gradient('#6fc1da', '#3f9cbb', 340, 512)
        p.waves(358, 3, '#ffffff', 110)
        p.rock(60, 420, 46, 26, '#9aa2ad')
        p.rock(452, 400, 34, 20, '#b2b8c0')
        p.soft((140, 438, 372, 478), (20, 50, 70, 50), blur=12)
    elif kind == 'underwater':
        p.gradient('#4ca6cf', '#145d8a', 0, 512)
        for y in range(0, 512, 90):
            p.soft((0, y, 512, y + 14), (220, 245, 255, 40), blur=8)
        p.ellipse((-60, 440, 260, 560), '#3a88ac', None)
        p.ellipse((260, 450, 600, 570), '#2f7aa0', None)
        p.grass([48, 74, 100, 420, 450, 478], 470, '#2c7a66', 30)
        p.bubbles([(70, 150, 9), (96, 118, 5), (430, 190, 7), (452, 158, 4), (108, 250, 4)])
        p.soft((110, 430, 400, 480), (8, 40, 70, 75), blur=14)
    return p


def finish(p, name, size=512):
    os.makedirs(OUT_DIR, exist_ok=True)
    im = p.im
    # soft hand-drawn paper grain and warm light in a corner
    grain = Image.effect_noise(im.size, 14).convert('L')
    grain = grain.filter(ImageFilter.GaussianBlur(0.6))
    shade = Image.new('RGB', im.size, '#fff8e8')
    im = Image.composite(im, Image.blend(im, shade, 0.08), grain.point(lambda v: 30 if v > 128 else 0))
    im = im.resize((size, size), Image.LANCZOS)
    path = os.path.join(OUT_DIR, name + '.jpg')
    im.save(path, 'JPEG', quality=90, optimize=True, progressive=True)
    return path

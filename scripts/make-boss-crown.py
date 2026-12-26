"""Draw the Boss Crown card art (256x256). Run: python3 scripts/make-boss-crown.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

W = H = 256
img = Image.new("RGB", (W, H), (34, 8, 10))
px = img.load()
for y in range(H):
    for x in range(W):
        t = (x / W + y / H) / 2
        glow = max(0.0, 1.0 - (((x - 128) / 150) ** 2 + ((y - 100) / 130) ** 2))
        r = int(34 + 30 * t + 70 * glow)
        g = int(8 + 20 * glow + 12 * t)
        b = int(10 + 14 * glow + 10 * t)
        px[x, y] = (min(r, 255), min(g, 255), min(b, 255))
draw = ImageDraw.Draw(img)

# soft red halo behind the crown
halo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
hd = ImageDraw.Draw(halo)
hd.ellipse((40, 40, 216, 200), fill=(255, 120, 70, 105))
halo = halo.filter(ImageFilter.GaussianBlur(22))
img.paste(halo, (0, 0), halo)
draw = ImageDraw.Draw(img)

gold = (255, 216, 77)
gold_hi = (255, 246, 190)
gold_sh = (188, 120, 18)
crimson = (226, 48, 64)
crimson_hi = (255, 120, 110)
dark = (38, 8, 10)

# crossed blades behind the crown
for flip in (False, True):
    blade = [(44, 200), (196, 64), (210, 78), (62, 214)] if not flip else [(212, 200), (60, 64), (46, 78), (194, 214)]
    draw.polygon([(x + (3 if not flip else -3), y + 4) for x, y in blade], fill=dark)
    draw.polygon(blade, fill=(200, 206, 220))
    draw.line(blade, fill=(245, 248, 255), width=3)

# crown body
body = [(54, 176), (40, 92), (88, 128), (128, 62), (168, 128), (216, 92), (202, 176)]
shadow = [(x + 4, y + 7) for x, y in body]
draw.polygon(shadow, fill=dark)
draw.polygon(body, fill=gold)
draw.line(body + [body[0]], fill=gold_hi, width=5, joint="curve")
# inner gold shading
draw.polygon([(68, 164), (58, 108), (92, 138), (128, 82), (164, 138), (198, 108), (188, 164)], fill=(255, 224, 104))
# crown band in crimson with gold rims
draw.rounded_rectangle((54, 164, 202, 198), radius=12, fill=crimson, outline=gold_hi, width=4)
draw.rounded_rectangle((68, 172, 188, 184), radius=6, fill=(150, 26, 38))
# jewels on the tips
for cx, cy, color in [(40, 92, crimson), (128, 62, (255, 255, 255)), (216, 92, crimson)]:
    draw.ellipse((cx - 9, cy - 9, cx + 9, cy + 9), fill=color, outline=dark, width=3)
# band jewels
for cx, color in [(86, (255, 255, 255)), (128, crimson_hi), (170, (255, 255, 255))]:
    draw.ellipse((cx - 9, 155, cx + 9, 173), fill=color, outline=gold_hi, width=2)
# sparkles
for sx, sy, size in [(58, 54, 5), (202, 50, 4), (222, 154, 4), (36, 150, 3), (154, 38, 3)]:
    draw.line((sx - size, sy, sx + size, sy), fill=(255, 250, 220), width=2)
    draw.line((sx, sy - size, sx, sy + size), fill=(255, 250, 220), width=2)

out = Path(__file__).resolve().parent.parent / "app" / "images" / "cards" / "boss-crown.jpg"
out.parent.mkdir(parents=True, exist_ok=True)
img.save(out, "JPEG", quality=90)
print(out)

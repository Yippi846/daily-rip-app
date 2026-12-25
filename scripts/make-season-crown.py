"""Draw the Season Crown card art (256x256). Run: python3 scripts/make-season-crown.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

W = H = 256
img = Image.new("RGB", (W, H), (8, 44, 44))
px = img.load()
for y in range(H):
    for x in range(W):
        t = (x / W + y / H) / 2
        glow = max(0.0, 1.0 - (((x - 128) / 150) ** 2 + ((y - 100) / 130) ** 2))
        r = int(8 + 20 * t + 18 * glow)
        g = int(38 + 95 * glow + 25 * t)
        b = int(40 + 90 * glow + 20 * t)
        px[x, y] = (min(r, 255), min(g, 255), min(b, 255))
draw = ImageDraw.Draw(img)

# soft halo behind the crown
halo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
hd = ImageDraw.Draw(halo)
hd.ellipse((44, 44, 212, 196), fill=(255, 224, 130, 95))
halo = halo.filter(ImageFilter.GaussianBlur(22))
img.paste(halo, (0, 0), halo)
draw = ImageDraw.Draw(img)

gold = (255, 205, 72)
gold_hi = (255, 240, 170)
gold_sh = (196, 132, 22)
teal = (72, 226, 210)

# crown body
body = [(54, 176), (40, 92), (88, 128), (128, 62), (168, 128), (216, 92), (202, 176)]
shadow = [(x + 4, y + 7) for x, y in body]
draw.polygon(shadow, fill=(6, 28, 28))
draw.polygon(body, fill=gold)
draw.line(body + [body[0]], fill=gold_hi, width=5, joint="curve")
# inner gold shading
draw.polygon([(68, 164), (58, 108), (92, 138), (128, 82), (164, 138), (198, 108), (188, 164)], fill=(255, 216, 96))
# crown band
draw.rounded_rectangle((54, 164, 202, 198), radius=12, fill=gold, outline=gold_hi, width=4)
draw.rounded_rectangle((66, 174, 190, 188), radius=6, fill=gold_sh)
# jewels on the tips
for cx, cy, color in [(40, 92, teal), (128, 62, (255, 255, 255)), (216, 92, teal)]:
    draw.ellipse((cx - 9, cy - 9, cx + 9, cy + 9), fill=color, outline=(8, 44, 44), width=3)
# band jewels
for cx, color in [(86, (255, 90, 110)), (128, teal), (170, (120, 170, 255))]:
    draw.ellipse((cx - 9, 155, cx + 9, 173), fill=color, outline=gold_hi, width=2)
# sparkles
for sx, sy, size in [(58, 54, 5), (202, 50, 4), (222, 154, 4), (36, 150, 3), (154, 38, 3)]:
    draw.line((sx - size, sy, sx + size, sy), fill=(255, 250, 220), width=2)
    draw.line((sx, sy - size, sx, sy + size), fill=(255, 250, 220), width=2)

out = Path(__file__).resolve().parent.parent / "app" / "images" / "cards" / "season-crown.jpg"
out.parent.mkdir(parents=True, exist_ok=True)
img.save(out, "JPEG", quality=90)
print(out)

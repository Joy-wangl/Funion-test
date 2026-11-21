from PIL import Image, ImageDraw
import os

src = r"D:\PM.funion\vibe_images\adflow-appicon-blue_1795090335504_2edda3d5.png"
im = Image.open(src).convert("RGB")
W, H = im.size
px = im.load()


def is_blue(c):
    r, g, b = c
    return b > 140 and b - r > 50 and b - g > 30


xs, ys = [], []
for y in range(H):
    for x in range(W):
        if is_blue(px[x, y]):
            xs.append(x); ys.append(y)
x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
print("container bbox", x0, y0, x1, y1)

# measure corner radius: at top row of blue, find first x; walk down
row = y0 + 2
bx = next(x for x in range(W) if is_blue(px[x, row]))
col = x0 + 2
by = next(y for y in range(H) if is_blue(px[col, y]))
r_est = (bx - x0)
print("corner radius est", r_est, bx, by)

out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
mask = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(mask)
radius = 228
d.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=255)
out.paste(im, (0, 0), mask)
out.save(r"D:\PM.funion\screenshots\icon-v1-transparent.png")
print("ok")

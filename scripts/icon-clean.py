from PIL import Image
from collections import deque
import os

src = r"D:\PM.funion\vibe_images\adflow-appicon-blue_1795090335504_2edda3d5.png"
im = Image.open(src).convert("RGB")
W, H = im.size
px = im.load()


def is_blue(c):
    r, g, b = c
    return b > 150 and b - r > 60 and b - g > 40


# enclosed blue components (not touching border) -> fill white if small
visited = [[False] * W for _ in range(H)]
hits = []
for y in range(H):
    for x in range(W):
        if visited[y][x] or not is_blue(px[x, y]):
            continue
        q = deque([(x, y)])
        visited[y][x] = True
        comp = []
        border = False
        while q:
            cx, cy = q.popleft()
            comp.append((cx, cy))
            if cx == 0 or cy == 0 or cx == W - 1 or cy == H - 1:
                border = True
            for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                if 0 <= nx < W and 0 <= ny < H and not visited[ny][nx] and is_blue(px[nx, ny]):
                    visited[ny][nx] = True
                    q.append((nx, ny))
        if not border:
            hits.append(comp)

for c in hits:
    print("enclosed blue blob area:", len(c))

filled = 0
for c in hits:
    if len(c) < 12000:
        for (x, y) in c:
            px[x, y] = (255, 255, 255)
        filled += 1
print("filled blobs:", filled)

# glyph bbox (near-white pixels)
xs, ys = [], []
for y in range(H):
    for x in range(W):
        r, g, b = px[x, y]
        if r > 200 and g > 200 and b > 200:
            xs.append(x); ys.append(y)
x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
print("glyph bbox", x0, y0, x1, y1, "margins L/R/T/B", x0, W - 1 - x1, y0, H - 1 - y1)

im.save(r"D:\PM.funion\vibe_images\adflow-appicon-blue-clean.png")

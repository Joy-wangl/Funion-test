from PIL import Image, ImageDraw, ImageFilter
import os

OUT = r"D:\PM.funion\design\logo\adflow-icon"
os.makedirs(OUT, exist_ok=True)
BLUE = (34, 92, 251, 255)
R = 228
S = 1024

src = Image.open(r"D:\PM.funion\vibe_images\adflow-appicon-blue_1795090335504_2edda3d5.png").convert("RGB")
sp = src.load()

glyph = Image.new("L", (S, S), 0)
gp = glyph.load()
for y in range(S):
    for x in range(S):
        r, g, b = sp[x, y]
        if r > 205 and g > 205 and b > 205:
            gp[x, y] = 255

squircle = Image.new("L", (S, S), 0)
ImageDraw.Draw(squircle).rounded_rectangle([0, 0, S - 1, S - 1], radius=R, fill=255)


GLYPH_SCALE = 1.02


def build(size, grow_px=0):
    m0 = glyph.resize((size, size), Image.LANCZOS)
    d = int(size * GLYPH_SCALE)
    m1 = glyph.resize((d, d), Image.LANCZOS)
    m = Image.new("L", (size, size), 0)
    m.paste(m1, ((size - d) // 2, (size - d) // 2))
    if grow_px > 0:
        m = m.filter(ImageFilter.MaxFilter(grow_px * 2 + 1))
    sq = squircle.resize((size, size), Image.LANCZOS)
    icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    icon.paste(Image.new("RGBA", (size, size), BLUE), (0, 0), sq)
    white = Image.new("RGBA", (size, size), (255, 255, 255, 255))
    icon.paste(white, (0, 0), Image.composite(m, Image.new("L", (size, size), 0), sq))
    return icon


plan = {1024: 0, 512: 0, 256: 0, 128: 0, 96: 0, 64: 0, 48: 0, 32: 0, 24: 0, 16: 0}
icons = {}
for size, grow in plan.items():
    icons[size] = build(size, grow)
    icons[size].save(os.path.join(OUT, f"icon-{size}.png"))

frames = [icons[s] for s in (16, 24, 32, 48, 64, 128, 256)]
frames[-1].save(os.path.join(OUT, "adflow.ico"), format="ICO",
                sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

cell = 148
sizes = [128, 96, 64, 48, 32, 24, 16]
sheet = Image.new("RGB", (cell * len(sizes) + 60, 300), (24, 24, 26))
d = ImageDraw.Draw(sheet)
for i, s in enumerate(sizes):
    ic = icons[s]
    x = 30 + i * cell
    sheet.paste(ic, (x, 70), ic)
    d.text((x, 215), f"{s}px", fill=(190, 190, 190))
sheet.save(r"D:\PM.funion\screenshots\icon-final-sizes.png")
print("done")

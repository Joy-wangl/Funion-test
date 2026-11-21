from PIL import Image, ImageDraw
import os

outdir = r"D:\PM.funion\design\logo"
os.makedirs(outdir, exist_ok=True)

SOURCES = {
    "primary": r"D:\PM.funion\vibe_images\adflow-flight-loop-b3_1795089528104_e3e901b5.png",
    "small": r"D:\PM.funion\vibe_images\adflow-loop-small-optical_1795089566903_ddf724ec.png",
}


def process(src):
    im = Image.open(src).convert("RGB")
    w, h = im.size
    px = im.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r > 245 and g > 245 and b > 245:
                continue
            d = 255 - min(r, g, b)
            a = 255 if d > 24 else int(d / 24 * 255)
            op[x, y] = (r, g, b, a)
    out = out.crop(out.getbbox())
    side = max(out.size)
    pad = int(side * 0.08)
    canvas = Image.new("RGBA", (side + pad * 2, side + pad * 2), (0, 0, 0, 0))
    canvas.paste(out, ((canvas.width - out.width) // 2, (canvas.height - out.height) // 2), out)
    return canvas.resize((1024, 1024), Image.LANCZOS)


assets = {k: process(v) for k, v in SOURCES.items()}
assets["primary"].save(os.path.join(outdir, "adflow-logo-primary-b.png"))
assets["small"].save(os.path.join(outdir, "adflow-app-icon-b.png"))

sizes = [96, 48, 32, 24, 16]
cell = 160
rows = ["primary", "small"]
sheet = Image.new("RGB", (cell * len(sizes) + 40, 260 * len(rows)), (255, 255, 255))
d = ImageDraw.Draw(sheet)
for ri, key in enumerate(rows):
    base = assets[key]
    y0 = ri * 260
    d.text((40, y0 + 6), key, fill=(20, 20, 20))
    for i, s in enumerate(sizes):
        sm = base.resize((s, s), Image.LANCZOS)
        x = 40 + i * cell
        sheet.paste(sm, (x, y0 + 30), sm)
        dark = Image.new("RGB", (s, s), (23, 25, 30))
        dark.paste(sm, (0, 0), sm)
        sheet.paste(dark, (x, y0 + 150))
        d.text((x, y0 + 200), f"{s}px (light / dark)", fill=(20, 20, 20))
sheet.save(r"D:\PM.funion\screenshots\logo-16px-check.png")
print("ok")

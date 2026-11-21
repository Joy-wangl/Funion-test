from PIL import Image, ImageDraw
import os

outdir = r"D:\PM.funion\design\logo"
os.makedirs(outdir, exist_ok=True)

blue = Image.open(r"D:\PM.funion\vibe_images\adflow-appicon-blue_1795090335504_2edda3d5.png").convert("RGBA")
ink = Image.open(r"D:\PM.funion\vibe_images\adflow-appicon-ink_1795090352239_5c79480f.png").convert("RGBA")
blue.resize((1024, 1024), Image.LANCZOS).save(os.path.join(outdir, "adflow-appicon-blue.png"))
ink.resize((1024, 1024), Image.LANCZOS).save(os.path.join(outdir, "adflow-appicon-ink.png"))

# shortcut badge preview (Windows overlay style)
def with_badge(icon, size):
    ic = icon.resize((size, size), Image.LANCZOS).convert("RGBA")
    b = int(size * 0.42)
    badge = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(badge)
    x0, y0 = int(size * 0.06), size - b - int(size * 0.06)
    d.rounded_rectangle([x0, y0, x0 + b, y0 + b], radius=int(b * 0.22), fill=(255, 255, 255, 255))
    # blue up-right arrow
    pad = int(b * 0.26)
    ax0, ay0, ax1, ay1 = x0 + pad, y0 + pad, x0 + b - pad, y0 + b - pad
    w = max(2, int(b * 0.13))
    c = (43, 92, 255, 255)
    d.line([ax0, ay1, ax1, ay0], fill=c, width=w)
    h = int(b * 0.3)
    d.line([ax1 - h, ay0, ax1, ay0], fill=c, width=w)
    d.line([ax1, ay0, ax1, ay0 + h], fill=c, width=w)
    out = Image.alpha_composite(ic, badge)
    return out

sizes = [128, 96, 64, 48, 32, 24, 16]
cell = 150
sheet = Image.new("RGB", (cell * len(sizes) + 40, 420), (255, 255, 255))
d = ImageDraw.Draw(sheet)
d.rectangle([0, 30, sheet.width, 260], fill=(24, 24, 26))
for i, s in enumerate(sizes):
    x = 40 + i * cell
    ic = blue.resize((s, s), Image.LANCZOS).convert("RGBA")
    sheet.paste(ic, (x, 80), ic)
    d.text((x, 225), f"{s}", fill=(200, 200, 200))
    bd = with_badge(blue, s)
    sheet.paste(bd, (x, 285), bd)
sheet.save(r"D:\PM.funion\screenshots\logo-appicon-preview.png")
print("ok")

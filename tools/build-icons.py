#!/usr/bin/env python3
"""
Draws the home-screen icons in icons/ (Windows fonts; needs Pillow).

    python tools/build-icons.py

"any" icons: dark rounded tile with a cyan-to-amber frame.
"maskable" icons: full-bleed background with the art inside the 80% safe zone.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
FONTS = Path("C:/Windows/Fonts")

BG = (7, 11, 22)
PANEL = (22, 32, 56)
WHITE = (241, 245, 249)
CYAN = (56, 189, 248)
AMBER = (245, 158, 11)
PIXELS = [(56, 189, 248), (167, 139, 250), (244, 114, 182), (245, 158, 11)]


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


def gradient(size, a, b):
    """Diagonal gradient from a (top-left) to b (bottom-right)."""
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x + y) / (w + h - 2)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return img


def art(canvas, box, scale):
    """Frame, pixel row, ARCADE and CLASSIC inside `box` (x0, y0, x1, y1) on a 512 grid."""
    x0, y0, x1, y1 = [round(v * scale) for v in box]
    w = x1 - x0
    border = round(w * 0.04)
    radius = round(w * 0.14)

    # Gradient frame
    grad = gradient((w, w), CYAN, AMBER)
    ring = Image.new("L", (w, w), 0)
    ImageDraw.Draw(ring).rounded_rectangle((0, 0, w - 1, w - 1), radius=radius, fill=255)
    canvas.paste(grad, (x0, y0), ring)
    ImageDraw.Draw(canvas).rounded_rectangle(
        (x0 + border, y0 + border, x1 - 1 - border, y1 - 1 - border), radius=radius - border, fill=PANEL
    )

    d = ImageDraw.Draw(canvas)
    cx = x0 + w / 2

    # Four "pixels", one per accent colour
    p = round(w * 0.058)
    gap = round(w * 0.03)
    row = 4 * p + 3 * gap
    py = y0 + round(w * 0.24)
    for i, c in enumerate(PIXELS):
        px0 = round(cx - row / 2 + i * (p + gap))
        d.rounded_rectangle((px0, py, px0 + p, py + p), radius=max(1, p // 5), fill=c)

    # ARCADE
    big = font("seguibl.ttf", round(w * 0.215))
    tw = d.textlength("ARCADE", font=big)
    d.text((cx - tw / 2, y0 + w * 0.36), "ARCADE", font=big, fill=WHITE)

    # CLASSIC
    small = font("consolab.ttf", round(w * 0.085))
    label = "CLASSIC"
    sw = d.textlength(label, font=small) + (len(label) - 1) * w * 0.012
    x = cx - sw / 2
    for ch in label:
        d.text((x, y0 + w * 0.66), ch, font=small, fill=CYAN)
        x += d.textlength(ch, font=small) + w * 0.012


def build(size, maskable):
    s = 4  # draw big, then shrink for smooth edges
    big = size * s
    scale = big / 512
    if maskable:
        img = Image.new("RGB", (big, big), BG)
        art(img, (80, 80, 432, 432), scale)
    else:
        img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
        tile = Image.new("L", (big, big), 0)
        ImageDraw.Draw(tile).rounded_rectangle((0, 0, big - 1, big - 1), radius=round(big * 0.2), fill=255)
        img.paste(Image.new("RGB", (big, big), BG), (0, 0), tile)
        art(img, (36, 36, 476, 476), scale)
    return img.resize((size, size), Image.LANCZOS)


def main():
    OUT.mkdir(exist_ok=True)
    build(512, False).save(OUT / "icon-512.png", optimize=True)
    build(192, False).save(OUT / "icon-192.png", optimize=True)
    build(512, True).save(OUT / "icon-maskable-512.png", optimize=True)
    build(192, True).save(OUT / "icon-maskable-192.png", optimize=True)
    # iOS draws its own rounded corners and dislikes transparency
    build(180, True).save(OUT / "apple-touch-icon-180.png", optimize=True)
    print("Icons written to", OUT)


if __name__ == "__main__":
    main()

"""Draw the SyncScout Video Editor banner (1089x268, the SyncScout banner's size).
Run: python branding/make_banner.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).parent
W0, H0 = 1089, 268
S = 4  # supersampling
W, H = W0 * S, H0 * S
FONT = "C:/Windows/Fonts/FRAHV.TTF"
TITLE = ("Sync Scout", "Video Editor")
SUB = "Scout file × Match Video"


def background():
    # warm, after the app icon: peach (left) -> cream (centre) -> apricot (right)
    left, mid, right = (255, 205, 160), (255, 249, 238), (250, 170, 105)
    sw, sh = 300, 80
    small = Image.new("RGB", (sw, sh))
    for y in range(sh):
        for x in range(sw):
            dx = x / (sw - 1) - 0.45
            dy = (y / (sh - 1) - 0.4) * 0.25
            t = min(1.0, (dx * dx + dy * dy) ** 0.5 / 0.55)
            t = t * t * (3 - 2 * t)
            u = min(1.0, max(0.0, dx / 0.16 + 0.5))
            end = [a + (b - a) * u * u * (3 - 2 * u) for a, b in zip(left, right)]
            small.putpixel((x, y), tuple(round(m + (e - m) * t) for m, e in zip(mid, end)))
    return small.resize((W, H), Image.BICUBIC)


def icon(size):
    # build/icon-mac.png redrawn from its shapes, so the edges stay smooth
    k = 4
    im = Image.new("RGBA", (1024 * k, 1024 * k))
    d = ImageDraw.Draw(im)
    for r, c in ((495, (16, 24, 43)), (416, (249, 115, 22))):
        d.ellipse([(512 - r) * k, (514 - r) * k, (512 + r) * k, (514 + r) * k], fill=c)
    d.polygon([(415 * k, 336 * k), (724 * k, 514 * k), (415 * k, 692 * k)], fill="white")
    return im.crop((17 * k, 19 * k, 1007 * k, 1009 * k)).resize((size, size), Image.LANCZOS)


def box(text, font):
    l, t, r, b = font.getbbox(text)
    return l, t, r - l, b - t


def ink(d, x, y, text, font):
    """Draw so the glyphs' top-left lands on (x, y)."""
    l, t, _, _ = font.getbbox(text)
    d.text((x - l, y - t), text, font=font, fill="black")


im = background()
d = ImageDraw.Draw(im)

f = ImageFont.truetype(FONT, 96 * S)
fs = ImageFont.truetype(FONT, 38 * S)
cap = box("S", f)[3]          # title cap height
scap = box("S", fs)[3]        # subtitle cap height
lead, sgap = 18 * S, 24 * S
tw = max(box(t, f)[2] for t in TITLE)
# the text block: two title lines and the subtitle, from cap top to baseline
th = cap + lead + cap + sgap + scap
margin = 24 * S
isz = H - 2 * margin          # the icon is as tall as the space it sits in
gap = 44 * S
x = (W - (isz + gap + tw)) // 2
tx = x + isz + gap
y1 = (H - th) // 2
y2 = y1 + cap + lead
ys = y2 + cap + sgap
im.paste(ic := icon(isz), (x, margin), ic)
ink(d, tx, y1, TITLE[0], f)
ink(d, tx, y2, TITLE[1], f)
ink(d, tx + tw - box(SUB, fs)[2], ys, SUB, fs)

im.resize((W0, H0), Image.LANCZOS).save(OUT / "banner.png")

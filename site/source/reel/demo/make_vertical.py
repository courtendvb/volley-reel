"""Vertical reel (1080x1920, 30 fps) from a record_vertical.mjs run: the caption on top, the match video in the
middle, and below it a close-up of the part of the app the hand is working in, with a drawn cursor.

Usage: python site/source/reel/demo/make_vertical.py <recordDir> <out.mp4>
Needs Pillow and vendor/ffmpeg (same as the reels).
"""
import json
import os
import subprocess
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from make_reel import FFMPEG, font  # noqa: E402

OW, OH, FPS = 1080, 1920, 30
BG = (15, 18, 30)
ACCENT = (99, 74, 230)  # the app's purple
VID = (0, 470, 1080, 608)          # the match video: x, y, w, h on the film
UI = (40, 1130, 1000, 700)         # the app close-up
MOVE_SECS = 0.6
END_SECS = 3.0
TAGLINE = {'ja': ['DVW・VSM のスカウトから、', '情報の詰まった動画を数クリックで'],
           'en': ['From DVW or VSM scouting to', 'information-packed video, in a few clicks']}


def ease(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def lerp(a, b, u):
    return [x + (y - x) * u for x, y in zip(a, b)]


def fit(rect, fw, fh, aspect, min_w):
    """The crop (frame px) of the given aspect that shows rect whole, at least min_w wide, kept inside the frame."""
    x, y, w, h = rect
    cx, cy = x + w / 2, y + h / 2
    w = min(max(w, h * aspect, min_w), fw)
    h = w / aspect
    if h > fh:
        h = fh
        w = h * aspect
    x = min(max(cx - w / 2, 0), fw - w)
    y = min(max(cy - h / 2, 0), fh - h)
    return [x, y, w, h]


def rounded_mask(w, h, r):
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], r, fill=255)
    return m


def main():
    rec, out = sys.argv[1], sys.argv[2]
    d = json.load(open(os.path.join(rec, 'events.json'), encoding='utf8'))
    lang = d.get('lang', 'ja')
    warps = [(e['t'], e['factor']) for e in d['events'] if e['type'] == 'warp']

    def film(tr):
        o, at, f = 0.0, 0.0, 1
        for t0, nf in warps:
            if t0 >= tr:
                break
            o += (t0 - at) / f
            at, f = t0, nf
        return o + (tr - at) / f

    frames = [(film(f['t'] - d['wallStart']), os.path.join(rec, 'frames', f'{f["i"]:05d}.jpg')) for f in d['frames']]
    fw, fh = Image.open(frames[0][1]).size
    k = fw / d['size'][0]
    ev = [dict(e, t=film(e['t']), **({'dur': film(e['t'] + e['dur']) - film(e['t'])} if 'dur' in e else {})) for e in d['events']]
    end = film(d['end'])

    vrect = [v * k for v in next(e['rect'] for e in ev if e['type'] == 'video')]
    ua = UI[2] / UI[3]
    cams, cur = [], None
    for e in ev:
        if e['type'] == 'ui':
            to = fit([v * k for v in e['rect']], fw, fh, ua, 420 * k)
            cams.append((e['t'], cur or to, to))
            cur = to

    def camera(t):
        r = cams[0][2]
        for t0, a, b in cams:
            if t >= t0:
                r = lerp(a, b, ease((t - t0) / MOVE_SECS))
        return r

    moves = [(e['t'], e['dur'], (e['x'] * k, e['y'] * k)) for e in ev if e['type'] == 'move']
    drags = [(e['t'], e['dur'], [(x * k, y * k) for x, y in e['path']]) for e in ev if e['type'] == 'drag']
    clicks = [(e['t'], (e['x'] * k, e['y'] * k)) for e in ev if e['type'] == 'click']

    def cursor(t):
        p = (fw * 0.2, fh * 0.6)
        for t0, dur, q in moves:
            if t >= t0:
                p = tuple(lerp(p, q, ease((t - t0) / dur)))
        for t0, dur, path in drags:
            if t >= t0 and max(m[0] for m in moves if m[0] <= t0) >= max([m[0] for m in moves if m[0] <= t] or [0]):
                u = min(1.0, (t - t0) / dur) * (len(path) - 1)
                j = min(int(u), len(path) - 2)
                p = tuple(lerp(path[j], path[j + 1], u - j))
        return p

    caps = [(e['t'], e.get('head', ''), e.get('sub', '')) for e in ev if e['type'] == 'caption']

    def caption(t):
        c, since = ('', ''), 0
        for t0, h, s in caps:
            if t >= t0:
                c, since = (h, s), t0
        return c, t - since

    f_brand, f_head, f_sub = font(700, 34), font(900, 76), font(500, 42)
    f_end1, f_end2 = font(900, 84), font(500, 44)
    arrow = cursor_sprite()
    ui_mask = rounded_mask(UI[2], UI[3], 28)

    total = end + END_SECS
    n = int(total * FPS)
    enc = subprocess.Popen([FFMPEG, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{OW}x{OH}',
                            '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
                            '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    fi, cache, last = 0, {}, None
    for i in range(n):
        t = i / FPS
        if t > end:
            enc.stdin.write(end_card(f_end1, f_end2, min(1.0, (t - end) / 0.5), last, lang).tobytes())
            continue
        while fi + 1 < len(frames) and frames[fi + 1][0] - t <= t - frames[fi][0]:
            fi += 1
        path = frames[fi][1]
        if path not in cache:
            cache.clear()
            cache[path] = Image.open(path).convert('RGB')
        src = cache[path]
        img = Image.new('RGB', (OW, OH), BG)
        dr = ImageDraw.Draw(img, 'RGBA')
        dr.text((OW / 2, 70), 'SyncScout Video Editor', font=f_brand, fill=(150, 156, 190), anchor='mt')

        # the match video
        vx, vy, vw, vh = vrect
        img.paste(src.resize((VID[2], VID[3]), Image.LANCZOS, box=(vx, vy, vx + vw, vy + vh)), (VID[0], VID[1]))

        # the app close-up
        x, y, w, h = camera(t)
        s = UI[2] / w
        pane = src.resize((UI[2], UI[3]), Image.LANCZOS, box=(x, y, x + w, y + h))
        pd = ImageDraw.Draw(pane, 'RGBA')
        for t0, (px, py) in clicks:
            u = (t - t0) / 0.45
            if 0 <= u <= 1:
                r = 16 + 50 * ease(u)
                qx, qy = (px - x) * s, (py - y) * s
                pd.ellipse([qx - r, qy - r, qx + r, qy + r], outline=(*ACCENT, int(230 * (1 - u))), width=7)
        px, py = cursor(t)
        pane.paste(arrow, (int((px - x) * s) - 4, int((py - y) * s) - 3), arrow)
        dr.rounded_rectangle([UI[0] - 4, UI[1] - 4, UI[0] + UI[2] + 3, UI[1] + UI[3] + 3], 32, fill=(*ACCENT, 255))
        img.paste(pane, (UI[0], UI[1]), ui_mask)

        (head, sub), age = caption(t)
        if head:
            draw_caption(img, head, sub, ease(age / 0.3), f_head, f_sub)
        last = img
        enc.stdin.write(img.tobytes())
    enc.stdin.close()
    enc.wait()
    print('wrote', out, f'{total:.1f} s')


def cursor_sprite():
    """A white arrow pointer with a dark edge, larger than the landscape film's: the close-up is enlarged."""
    s, z = 2, 1.5
    pts = [(0, 0), (0, 34), (9, 26), (15, 40), (21, 37), (15, 24), (27, 24)]
    W, H = int(34 * z), int(46 * z)
    im = Image.new('RGBA', (W * s, H * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([((x + 3) * z * s, (y + 2) * z * s) for x, y in pts], fill=(0, 0, 0, 70))
    d.polygon([(x * z * s, y * z * s) for x, y in pts], fill=(255, 255, 255, 255), outline=(20, 20, 28, 255), width=int(2 * z * s))
    return im.resize((W, H), Image.LANCZOS)


def draw_caption(img, head, sub, a, f_head, f_sub):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    dy = 18 * (1 - a)
    d.rounded_rectangle([OW / 2 - 60, 150 + dy, OW / 2 + 60, 160 + dy], 5, fill=(*ACCENT, int(255 * a)))
    d.text((OW / 2, 200 + dy), head, font=f_head, fill=(255, 255, 255, int(255 * a)), anchor='mt')
    if sub:
        d.text((OW / 2, 310 + dy), sub, font=f_sub, fill=(205, 210, 230, int(255 * a)), anchor='mt')
    img.paste(layer, (0, 0), layer)


def end_card(f1, f2, a, behind, lang='ja'):
    img = behind.copy()
    veil = Image.new('RGBA', img.size, (*BG, int(240 * a)))
    img.paste(veil, (0, 0), veil)
    d = ImageDraw.Draw(img)
    d.text((OW / 2, OH / 2 - 120), 'SyncScout', font=f1, fill=tuple(int(255 * a) for _ in range(3)), anchor='mm')
    d.text((OW / 2, OH / 2 - 20), 'Video Editor', font=f1, fill=tuple(int(255 * a) for _ in range(3)), anchor='mm')
    for j, line in enumerate(TAGLINE[lang]):
        d.text((OW / 2, OH / 2 + 110 + j * 64), line, font=f2, fill=tuple(int(v * a) for v in (205, 210, 230)), anchor='mm')
    return img


if __name__ == '__main__':
    main()

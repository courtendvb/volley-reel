"""YouTube demo film (1920x1080, 30 fps) from a record.mjs run: the app's own frames, with the camera
zooming in where the script said, a drawn cursor gliding to each click, captions, and an end card.

Usage: python site/source/reel/demo/make_demo.py <recordDir> <out.mp4>
Needs Pillow and vendor/ffmpeg (same as the reels).
"""
import json
import os
import subprocess
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from make_reel import FFMPEG, font  # noqa: E402

OW, OH, FPS = 1920, 1080, 60
ZOOM_SECS = 0.7        # camera move in / out
MAX_ZOOM = 2.2
END_SECS = 3.0
ACCENT = (99, 74, 230)  # the app's purple
TAGLINE = {'ja': 'DVW・VSM のスカウトから、情報の詰まった動画を数クリックで',
           'en': 'From DVW or VSM scouting to information-packed video, in a few clicks'}


def ease(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def lerp(a, b, u):
    return [x + (y - x) * u for x, y in zip(a, b)]


def fit_169(rect, fw, fh):
    """The 16:9 crop (frame px) that shows rect whole, no tighter than MAX_ZOOM, kept inside the frame."""
    x, y, w, h = rect
    cx, cy = x + w / 2, y + h / 2
    w = max(w, h * 16 / 9, fw / MAX_ZOOM)
    w = min(w, fw)
    h = w * 9 / 16
    x = min(max(cx - w / 2, 0), fw - w)
    y = min(max(cy - h / 2, 0), fh - h)
    return [x, y, w, h]


def main():
    rec, out = sys.argv[1], sys.argv[2]
    d = json.load(open(os.path.join(rec, 'events.json'), encoding='utf8'))
    cw, ch = d['size']
    # Recording time -> film time: 'warp' stretches were recorded slowed down by their factor.
    warps = [(e['t'], e['factor']) for e in d['events'] if e['type'] == 'warp']

    def film(tr):
        out, at, f = 0.0, 0.0, 1
        for t0, nf in warps:
            if t0 >= tr:
                break
            out += (t0 - at) / f
            at, f = t0, nf
        return out + (tr - at) / f

    frames = [(film(f['t'] - d['wallStart']), os.path.join(rec, 'frames', f'{f["i"]:05d}.jpg')) for f in d['frames']]
    fw, fh = Image.open(frames[0][1]).size
    k = fw / cw                      # CSS px -> frame px
    full = [0, 0, fw, fh]
    ev = [dict(e, t=film(e['t']), **({'dur': film(e['t'] + e['dur']) - film(e['t'])} if 'dur' in e else {})) for e in d['events']]
    d['end'] = film(d['end'])

    # camera keyframes: (time, from, to)
    cams, cur = [], full
    for e in ev:
        if e['type'] in ('zoom', 'unzoom'):
            to = fit_169([v * k for v in e['rect']], fw, fh) if e['type'] == 'zoom' else full
            cams.append((e['t'], cur, to))
            cur = to

    def camera(t):
        r = full
        for t0, a, b in cams:
            if t >= t0:
                r = lerp(a, b, ease((t - t0) / ZOOM_SECS))
        return r

    # cursor: glides between move targets; starts off to the lower right
    moves = [(e['t'], e['dur'], (e['x'] * k, e['y'] * k)) for e in ev if e['type'] == 'move']
    drags = [(e['t'], e['dur'], [(x * k, y * k) for x, y in e['path']]) for e in ev if e['type'] == 'drag']
    clicks = [(e['t'], (e['x'] * k, e['y'] * k)) for e in ev if e['type'] == 'click']

    def cursor(t):
        p = (fw * 0.62, fh * 0.75)
        for t0, dur, q in moves:
            if t >= t0:
                p = tuple(lerp(p, q, ease((t - t0) / dur)))
        # a drag follows its path at an even pace, after the move that brought the cursor to its start
        for t0, dur, path in drags:
            if t >= t0 and max(m[0] for m in moves if m[0] <= t0) >= max([m[0] for m in moves if m[0] <= t] or [0]):
                u = min(1.0, (t - t0) / dur) * (len(path) - 1)
                j = min(int(u), len(path) - 2)
                p = tuple(lerp(path[j], path[j + 1], u - j))
        return p

    caps = [(e['t'], e.get('head', ''), e.get('sub', '')) for e in ev if e['type'] == 'caption']

    def caption(t):
        cur, since = ('', ''), 0
        for t0, h, s in caps:
            if t >= t0:
                cur, since = (h, s), t0
        return cur, t - since

    f_head, f_sub = font(800, 46), font(500, 30)
    f_end1, f_end2 = font(900, 84), font(500, 38)
    arrow = cursor_sprite()

    total = d['end'] + END_SECS
    n = int(total * FPS)
    enc = subprocess.Popen([FFMPEG, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{OW}x{OH}',
                            '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
                            '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    fi, cache = 0, {}
    for i in range(n):
        t = i / FPS
        if t > d['end']:
            img = end_card(f_end1, f_end2, min(1.0, (t - d['end']) / 0.5), last, d.get('lang', 'ja'))
            enc.stdin.write(img.tobytes())
            continue
        while fi + 1 < len(frames) and frames[fi + 1][0] - t <= t - frames[fi][0]:
            fi += 1
        path = frames[fi][1]
        if path not in cache:
            cache.clear()
            cache[path] = Image.open(path).convert('RGB')
        src = cache[path]
        x, y, w, h = camera(t)
        img = src.resize((OW, OH), Image.LANCZOS, box=(x, y, x + w, y + h))
        s = OW / w
        dr = ImageDraw.Draw(img, 'RGBA')
        # click ripple
        for t0, (px, py) in clicks:
            u = (t - t0) / 0.45
            if 0 <= u <= 1:
                r = 14 + 46 * ease(u)
                qx, qy = (px - x) * s, (py - y) * s
                dr.ellipse([qx - r, qy - r, qx + r, qy + r], outline=(*ACCENT, int(230 * (1 - u))), width=6)
        px, py = cursor(t)
        img.paste(arrow, (int((px - x) * s) - 3, int((py - y) * s) - 2), arrow)
        (head, sub), age = caption(t)
        if head:
            draw_caption(img, head, sub, ease(age / 0.3), f_head, f_sub)
        last = img
        enc.stdin.write(img.tobytes())
    enc.stdin.close()
    enc.wait()
    print('wrote', out, f'{total:.1f} s')


def cursor_sprite():
    """A white arrow pointer with a dark edge, drawn 2x and scaled down for smooth edges."""
    s = 2
    pts = [(0, 0), (0, 34), (9, 26), (15, 40), (21, 37), (15, 24), (27, 24)]
    im = Image.new('RGBA', (34 * s, 46 * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([(x * s + 3 * s, y * s + 2 * s) for x, y in pts], fill=(0, 0, 0, 70))  # shadow
    d.polygon([(x * s, y * s) for x, y in pts], fill=(255, 255, 255, 255), outline=(20, 20, 28, 255), width=2 * s)
    return im.resize((34, 46), Image.LANCZOS)


def draw_caption(img, head, sub, a, f_head, f_sub):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    tw = max(d.textlength(head, font=f_head), d.textlength(sub, font=f_sub) if sub else 0)
    bw, bh = tw + 96, 150 if sub else 104
    x0, y0 = (OW - bw) / 2, OH - bh - 56 + 16 * (1 - a)
    d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], 22, fill=(15, 18, 30, int(215 * a)))
    d.rounded_rectangle([x0, y0, x0 + 10, y0 + bh], 5, fill=(*ACCENT, int(255 * a)))
    d.text((OW / 2, y0 + 26), head, font=f_head, fill=(255, 255, 255, int(255 * a)), anchor='mt')
    if sub:
        d.text((OW / 2, y0 + 92), sub, font=f_sub, fill=(205, 210, 230, int(255 * a)), anchor='mt')
    img.paste(layer, (0, 0), layer)


def end_card(f1, f2, a, behind, lang='ja'):
    img = behind.copy()
    veil = Image.new('RGBA', img.size, (15, 18, 30, int(235 * a)))
    img.paste(veil, (0, 0), veil)
    d = ImageDraw.Draw(img)
    c = tuple(int(255 * a) for _ in range(3))
    d.text((OW / 2, OH / 2 - 40), 'SyncScout Video Editor', font=f1, fill=c, anchor='mm')
    d.text((OW / 2, OH / 2 + 60), TAGLINE[lang], font=f2,
           fill=tuple(int(v * a) for v in (205, 210, 230)), anchor='mm')
    return img


if __name__ == '__main__':
    main()

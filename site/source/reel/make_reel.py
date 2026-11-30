"""Build a 9:16 Instagram reel (1080x1920, 30 fps, no sound) from the site's sample film.

Usage: python site/source/reel/make_reel.py [ja|en]
Writes site/media/reel-<lang>.mp4. Needs Pillow and vendor/ffmpeg.

Each beat is a short cut of film-<lang>.mp4 (times in the film, see site/README.md),
shown full width in the middle of a dark frame with a headline above and a line below.
Text is drawn with Pillow into transparent PNGs and laid over with ffmpeg.
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
FFMPEG = os.path.join(ROOT, 'vendor', 'ffmpeg', 'bin', 'ffmpeg.exe')
W, H, FPS = 1080, 1920, 30
VID_H = W * 9 // 16          # 608
VID_Y = 700                  # video top; text above, line below, clear of Instagram's UI
BG = (11, 15, 23)
RED = (226, 35, 52)
NOTO = 'C:/Windows/Fonts/NotoSansJP-VF.ttf'
FONT_B, FONT_M = 900, 500    # weights: Black for headlines, Medium for the lines under them

SBV = 'Scout-Based Video'     # the plan's word for match video with scout data drawn on it (no translation)

TEXT = {
    'ja': {
        'before': ('いつもの試合映像に', 'スカウトファイルを\n読み込むだけ'),
        'court': ('コートを\n自動で認識', 'グリッドは読み込むだけで重なる'),
        'serve': ('サーブの落下点を\nヒートマップで', '選手の全試合から自動で集計'),
        'heat': ('アタックの落下点も\nヒートマップに', '同じコードのアタックを全試合から'),
        'block': ('見せたい所に\n図形とコメント', 'コートに沿った四角・円・見出し'),
        'attack': ('アタックのコースを\nコーンで', '5 つのコースの割合を自動で'),
        'set': ('セット配分も\nひと目で', 'セッター・ローテごとに'),
        'slides': ('データスライドも\nそのまま作れる', '選手ごとのサーブのチャート'),
        'cta': ('Scout-Based Video を作るアプリ', 'SyncScout\nVideo Editor',
                'スカウトファイル × 試合映像で\n選手に伝わるミーティング動画を',
                'Windows / Mac ・ 無料で試せます\nプロフィールのリンクから'),
        'tag': '元の映像',
        'tag2': SBV,
    },
    'en': {
        'before': ('Your match video.', 'Add the scout file.'),
        'court': ('Finds the court\nby itself', 'The grid lands on the lines'),
        'serve': ('Serve landings\nas a heatmap', 'Gathered from every match'),
        'heat': ('Attack landings,\ntoo', 'Same attack code, every match'),
        'block': ('Draw on\nthe court', 'Shapes, circles and a headline'),
        'attack': ('Attack lanes\nas cones', 'Five lanes, shares worked out'),
        'set': ('Set distribution\nat a glance', 'By setter and rotation'),
        'slides': ('Data slides,\nready to show', 'Serve charts, player by player'),
        'cta': ('The app for Scout-Based Video', 'SyncScout\nVideo Editor',
                'Scout file × match video:\nmeeting videos your players get',
                'Windows / Mac · Free trial\nLink in bio'),
        'tag': 'Raw video',
        'tag2': SBV,
    },
}

# (key, source, [(start, end) seconds in the source]); a beat lasts the sum of its cuts.
# Sources: 'film' = site/media/film-<lang>.mp4, 'heat' = attack-heat.mp4 next to this script
# (an app export of the film's attack clip with the court heatmap on, cones and chart off;
# its first 2 s are the marker card), 'court' = the auto-fit screenshot (a slow push-in).
BEATS = [
    ('before', None, None),                  # still + the same moment in the block clip
    ('court', 'court', 3.0),
    ('serve', 'film', [(4.8, 9.0)]),
    ('heat', 'heat', [(2.4, 7.0)]),
    ('attack', 'film', [(24.8, 29.0)]),
    ('block', 'film', [(14.8, 18.8)]),
    ('set', 'film', [(33.0, 37.0)]),
    ('slides', 'film', [(42.2, 45.0)]),      # the serve cards only
    ('cta', None, None),
]
HERE = os.path.dirname(os.path.abspath(__file__))


def font(weight, size):
    """Noto Sans JP (variable) at a weight from 100 to 900."""
    f = ImageFont.truetype(NOTO, size)
    f.set_variation_by_axes([weight])
    f.weight = weight
    return f


def draw_lines(d, text, f, y, fill, spacing=1.18, anchor_x=W // 2, max_w=W - 100):
    """Centered multi-line text starting at y; returns the y below it.
    Shrinks the font when a line would be wider than max_w."""
    widest = max(d.textlength(line, font=f) for line in text.split('\n'))
    if widest > max_w:
        f = font(f.weight, int(f.size * max_w / widest))
    for line in text.split('\n'):
        d.text((anchor_x, y), line, font=f, fill=fill, anchor='mt')
        y += int(f.size * spacing)
    return y


def caption_png(path, head, sub, tag=None):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    fh = font(FONT_B, 92 if '\n' in head else 96)
    n = head.count('\n') + 1
    y = VID_Y - 60 - int(fh.size * 1.18) * n
    # red accent bar above the headline
    d.rounded_rectangle((W // 2 - 60, y - 44, W // 2 + 60, y - 32), radius=6, fill=RED)
    draw_lines(d, head, fh, y, (255, 255, 255))
    draw_lines(d, sub, font(FONT_M, 50), VID_Y + VID_H + 56, (200, 208, 222))
    if tag:
        ft = font(FONT_B, 38)
        tw = d.textlength(tag, font=ft)
        # bottom right of the video: the scoreboard and the block clip's headline sit at the top,
        # the player caption bottom left
        x1, y1 = W - 32, VID_Y + VID_H - 24
        d.rounded_rectangle((x1 - tw - 40, y1 - 60, x1, y1), radius=10,
                            fill=RED if tag == SBV else (40, 44, 56))
        d.text((x1 - 20, y1 - 30), tag, font=ft, fill=(255, 255, 255), anchor='rm')
    im.save(path)


def cta_png(path, kicker, title, line, foot):
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    draw_lines(d, kicker, font(FONT_M, 46), 500, (200, 208, 222))
    y = 640
    d.rounded_rectangle((W // 2 - 60, y - 60, W // 2 + 60, y - 48), radius=6, fill=RED)
    y = draw_lines(d, title, font(FONT_B, 118), y, (255, 255, 255), spacing=1.12)
    y = draw_lines(d, line, font(FONT_M, 54), y + 60, (200, 208, 222), spacing=1.4)
    fb = font(FONT_B, 50)
    y += 70
    for i, l in enumerate(foot.split('\n')):
        if i == 1:  # the call to action in a red pill
            tw = d.textlength(l, font=fb)
            d.rounded_rectangle((W // 2 - tw / 2 - 48, y - 18, W // 2 + tw / 2 + 48, y + 74),
                                radius=46, fill=RED)
        d.text((W // 2, y), l, font=fb, fill=(255, 255, 255), anchor='mt')
        y += 110
    im.save(path)


def run(args):
    subprocess.run([FFMPEG, '-v', 'error', '-y', *args], check=True)


ENC = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
       '-r', str(FPS), '-an', '-movflags', '+faststart']
PLACE = (f'scale={W}:{VID_H}:flags=lanczos,setsar=1[v];'
         f'color=c=0x{BG[0]:02x}{BG[1]:02x}{BG[2]:02x}:s={W}x{H}:r={FPS}[bg];'
         f'[bg][v]overlay=0:{VID_Y}:shortest=1[b];')


def video_beat(out, film, cuts, png):
    parts = []
    for i, (a, b) in enumerate(cuts):
        parts.append(f'[0:v]trim={a}:{b},setpts=PTS-STARTPTS,fps={FPS}[c{i}]')
    chain = ';'.join(parts) + ';'
    chain += ''.join(f'[c{i}]' for i in range(len(cuts))) + f'concat=n={len(cuts)}:v=1:a=0,'
    chain += PLACE
    chain += '[1:v]format=rgba,fade=in:st=0:d=0.25:alpha=1[t];[b][t]overlay=0:0:shortest=1[o]'
    total = sum(b - a for a, b in cuts)
    run(['-i', film, '-loop', '1', '-r', str(FPS), '-t', f'{total:.2f}', '-i', png,
         '-filter_complex', chain, '-map', '[o]', *ENC, out])


def before_beat(out, film, still, png_before, png_after):
    # 1.3 s of the raw frame, then the same moment with the app's overlays (block clip)
    chain = (f'[0:v]fps={FPS},scale=1280:720,setsar=1,setpts=PTS-STARTPTS[s];'
             f'[1:v]trim=16.2:18.2,setpts=PTS-STARTPTS,fps={FPS}[a];'
             f'[s][a]concat=n=2:v=1:a=0,' + PLACE +
             f'[2:v]format=rgba[tb];[3:v]format=rgba[ta];'
             f"[b][tb]overlay=0:0:shortest=1:enable='lt(t,1.3)'[b1];"
             f"[b1][ta]overlay=0:0:shortest=1:enable='gte(t,1.3)'[o]")
    run(['-loop', '1', '-r', str(FPS), '-t', '1.3', '-i', still, '-i', film,
         '-loop', '1', '-r', str(FPS), '-t', '3.3', '-i', png_before,
         '-loop', '1', '-r', str(FPS), '-t', '3.3', '-i', png_after,
         '-filter_complex', chain, '-map', '[o]', '-t', '3.3', *ENC, out])


def court_still(lang):
    """The video pane of the auto-fit screenshot (grid and corner dots), 16:9."""
    sub = 'ja' if lang == 'ja' else ''
    im = Image.open(os.path.join(ROOT, 'site', 'img', sub, 'court-autofit.jpg')).convert('RGB')
    return im.crop((488, 61, 1565, 667))


def court_beat(out, still, png, secs):
    n = int(secs * FPS)
    # one input frame, zoompan repeats it n times while pushing in 8 %
    chain = (f"[0:v]scale=2160:-2,zoompan=z='1+0.08*on/{n}':x='iw/2-iw/zoom/2':"
             f"y='ih/2-ih/zoom/2':d={n}:s={W}x{VID_H}:fps={FPS}," + PLACE +
             '[1:v]format=rgba,fade=in:st=0:d=0.25:alpha=1[t];[b][t]overlay=0:0:shortest=1[o]')
    run(['-i', still, '-loop', '1', '-r', str(FPS), '-t', str(secs),
         '-i', png, '-filter_complex', chain, '-map', '[o]', '-frames:v', str(n), *ENC, out])


def cta_beat(out, png):
    run(['-loop', '1', '-r', str(FPS), '-i', png, '-t', '3.5',
         '-vf', 'fade=in:st=0:d=0.3', *ENC, out])


def main():
    lang = sys.argv[1] if len(sys.argv) > 1 else 'ja'
    T = TEXT[lang]
    film = os.path.join(ROOT, 'site', 'media', f'film-{lang}.mp4')
    still = os.path.join(ROOT, 'site', 'img', 'before.jpg')
    out = os.path.join(ROOT, 'site', 'media', f'reel-{lang}.mp4')
    tmp = tempfile.mkdtemp(prefix='reel-')
    segs = []
    for key, src, cuts in BEATS:
        seg = os.path.join(tmp, f'{len(segs):02d}-{key}.mp4')
        if key == 'before':
            pb, pa = os.path.join(tmp, 'before.png'), os.path.join(tmp, 'after.png')
            caption_png(pb, T['before'][0], '', tag=T['tag'])
            caption_png(pa, T['before'][1], '', tag=T['tag2'])
            before_beat(seg, film, still, pb, pa)
        elif key == 'cta':
            p = os.path.join(tmp, 'cta.png')
            cta_png(p, *T['cta'])
            cta_beat(seg, p)
        elif src == 'court':
            still_p = os.path.join(tmp, 'court.png')
            court_still(lang).save(still_p)
            p = os.path.join(tmp, 'court-cap.png')
            caption_png(p, *T[key])
            court_beat(seg, still_p, p, cuts)
        else:
            p = os.path.join(tmp, f'{key}.png')
            caption_png(p, *T[key])
            source = film if src == 'film' else os.path.join(HERE, 'attack-heat.mp4')
            video_beat(seg, source, cuts, p)
        segs.append(seg)
        print('made', os.path.basename(seg))
    lst = os.path.join(tmp, 'list.txt')
    with open(lst, 'w', encoding='utf-8') as f:
        f.writelines(f"file '{s.replace(os.sep, '/')}'\n" for s in segs)
    run(['-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', out])
    print('wrote', out)


if __name__ == '__main__':
    main()

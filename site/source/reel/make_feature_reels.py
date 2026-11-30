"""One-feature reels for the SNS plan's posts #5-#8 (1080x1920, 30 fps, no sound).

Usage: python site/source/reel/make_feature_reels.py [ja|en] [05 06 07 08]
Writes site/media/reels/feature-<nn>-<lang>.mp4. Needs Pillow and vendor/ffmpeg.

Material in feature/ (app exports of the film's project, 720p, each a 2 s marker card then the 7 s clip):
  attack-landing.mp4  attack S1 11-09 #11 DIRLIC, court heatmap + landing points
  attack-flight.mp4   the same attack, trajectory (parabola) with animation
  serve-flight.mp4    serve S1 19-16 #11 DIRLIC (ace), trajectory with animation
  serve-speed.mp4     the same serve, all his serve trajectories + serve speed (hit and touch set in the app)
  how-*.png           the app's display / edit tab (1920 CSS px wide at scale 1.5), how-*.rects.json the
                      controls to ring, in CSS px
Raw video for the "before" cuts comes from the match video itself: export time t is source time
t + 936 (attack) and t + 1417 (serve), found by matching frames.
"""
import json
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

from make_reel import (BG, ENC, FFMPEG, FONT_B, FONT_M, FPS, H, HERE, PLACE, RED, ROOT, VID_H, VID_Y, W,
                      court_still, draw_lines, font, run)

FEAT = os.path.join(HERE, 'feature')
EARLIER = os.path.join(HERE, 'sns-earlier')
SOURCE = 'C:/video/2022.05.29-10.53-299026.mp4'   # the CRO-DNK match video (not in the repo)
OFFSET = {'attack': 936.0, 'serve': 1417.0, 'block': 900.0}
WHITE, GREY, NAVY = (255, 255, 255), (200, 208, 222), (40, 44, 56)


# ---------- pictures ----------

def caption(path, head='', sub='', tag=None, tag_red=False, note=''):
    """Transparent 1080x1920 overlay: headline above the video band, line below, optional tag on the video."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if head:
        fh = font(FONT_B, 88)
        n = head.count('\n') + 1
        y = VID_Y - 64 - int(fh.size * 1.18) * n
        d.rounded_rectangle((W // 2 - 60, y - 44, W // 2 + 60, y - 32), radius=6, fill=RED)
        draw_lines(d, head, fh, y, WHITE)
    y = VID_Y + VID_H + 56
    if sub:
        y = draw_lines(d, sub, font(FONT_M, 46), y, GREY, spacing=1.4)
    if note:
        draw_lines(d, note, font(FONT_M, 34), y + 24, (150, 160, 180), spacing=1.4)
    if tag:
        ft = font(FONT_B, 36)
        tw = d.textlength(tag, font=ft)
        d.rounded_rectangle((32, VID_Y + 24, 32 + tw + 40, VID_Y + 82), radius=10, fill=RED if tag_red else NAVY)
        d.text((52, VID_Y + 53), tag, font=ft, fill=WHITE, anchor='lm')
    im.save(path)


def frame_with(pic, path):
    """Opaque 1080x1920 background with pic centred on the video band (pic wider than tall)."""
    im = Image.new('RGB', (W, H), BG)
    pic = pic.convert('RGB')
    w = W if pic.width / pic.height >= W / 700 else round(700 * pic.width / pic.height)
    pic = pic.resize((w, round(w * pic.height / pic.width)), Image.LANCZOS)
    im.paste(pic, ((W - pic.width) // 2, VID_Y + VID_H // 2 - pic.height // 2))
    im.save(path)


def howto_pic(name, keys, pad=(40, 90, 420, 90)):
    """Crop the app screen around the controls in `keys` and ring each one in red."""
    shot = Image.open(os.path.join(FEAT, f'{name}.png')).convert('RGB')
    rects = json.load(open(os.path.join(FEAT, f'{name}.rects.json'), encoding='utf-8'))
    s = shot.width / 1920                              # CSS px -> screenshot px
    rs = [[v * s for v in rects[k]] for k in keys]
    x0 = max(0, min(r[0] for r in rs) - pad[0] * s)
    y0 = max(0, min(r[1] for r in rs) - pad[1] * s)
    x1 = min(shot.width, max(r[0] + r[2] for r in rs) + pad[2] * s)
    y1 = min(shot.height, max(r[1] + r[3] for r in rs) + pad[3] * s)
    d = ImageDraw.Draw(shot)
    for x, y, w, h in rs:
        m = 8 * s
        d.rounded_rectangle((x - m, y - m, x + w + m, y + h + m), radius=10 * s, outline=RED, width=round(4 * s))
    return shot.crop((round(x0), round(y0), round(x1), round(y1)))


def autofit_pic(lang):
    """The auto-fit screen: the notice bar with Done ringed, and the video with the fitted grid."""
    sub = 'ja' if lang == 'ja' else ''
    im = Image.open(os.path.join(ROOT, 'site', 'img', sub, 'court-autofit.jpg')).convert('RGB')
    d = ImageDraw.Draw(im)
    done = (916, 8, 985, 46) if lang == 'ja' else (1036, 10, 1104, 44)
    d.rounded_rectangle(done, radius=8, outline=RED, width=4)
    return im.crop((440, 0, 1600, 668))


def floor_pic(lang):
    """The 9 x 18 m floor seen from above: a serve's contact point and landing on it."""
    if lang == 'ja':   # the earlier #6 picture already has it, in Japanese
        return Image.open(os.path.join(EARLIER, '06-2-floor.png')).convert('RGB').crop((40, 540, 1040, 1100))
    im = Image.new('RGB', (1000, 560), BG)
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = 80, 60, 940, 490            # 18 m x 9 m
    d.rectangle((x0, y0, x1, y1), fill=(196, 74, 20), outline=WHITE, width=4)
    mx = (x0 + x1) // 2
    for x in (x0 + (x1 - x0) // 3, x0 + 2 * (x1 - x0) // 3):
        d.line((x, y0, x, y1), fill=WHITE, width=2)
    d.line((mx, y0 - 20, mx, y1 + 20), fill=WHITE, width=5)
    contact, landing = (785, 140), (205, 380)
    pts = []
    for i in range(41):                          # a dotted arc over the net
        t = i / 40
        x = contact[0] + (landing[0] - contact[0]) * t
        y = contact[1] + (landing[1] - contact[1]) * t - 150 * 4 * t * (1 - t)
        pts.append((x, y))
    for (xa, ya), (xb, yb) in zip(pts[::2], pts[1::2]):
        d.line((xa, ya, xb, yb), fill=(250, 204, 21), width=5)
    for (x, y), col in ((contact, (34, 197, 94)), (landing, (226, 35, 52))):
        d.ellipse((x - 16, y - 16, x + 16, y + 16), fill=col, outline=WHITE, width=4)
    f, fs = font(FONT_B, 30), font(FONT_M, 24)
    d.text((contact[0] + 26, contact[1]), 'Contact', font=f, fill=WHITE, anchor='lm')
    d.text((landing[0], landing[1] + 28), 'Landing', font=f, fill=WHITE, anchor='mt')
    d.text((landing[0], landing[1] + 66), '2.6 m, 6.5 m', font=fs, fill=WHITE, anchor='mt')
    d.text((x0 - 16, (y0 + y1) // 2), '9 m', font=f, fill=WHITE, anchor='rm')
    d.text((mx, y1 + 30), '18 m', font=f, fill=WHITE, anchor='mt')
    return im


END_TEXT = {
    'ja': ('スカウトデータが載った試合映像を、\nSyncScout Video Editor で。', 'プロフィールのリンクから'),
    'en': ('Scout data on your match video,\nmade with SyncScout Video Editor', 'Link in bio'),
}


def end_png(path, lang):
    line, link = END_TEXT[lang]
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    y = 660
    d.rounded_rectangle((W // 2 - 60, y - 60, W // 2 + 60, y - 48), radius=6, fill=RED)
    y = draw_lines(d, 'Scout-Based Video', font(FONT_B, 104), y, WHITE)
    y = draw_lines(d, line, font(FONT_M, 50), y + 40, GREY, spacing=1.45)
    f = font(FONT_B, 50)
    tw = d.textlength(link, font=f)
    y += 90
    d.rounded_rectangle((W // 2 - tw / 2 - 52, y, W // 2 + tw / 2 + 52, y + 96), radius=48, fill=RED)
    d.text((W // 2, y + 48), link, font=f, fill=WHITE, anchor='mm')
    im.save(path)


# ---------- beats ----------

def clip(out, src, a, b, png, crop=None):
    """src[a:b] on the video band (crop = x, y, w, h in the source's pixels, zoomed to the band)."""
    c = f'crop={crop[2]}:{crop[3]}:{crop[0]}:{crop[1]},' if crop else ''
    chain = (f'[0:v]trim={a}:{b},setpts=PTS-STARTPTS,fps={FPS},{c}' + PLACE +
             '[1:v]format=rgba,fade=in:st=0:d=0.2:alpha=1[t];[b][t]overlay=0:0:shortest=1[o]')
    run(['-i', src, '-loop', '1', '-r', str(FPS), '-t', f'{b - a:.3f}', '-i', png,
         '-filter_complex', chain, '-map', '[o]', *ENC, out])


def still(out, frame_png, png, secs, zoom=0.04):
    """A full opaque frame pushed in slowly, with the caption on top (not zoomed)."""
    n = round(secs * FPS)
    chain = (f"[0:v]scale={W * 2}:{H * 2},zoompan=z='1+{zoom}*on/{n}':x='iw/2-iw/zoom/2':"
             f"y='ih/2-ih/zoom/2':d={n}:s={W}x{H}:fps={FPS}[b];"
             '[1:v]format=rgba,fade=in:st=0:d=0.2:alpha=1[t];[b][t]overlay=0:0:shortest=1[o]')
    run(['-i', frame_png, '-loop', '1', '-r', str(FPS), '-t', f'{secs:.3f}', '-i', png,
         '-filter_complex', chain, '-map', '[o]', '-frames:v', str(n), *ENC, out])


def end(out, png, secs=2.8):
    run(['-loop', '1', '-r', str(FPS), '-i', png, '-t', str(secs), '-vf', 'fade=in:st=0:d=0.3', *ENC, out])


# ---------- the four reels ----------
# Each beat: ('clip', file, a, b, caption kwargs[, crop]) | ('raw', kind, a, b, caption kwargs)
#            ('still', picture function of lang, secs, caption kwargs) | ('end',)
# a, b are seconds in the export; 'raw' takes the same moment from the match video.
# The settings screens are how-<name>.png (Japanese UI) and how-<name>-en.png (English UI).

def how(name, keys, pad):
    return lambda lang: howto_pic(name if lang == 'ja' else name + '-en', keys[lang], pad)


def pic(name):
    """A still in feature/ ({lang} filled in): the site's pictures of the same match."""
    return lambda lang: Image.open(os.path.join(FEAT, name.format(lang=lang)))


TEXT = {
    'ja': dict(
        before='元の映像',
        h05a='いつもの\n試合映像に', h05b='アタックの落下点を\nヒートマップで',
        h05c='点が落下点、\n色が本数の多さ', s05c='同じコードのアタックを、\nプロジェクトの全試合から',
        h05d='表示タブで\n2つオンにするだけ', s05d='「ヒートマップ」と「落下点」',
        h06a='別の試合のプレーが、\nなぜ同じコートに？',
        h06b='① 映像の中の\nコートを見つける', s06b='四隅をアプリが探します。\nずれていたらドラッグで直して「完了」',
        h06c='② クリックを\n9 × 18 m の床に置く', s06c='画面の上の点ではなく、\nコートの上の位置になります',
        h06d='③ どの試合のプレーも\nこのコートに重なる', s06d='床はどの会場でも同じ。\n別の試合・別のカメラでも',
        h07a='打点からの軌道を\n試合映像に', h07b='ジャンプサーブは\n3.1 m の打点から',
        h07c='アタックは\n3.15 m の打点から', s07c='どこから打って、どこに落ちたかが\nコートの遠近のまま見えます',
        h07d='表示タブで\n「軌道」をオン', s07d='「アニメーション」で\nプレーに合わせて伸びます',
        n07d='※ 軌道は説明用で、実際のボールとは少しずれます',
        h08a='その選手のサーブを、\n全部いっしょに飛ばす', s08a='プロジェクトの全試合から',
        h08b='ヒットとタッチから\nサーブの速さ', n08b='※ 平均の速さなので、スピードガンより1〜2割低く出ます',
        h08d='表示タブで\n「サーブ軌道」をオン',
        h08e='打った瞬間と\nレシーブが触れた瞬間', s08e='「◎ 起点」と「◎ タッチ」を押すだけ',
        h09a='「今の、ここを見て」を\n口で補う代わりに', h09b='映像に書いておく', s09b='見出しと、ブロックを囲む円',
        h09c='矢印とテキストも', s09c='プレビューで見えているものが、\nそのまま MP4 になります',
        h09d='図形・コメントタブで\n描くだけ', s09d='見出しは入力するだけ',
        h10a='画面ではなく\n床に描く', s10a='アプリはコートの位置を知っているので、\n図形が選手の足元の床に乗ります',
        h10b='コート上の四角は\nドラッグするだけ', s10b='遠近に合わせて台形になります',
        h10c='ゾーンを塗る', s10c='9 ゾーンか 81 マスを選ぶと、\n動画の床がその色に',
        h10d='図形・コメントタブの\n2つのボタン',
        h10e='略式のコートで\nマスを選ぶ', s10e='塗る色と濃さも選べます',
        h11a='よく作る動画は\nプリセットで', s11a='例：サイドアウトをローテごとに',
        h11b='「作る」を押すと\n48 本の動画に', s11b='ローテ 1〜6 をマーカーに分けて',
        h11c='試合が増えたら\nもう一度押すだけ', s11c='「検索する試合」で選んだ試合から集めます',
        h12a='次に何を見せるかは\nタイトルカードで', s12a='マーカーごとに 1 枚',
        h12b='文字と背景を\nカードごとに', s12b='「＋ 写真枠」には、\nいちばん多く映る選手の写真が入ります',
        h12c='選手の写真を\n一度入れておけば', s12c='タイトルカードにもデータスライドにも',
        n12c='※ 写真は AI で作った架空の選手です',
    ),
    'en': dict(
        before='Raw video',
        h05a='Your match video', h05b='Attack landings,\nas a heatmap',
        h05c='Dots are landings,\ncolour is how many', s05c="Same attack code,\nacross the project's matches",
        h05d='Two boxes\nin the Shows tab', s05d='Heatmap and Landings',
        h06a='Plays from other matches,\non this court?',
        h06b='① Find the court\nin the video', s06b='The app finds the four corners.\nIf one is off, drag it and press Done',
        h06c='② Put each click on\nthe 9 × 18 m floor', s06c='Not a point on the screen,\nbut a place on the court',
        h06d="③ Every match's plays\nland on this court", s06d='The floor is the same in every gym,\nwhatever the match or camera',
        h07a='The flight from\nthe contact point', h07b='Jump serve:\nfrom 3.1 m up',
        h07c='Attack:\nfrom 3.15 m up', s07c="Where it was hit and where it landed,\nin the court's own perspective",
        h07d='Flight curve\nin the Shows tab', s07d='Animate makes it grow\nwith the play',
        n07d='* The flight is an illustration and differs a little from the real ball',
        h08a="One player's serves,\nall flying together", s08a='From every match in the project',
        h08b='Serve speed from\nthe hit and the touch', n08b='* An average speed, so it reads 10–20% below a speed gun',
        h08d='Serve paths\nin the Shows tab',
        h08e="The hit and\nthe reception's touch", s08e='Press ◎ Start and ◎ Touch',
        h09a='Instead of saying\n"look here" in the room', h09b='Write it on the video', s09b='A headline, and a circle on the block',
        h09c='Arrows and text too', s09c="What the preview shows\nis what the MP4 gets",
        h09d='Draw it in\nthe Objects tab', s09d='The headline is just typed in',
        h10a='Draw on the floor,\nnot on the screen', s10a='The app knows where the court is,\nso shapes sit on the floor at the players\' feet',
        h10b='A court rectangle\nis one drag', s10b='It becomes a trapezoid in perspective',
        h10c='Paint zones', s10c='Pick 9 zones or 81 cells,\nand the floor in the video takes the colour',
        h10d='Two buttons in\nthe Objects tab',
        h10e='Pick cells on\na small court', s10e='Choose the colour and how strong',
        h11a='Videos you make often,\nfrom a preset', s11a='For example: side-out by rotation',
        h11b='Press Make,\nget a 48-clip video', s11b='Rotations 1 to 6, one marker each',
        h11c='More matches?\nPress it again', s11c='It gathers from the matches you search',
        h12a="What's next,\non a title card", s12a='One card per marker',
        h12b='Text and background,\ncard by card', s12b="The Photo frame takes the photo of\nthe player seen most",
        h12c="Add a player's photo\nonce", s12c='Use it on title cards and data slides',
        n12c='* The photos are AI-made, fictional players',
    ),
}


def reels(lang):
    T = TEXT[lang]
    before = dict(tag=T['before'])
    after = dict(tag='Scout-Based Video', tag_red=True)
    return {
        '05': [   # landings and heatmap
            ('raw', 'attack', 2.6, 4.6, dict(head=T['h05a'], **before)),
            ('clip', 'attack-landing', 4.6, 6.8, dict(head=T['h05b'], **after)),
            ('clip', 'attack-landing', 6.8, 9.0, dict(head=T['h05c'], sub=T['s05c'])),
            ('still', how('how-heat', {'ja': ['ヒートマップ', '落下点'], 'en': ['Heatmap', 'Landings']}, (40, 80, 260, 70)),
             3.2, dict(head=T['h05d'], sub=T['s05d'])),
            ('end',),
        ],
        '06': [   # why several matches stack on one court
            ('clip', 'attack-landing', 4.0, 7.0, dict(head=T['h06a'])),
            ('still', autofit_pic, 3.4, dict(head=T['h06b'], sub=T['s06b'])),
            ('still', floor_pic, 3.4, dict(head=T['h06c'], sub=T['s06c'])),
            ('clip', 'attack-landing', 6.0, 9.0, dict(head=T['h06d'], sub=T['s06d'])),
            ('end',),
        ],
        '07': [   # flight from the contact point
            ('raw', 'serve', 3.6, 5.2, dict(head=T['h07a'], **before)),
            ('clip', 'serve-flight', 5.2, 7.4, dict(head=T['h07b'], **after)),
            ('clip', 'attack-flight', 4.4, 7.0, dict(head=T['h07c'], sub=T['s07c'])),
            ('still', how('how-flight', {'ja': ['軌道（放物線）', 'アニメーション'], 'en': ['Flight curve', 'Animate']},
                          (130, 70, 130, 60)), 3.2, dict(head=T['h07d'], sub=T['s07d'], note=T['n07d'])),
            ('end',),
        ],
        '08': [   # serve trajectories and serve speed
            ('clip', 'serve-speed', 4.4, 6.5, dict(head=T['h08a'], sub=T['s08a'])),
            ('clip', 'serve-speed', 6.5, 8.0, dict(head=T['h08b']), (920, 0, 360, 202)),
            ('clip', 'serve-speed', 8.0, 9.0, dict(head=T['h08b'], note=T['n08b'])),
            ('still', how('how-serve', {'ja': ['サーブ軌道'], 'en': ['Serve paths']}, (40, 90, 300, 70)),
             2.6, dict(head=T['h08d'])),
            ('still', how('how-speed', {'ja': ['◎ 起点', '◎ タッチ'], 'en': ['◎ Start', '◎ Touch']}, (120, 60, 120, 40)),
             3.2, dict(head=T['h08e'], sub=T['s08e'])),
            ('end',),
        ],
        '09': [   # write the one thing to say on the video
            ('raw', 'block', 2.2, 3.6, dict(head=T['h09a'], **before)),
            ('clip', 'block-annot-{lang}', 3.6, 6.0, dict(head=T['h09b'], sub=T['s09b'], **after)),
            ('still', pic('finish-annotate-{lang}.jpg'), 3.0, dict(head=T['h09c'], sub=T['s09c'])),
            ('still', how('how-annot', {'ja': ['見出し', '↗', '○'], 'en': ['Headline', '↗', '○']}, (40, 70, 420, 60)),
             3.2, dict(head=T['h09d'], sub=T['s09d'])),
            ('end',),
        ],
        '10': [   # draw on the floor, not on the screen
            ('clip', 'block-annot-{lang}', 6.0, 8.6, dict(head=T['h10a'], sub=T['s10a'])),
            ('still', pic('finish-court-rect.jpg'), 3.0, dict(head=T['h10b'], sub=T['s10b'])),
            ('still', pic('finish-paint.jpg'), 3.0, dict(head=T['h10c'], sub=T['s10c'])),
            ('still', how('how-floor', {'ja': ['▱', 'ゾーンを塗る'], 'en': ['▱', 'Paint zones']}, (200, 70, 200, 60)),
             2.6, dict(head=T['h10d'])),
            ('still', how('how-paint', {'ja': ['9 分割', '81 分割'], 'en': ['9 zones', '81 cells']}, (235, 45, 155, 435)),
             3.0, dict(head=T['h10e'], sub=T['s10e'])),
            ('end',),
        ],
        '11': [   # one video from a preset
            ('still', how('how-preset', {'ja': ['サイドアウト', '作る'], 'en': ['Side-out', 'Make']}, (40, 60, 40, 40)),
             3.4, dict(head=T['h11a'], sub=T['s11a'])),
            ('clip', 'preset-rot1', 2.0, 4.2, dict(head=T['h11b'], sub=T['s11b'])),
            ('clip', 'preset-rot1', 22.0, 24.0, dict(head=T['h11b'], sub=T['s11b'])),
            ('clip', 'preset-rot1', 43.6, 46.0, dict(head=T['h11c'], sub=T['s11c'])),
            ('end',),
        ],
        '12': [   # title cards and player photos
            ('clip', 'film-{lang}', 22.6, 25.4, dict(head=T['h12a'])),
            ('clip', 'film-{lang}', 11.0, 13.6, dict(head=T['h12a'], sub=T['s12a'])),
            ('still', how('how-card', {'ja': ['文字', '背景', '＋ 写真枠'], 'en': ['Text', 'Background', '＋ Photo frame']},
                          (20, 440, 820, 40)), 3.2, dict(head=T['h12b'], sub=T['s12b'])),
            ('still', pic('more-photos-{lang}.jpg'), 3.0, dict(head=T['h12c'], sub=T['s12c'], note=T['n12c'])),
            ('end',),
        ],
    }


def build(nn, lang, tmp):
    segs = []
    for i, beat in enumerate(reels(lang)[nn]):
        seg = os.path.join(tmp, f'{nn}-{lang}-{i:02d}.mp4')
        cap = os.path.join(tmp, f'{nn}-{lang}-{i:02d}.png')
        kind = beat[0]
        if kind == 'end':
            end_png(cap, lang)
            end(seg, cap)
        elif kind == 'still':
            fr = os.path.join(tmp, f'{nn}-{lang}-{i:02d}-frame.png')
            frame_with(beat[1](lang), fr)
            caption(cap, **beat[3])
            still(seg, fr, cap, beat[2])
        else:
            caption(cap, **beat[4])
            crop = beat[5] if len(beat) > 5 else None
            name = beat[1].format(lang=lang)
            if kind == 'raw':
                off = OFFSET[name]
                clip(seg, SOURCE, beat[2] + off, beat[3] + off, cap, crop)
            elif name.startswith('film-'):    # the site's sample film (its marker cards are in each language)
                clip(seg, os.path.join(ROOT, 'site', 'media', name + '.mp4'), beat[2], beat[3], cap, crop)
            else:
                clip(seg, os.path.join(FEAT, name + '.mp4'), beat[2], beat[3], cap, crop)
        segs.append(seg)
    out_dir = os.path.join(ROOT, 'site', 'media', 'reels')
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f'feature-{nn}-{lang}.mp4')
    lst = os.path.join(tmp, f'{nn}-{lang}.txt')
    with open(lst, 'w', encoding='utf-8') as f:
        f.writelines(f"file '{s.replace(os.sep, '/')}'\n" for s in segs)
    run(['-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', out])
    print('wrote', out)


def main():
    args = sys.argv[1:]
    lang = args.pop(0) if args and args[0] in TEXT else 'ja'
    tmp = tempfile.mkdtemp(prefix='feature-reels-')
    for nn in (args or ['05', '06', '07', '08', '09', '10', '11', '12']):
        build(nn, lang, tmp)


if __name__ == '__main__':
    main()

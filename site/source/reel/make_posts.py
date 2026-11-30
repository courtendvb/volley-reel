"""Instagram feed carousel (1080x1350, 4:5) from the same material as the reel.

Usage: python site/source/reel/make_posts.py [ja|en]
Writes site/media/posts-<lang>/01.jpg ... 06.jpg. Needs Pillow and vendor/ffmpeg.
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

from make_reel import (BG, FFMPEG, FONT_B, FONT_M, HERE, RED, ROOT, court_still, draw_lines,
                       font)

W, H = 1080, 1350
WHITE, GREY = (255, 255, 255), (200, 208, 222)

TEXT = {
    'ja': {
        'brand': 'SyncScout Video Editor',
        'swipe': 'スワイプ →',
        'cover': ('スカウトファイル × 試合映像で', '選手に伝わる\nミーティング動画'),
        'court': ('コートを自動で認識', '読み込むだけでグリッドがコートの線に重なる。\nずれたら四隅をドラッグで直せます'),
        'heat': ('落下点をヒートマップで', ('サーブ', 'アタック'), '選手の全試合から、同じ種類の本数を数えて色に'),
        'lanes': ('コースとセット配分', ('アタックのコーン', 'セット配分'), 'アタックは 5 つのコースの割合、\nセットはどのゾーンへ上げたかの割合'),
        'slide': ('データスライドも\nそのまま作れる', '選手ごとのサーブのチャートを並べて、\nミーティングの資料に'),
        'cta': ('Scout-Based Video を作るアプリ', 'SyncScout\nVideo Editor', 'スカウトファイル × 試合映像で\n選手に伝わるミーティング動画を',
                'Windows / Mac ・ 無料で試せます', 'プロフィールのリンクから'),
    },
    'en': {
        'brand': 'SyncScout Video Editor',
        'swipe': 'Swipe →',
        'cover': ('Scout file × match video', 'Meeting videos\nyour players get'),
        'court': ('Finds the court by itself', 'The grid lands on the court lines.\nDrag a corner if it is off'),
        'heat': ('Landings as a heatmap', ('Serve', 'Attack'), 'Counted from every match, play by play'),
        'lanes': ('Lanes and set distribution', ('Attack cones', 'Set distribution'),
                  'Five attack lanes with their shares,\nsets by the zone they went to'),
        'slide': ('Data slides,\nready to show', 'Serve charts side by side,\nready for the team meeting'),
        'cta': ('The app for Scout-Based Video', 'SyncScout\nVideo Editor', 'Scout file × match video:\nmeeting videos your players get',
                'Windows / Mac · Free trial', 'Link in bio'),
    },
}


def frame(src, t, tmp):
    p = os.path.join(tmp, f'{os.path.basename(src)}-{t}.png')
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-ss', str(t), '-i', src, '-frames:v', '1', p], check=True)
    return Image.open(p).convert('RGB')


def base():
    im = Image.new('RGB', (W, H), BG)
    return im, ImageDraw.Draw(im)


def header(d, text, y, size=80):
    d.rounded_rectangle((W // 2 - 60, y - 40, W // 2 + 60, y - 28), radius=6, fill=RED)
    return draw_lines(d, text, font(FONT_B, size), y, WHITE)


def footer(d, T, page):
    f = font(FONT_M, 30)
    d.text((48, H - 56), T['brand'], font=f, fill=(120, 130, 150), anchor='lm')
    d.text((W - 48, H - 56), f'{page} / 6', font=f, fill=(120, 130, 150), anchor='rm')


def paste(im, pic, box_w, y, x=None):
    pic = pic.resize((box_w, round(box_w * pic.height / pic.width)), Image.LANCZOS)
    x = (W - box_w) // 2 if x is None else x
    im.paste(pic, (x, y))
    return y + pic.height


def tag(d, text, x, y):
    f = font(FONT_B, 34)
    tw = d.textlength(text, font=f)
    d.rounded_rectangle((x, y, x + tw + 36, y + 56), radius=10, fill=RED)
    d.text((x + 18, y + 28), text, font=f, fill=WHITE, anchor='lm')


def single(T, key, pic, page, sub_y_gap=56):
    im, d = base()
    head, sub = T[key]
    y = header(d, head, 170)
    y = paste(im, pic, W, max(y + 60, 430))
    draw_lines(d, sub, font(FONT_M, 42), y + sub_y_gap, GREY, spacing=1.45)
    footer(d, T, page)
    return im


def double(T, key, a, b, page):
    im, d = base()
    head, (la, lb), sub = T[key]
    y = header(d, head, 120, size=72)
    bw = 780
    ya = y + 30
    yb = paste(im, a, bw, ya) + 24
    tag(d, la, (W - bw) // 2 + 16, ya + 16)
    end = paste(im, b, bw, yb)
    tag(d, lb, (W - bw) // 2 + 16, yb + 16)
    draw_lines(d, sub, font(FONT_M, 36), end + 34, GREY, spacing=1.4)
    footer(d, T, page)
    return im


def main():
    lang = sys.argv[1] if len(sys.argv) > 1 else 'ja'
    T = TEXT[lang]
    film = os.path.join(ROOT, 'site', 'media', f'film-{lang}.mp4')
    heat = os.path.join(HERE, 'attack-heat.mp4')
    out = os.path.join(ROOT, 'site', 'media', f'posts-{lang}')
    os.makedirs(out, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='posts-')
    pages = []

    # 1 cover: the block clip with its circle and headline
    im, d = base()
    kicker, head = T['cover']
    draw_lines(d, kicker, font(FONT_M, 48), 100, GREY)
    header(d, head, 240, size=100)
    y = paste(im, frame(film, 17.5, tmp), W, 520)
    # the plan's word for this kind of video, bottom right (scoreboard and headline are at the top,
    # the player caption bottom left)
    tag(d, 'Scout-Based Video', W - 32 - 36 - round(d.textlength('Scout-Based Video', font=font(FONT_B, 34))), y - 24 - 56)
    f = font(FONT_B, 44)
    tw = d.textlength(T['swipe'], font=f)
    d.rounded_rectangle((W // 2 - tw / 2 - 44, y + 50, W // 2 + tw / 2 + 44, y + 136), radius=43, fill=RED)
    d.text((W // 2, y + 93), T['swipe'], font=f, fill=WHITE, anchor='mm')
    footer(d, T, 1)
    pages.append(im)

    pages.append(single(T, 'court', court_still(lang), 2))
    pages.append(double(T, 'heat', frame(film, 7.6, tmp), frame(heat, 5.6, tmp), 3))
    pages.append(double(T, 'lanes', frame(film, 25.4, tmp), frame(film, 34.4, tmp), 4))
    pages.append(single(T, 'slide', frame(film, 43.5, tmp), 5))

    # 6 call to action
    im, d = base()
    kicker, title, line, foot, link = T['cta']
    draw_lines(d, kicker, font(FONT_M, 46), 270, GREY)
    y = header(d, title, 400, size=120)
    y = draw_lines(d, line, font(FONT_M, 50), y + 50, GREY, spacing=1.4)
    d.text((W // 2, y + 70), foot, font=font(FONT_B, 46), fill=WHITE, anchor='mt')
    f = font(FONT_B, 50)
    tw = d.textlength(link, font=f)
    d.rounded_rectangle((W // 2 - tw / 2 - 52, y + 180, W // 2 + tw / 2 + 52, y + 276), radius=48, fill=RED)
    d.text((W // 2, y + 228), link, font=f, fill=WHITE, anchor='mm')
    footer(d, T, 6)
    pages.append(im)

    for i, p in enumerate(pages, 1):
        p.save(os.path.join(out, f'{i:02d}.jpg'), quality=92)
    print('wrote', out)


if __name__ == '__main__':
    main()

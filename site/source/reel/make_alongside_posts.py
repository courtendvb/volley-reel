"""Instagram feed carousel (1080x1350, 4:5) that sums up alongside.html: how the app sits next to
DataVolley and VolleyStation. Same look as make_posts.py.

Usage: python site/source/reel/make_alongside_posts.py [ja|en]
Writes out/instagram-02/<lang>-01.jpg ... 06.jpg. Needs Pillow.
"""
import os
import sys

from PIL import Image, ImageDraw

from make_reel import BG, FONT_B, FONT_M, RED, ROOT, draw_lines, font

W, H = 1080, 1350
WHITE, GREY, DIM = (255, 255, 255), (200, 208, 222), (120, 130, 150)
PANEL, LINE = (24, 31, 44), (51, 62, 80)
N = 6

TEXT = {
    'ja': {
        'brand': 'SyncScout Video Editor',
        'swipe': 'スワイプ →',
        'cover': ('DataVolley・VolleyStation を使っている方へ', 'スカウトはいつもどおり。\n伝えるのは、このアプリで。',
                  ('クリップのまま', 'このアプリで仕上げた同じ場面')),
        'roles': ('役割が違います', ('DataVolley /\nVolleyStation', 'SyncScout\nVideo Editor'), [
            ('役割', '試合をスカウトし、\n分析する', '記録したプレーを、\n選手のための動画にする'),
            ('使う時', '試合中と試合直後', 'ミーティングの前'),
            ('スカウト\nファイル', '.dvw / .vsm を\n書き出す', 'それを読む\n（入力し直し不要）'),
            ('出てくる\nもの', '集計・レポート・\nプレイリスト', 'チャプター付きの MP4、\nスライド'),
        ], 'このアプリはスカウトをしません。\n両ソフトのファイルを読んで動きます。'),
        'took': ('それぞれの良いところを\n受け継いで', [
            ('DataVolley から', '細かい検索と、\n複数の検索を 1 本にまとめること', '選手・スキル・ローテ・ゾーンなどで絞り込み、\n6 つのマーカーで違う種類のプレーを 1 本に'),
            ('VolleyStation から', 'プレーを手早く選び、\nドラッグで並べること', '一覧の 1〜6 ボタンで、そのままクリップに'),
            ('VolleyStation から', '得点を映像に出すこと', 'スコアボードに、選手テロップと\nタイトルカードも重ねられる'),
        ]),
        'then': 'これまで', 'here': 'このアプリ',
        'dv': ('動画づくりで\n時間がかかりがちなところ ①', 'DataVolley のモンタージュ', [
            ('全部入れてから、\n1 本ずつ外していく', '見たいものを\n足していく'),
            ('作った動画に後から戻ると、\n途中の選択が残っていない', '選んだプレーも描き込みも\nすべて残る'),
        ]),
        'vs': ('動画づくりで\n時間がかかりがちなところ ②', 'VolleyStation の書き出し', [
            ('クリップの長さが一律', '1 本ずつ決められる'),
            ('描き込みは\n別の編集ソフトで', 'クリップに直接描く'),
            ('違うテーマを\n1 本にまとめにくい', 'シーンとマーカーで組む'),
        ]),
        'note': '何シーズンも両方を使ってきた私たちの体験です。\n版によっては、すでに解決しているものもあります。',
        'cta': ('DataVolley・VolleyStation と一緒に', 'SyncScout\nVideo Editor', 'スカウトファイル × 試合映像で\n選手に伝わるミーティング動画を',
                'Windows / Mac ・ 14 日間無料', 'プロフィールのリンクから'),
    },
    'en': {
        'brand': 'SyncScout Video Editor',
        'swipe': 'Swipe →',
        'cover': ('For DataVolley and VolleyStation users', 'Keep scouting as you do.\nTell it with this app.',
                  ('The clip as it is', 'The same moment, finished here')),
        'roles': ('Two different jobs', ('DataVolley /\nVolleyStation', 'SyncScout\nVideo Editor'), [
            ('Job', 'Scout the match\nand analyse it', 'Turn the scouted plays\ninto video for players'),
            ('When', 'During and right\nafter the match', 'Before the meeting'),
            ('Scout\nfile', 'Writes the\n.dvw / .vsm', 'Reads it:\nnothing scouted again'),
            ('Comes\nout as', 'Statistics, reports,\nplay lists', 'An MP4 with chapters,\nslides'),
        ], "The app doesn't scout.\nIt works from their files."),
        'took': ('Built on what\neach does well', [
            ('From DataVolley', 'Deep search, and several\nsearches in one video', 'Filter by player, skill, rotation, zone;\nsix markers hold different plays in one video'),
            ('From VolleyStation', 'Picking plays quickly,\ndragging them into order', 'A 1–6 button on every row puts the play in'),
            ('From VolleyStation', 'The score on the picture', 'A scoreboard, with player captions\nand title cards on top'),
        ]),
        'then': 'Until now', 'here': 'Here',
        'dv': ('Where making the video\ntends to take time ①', 'DataVolley montage', [
            ('Start from everything,\nthen take clips out', 'Add what\nyou want'),
            ('Come back later and the\nchoices are gone', 'Every pick and drawing\nis kept'),
        ]),
        'vs': ('Where making the video\ntends to take time ②', 'VolleyStation export', [
            ('One length\nfor every clip', 'Each clip\nits own length'),
            ('Notes made in\nanother program', 'Draw on\nthe clip'),
            ('Different topics in\none video take work', 'Scenes and\nmarkers'),
        ]),
        'note': 'From several seasons with both.\nVersions differ; yours may already handle some.',
        'cta': ('Alongside DataVolley and VolleyStation', 'SyncScout\nVideo Editor', 'Scout file × match video:\nmeeting videos your players get',
                'Windows / Mac · Free for 14 days', 'Link in bio'),
    },
}


def base():
    im = Image.new('RGB', (W, H), BG)
    return im, ImageDraw.Draw(im)


def header(d, text, y, size=80):
    d.rounded_rectangle((W // 2 - 60, y - 40, W // 2 + 60, y - 28), radius=6, fill=RED)
    return draw_lines(d, text, font(FONT_B, size), y, WHITE)


def footer(d, T, page):
    f = font(FONT_M, 30)
    d.text((48, H - 56), T['brand'], font=f, fill=DIM, anchor='lm')
    d.text((W - 48, H - 56), f'{page} / {N}', font=f, fill=DIM, anchor='rm')


def chip(d, text, x, y, fill=RED, color=WHITE, size=32, center=False):
    f = font(FONT_B, size)
    tw = d.textlength(text, font=f)
    if center:
        x = x - (tw + 36) / 2
    d.rounded_rectangle((x, y, x + tw + 36, y + size + 24), radius=10, fill=fill)
    d.text((x + 18, y + (size + 24) / 2), text, font=f, fill=color, anchor='lm')
    return x + tw + 36


def lines_at(d, text, f, x, y, fill, spacing=1.35, anchor='la'):
    """Left- or centre-anchored lines at x; returns the y below."""
    for line in text.split('\n'):
        d.text((x, y), line, font=f, fill=fill, anchor=anchor)
        y += int(f.size * spacing)
    return y


def fit(d, text, weight, size, max_w):
    f = font(weight, size)
    widest = max(d.textlength(l, font=f) for l in text.split('\n'))
    return font(weight, int(size * max_w / widest)) if widest > max_w else f


def paste(im, path, box_w, y):
    pic = Image.open(path).convert('RGB')
    pic = pic.resize((box_w, round(box_w * pic.height / pic.width)), Image.LANCZOS)
    im.paste(pic, ((W - box_w) // 2, y))
    return y + pic.height


def cover(T, lang):
    im, d = base()
    kicker, head, (ta, tb) = T['cover']
    draw_lines(d, kicker, font(FONT_M, 38), 84, GREY)
    y = header(d, head, 200, size=74)
    img = os.path.join(ROOT, 'site', 'img')
    bw = 580
    x = (W - bw) // 2
    y += 34
    chip(d, ta, x, y, fill=(70, 80, 98), size=26)
    y = paste(im, os.path.join(img, "before.jpg"), bw, y + 60) + 22
    chip(d, tb, x, y, size=26)
    paste(im, os.path.join(img, "ja" if lang == "ja" else "", "after.jpg"), bw, y + 60)
    d.text((W - 48, H - 112), T['swipe'], font=font(FONT_B, 34), fill=RED, anchor='rm')
    footer(d, T, 1)
    return im


def roles(T):
    im, d = base()
    head, (ca, cb), rows, note = T['roles']
    y = header(d, head, 150, size=80) + 40
    x0, x1, x2, x3 = 48, 228, 612, W - 48
    # column heads
    fh = font(FONT_B, 32)
    lines_at(d, ca, fh, (x1 + x2) // 2, y, GREY, spacing=1.25, anchor='ma')
    d.rounded_rectangle((x2 + 8, y - 14, x3, y + 98), radius=10, fill=RED)
    lines_at(d, cb, fh, (x2 + x3) // 2 + 4, y, WHITE, spacing=1.25, anchor='ma')
    y += 120
    fl, fa, fb = font(FONT_B, 30), font(FONT_M, 31), font(FONT_B, 31)
    for label, a, b in rows:
        d.line((x0, y, x3, y), fill=LINE, width=2)
        h = max(len(s.split('\n')) for s in (label, a, b)) * 44 + 40
        lines_at(d, label, fl, x0, y + 24, GREY, spacing=1.3)
        lines_at(d, a, fit(d, a, FONT_M, 31, x2 - x1 - 24), x1 + 12, y + 24, GREY, spacing=1.4)
        lines_at(d, b, fit(d, b, FONT_B, 31, x3 - x2 - 32), x2 + 24, y + 24, WHITE, spacing=1.4)
        y += h
    d.line((x0, y, x3, y), fill=LINE, width=2)
    draw_lines(d, note, font(FONT_M, 34), y + 50, GREY, spacing=1.45)
    footer(d, T, 2)
    return im


def took(T):
    im, d = base()
    head, items = T['took']
    y = header(d, head, 130, size=70) + 36
    x0, x1 = 64, W - 64
    for src, title, body in items:
        ft, fb = fit(d, title, FONT_B, 36, x1 - x0 - 64), fit(d, body, FONT_M, 28, x1 - x0 - 64)
        h = 24 + 56 + 16 + len(title.split('\n')) * int(ft.size * 1.3) + 10 + len(body.split('\n')) * int(fb.size * 1.45) + 24
        d.rounded_rectangle((x0, y, x1, y + h), radius=12, fill=PANEL)
        d.rectangle((x0, y, x1, y + 6), fill=(75, 97, 209))
        chip(d, src, x0 + 32, y + 28, fill=LINE, color=GREY, size=26)
        yy = lines_at(d, title, ft, x0 + 32, y + 28 + 50 + 18, WHITE, spacing=1.3)
        lines_at(d, body, fb, x0 + 32, yy + 10, GREY, spacing=1.45)
        y += h + 18
    footer(d, T, 3)
    return im


def gripes(T, key, page, note=None):
    im, d = base()
    head, src, rows = T[key]
    y = header(d, head, 130, size=68)
    chip(d, src, W // 2, y + 8, fill=LINE, color=GREY, size=30, center=True)
    top = y + 90
    x0, xm, x1 = 48, W // 2, W - 48
    big = len(rows) == 2
    sa, sb, pad, gap = (40, 46, 90, 40) if big else (34, 38, 64, 26)
    laid = []
    for a, b in rows:
        fa = fit(d, a, FONT_M, sa, xm - 30 - x0 - 48)
        fb = fit(d, b, FONT_B, sb, x1 - xm - 30 - 48)
        h = max(len(a.splitlines()) * int(fa.size * 1.4), len(b.splitlines()) * int(fb.size * 1.35)) + pad
        laid.append((a, b, fa, fb, h))
    fn = font(FONT_M, 28)
    note_h = (len(note.splitlines()) * int(fn.size * 1.45) + 40) if note else 0
    total = 46 + sum(h for *_, h in laid) + gap * (len(laid) - 1) + note_h
    y = top + max(0, (H - 120 - top - total) // 2)
    fl = font(FONT_B, 26)
    d.text(((x0 + xm - 30) // 2, y), T['then'], font=fl, fill=DIM, anchor='mt')
    d.text(((xm + 30 + x1) // 2, y), T['here'], font=fl, fill=RED, anchor='mt')
    y += 46
    for a, b, fa, fb, h in laid:
        d.rounded_rectangle((x0, y, xm - 30, y + h), radius=12, fill=PANEL)
        d.rounded_rectangle((xm + 30, y, x1, y + h), radius=12, fill=PANEL, outline=RED, width=3)
        na, nb = len(a.splitlines()), len(b.splitlines())
        lines_at(d, a, fa, (x0 + xm - 30) // 2, y + (h - na * int(fa.size * 1.4)) // 2, GREY, spacing=1.4, anchor='ma')
        lines_at(d, b, fb, (xm + 30 + x1) // 2, y + (h - nb * int(fb.size * 1.35)) // 2, WHITE, spacing=1.35, anchor='ma')
        d.text((xm, y + h // 2), '→', font=font(FONT_B, 44), fill=RED, anchor='mm')
        y += h + gap
    if note:
        draw_lines(d, note, fn, y - gap + 40, DIM, spacing=1.45)
    footer(d, T, page)
    return im


def cta(T):
    im, d = base()
    kicker, title, line, foot, link = T['cta']
    draw_lines(d, kicker, font(FONT_M, 44), 270, GREY)
    y = header(d, title, 400, size=120)
    y = draw_lines(d, line, font(FONT_M, 50), y + 50, GREY, spacing=1.4)
    d.text((W // 2, y + 70), foot, font=font(FONT_B, 46), fill=WHITE, anchor='mt')
    f = font(FONT_B, 50)
    tw = d.textlength(link, font=f)
    d.rounded_rectangle((W // 2 - tw / 2 - 52, y + 180, W // 2 + tw / 2 + 52, y + 276), radius=48, fill=RED)
    d.text((W // 2, y + 228), link, font=f, fill=WHITE, anchor='mm')
    footer(d, T, N)
    return im


def main():
    lang = sys.argv[1] if len(sys.argv) > 1 else 'ja'
    T = TEXT[lang]
    out = os.path.join(ROOT, 'out', 'instagram-02')
    os.makedirs(out, exist_ok=True)
    pages = [cover(T, lang), roles(T), took(T), gripes(T, 'dv', 4), gripes(T, 'vs', 5, T['note']), cta(T)]
    for i, p in enumerate(pages, 1):
        p.save(os.path.join(out, f'{lang}-{i:02d}.jpg'), quality=92)
    print('wrote', out)


if __name__ == '__main__':
    main()

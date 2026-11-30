"""Spanish SNS reel: the app now speaks Spanish, and what it does (1080x1920, 30 fps, no sound).

Usage: python site/source/reel/make_reel_es.py
Writes site/media/reel-es.mp4. Needs Pillow and vendor/ffmpeg; reuses make_reel.py's frame and text.

Material in es/ (taken 2026-11-24 from a local build in Spanish, VR_LANG=es, on a scratch library
holding only DOM-GUA 2019-06-17, court corners set by hand; skill, evaluation and set-place
names in Spanish from the build of 2026-11-24):
  dom-gua-export.mp4  "Exportar todo" of one scene, 720p: 0-2 s scene card, 2-9 S1 09-10 #19 CRUZ ace
                      (Saque: Mapa de calor + Caidas), 9-16 S1 05-08 #1 Santana kill X8, 16-23 S1 08-10
                      #1 Santana kill X5 (Ataque: Conos + Grafico, bottom right), 23-30 S1 05-08 #4 Hernandez
                      set (Set: Grafico + Distribucion del armado, bottom right). Selected play: Puntos +
                      Efecto de caida (Onda).
  ui-*.png            app screens at the window's own size (ui-mostrar 1920 x 1130, ui-autofit 1920 x 900,
                      a fresh library and profile so the auto-fit notice shows)
Export time t is source time t + 763.0 in C:/video/2019.06.17.DOM-GUA.mp4 (matched by frame).
"""
import os
import tempfile

from PIL import Image

from make_reel import (BG, ENC, FPS, HERE, PLACE, ROOT, SBV, VID_H, W, caption_png, cta_png, cta_beat, run,
                       video_beat)

ES = os.path.join(HERE, 'es')
EXPORT = os.path.join(ES, 'dom-gua-export.mp4')
SOURCE = 'C:/video/2019.06.17.DOM-GUA.mp4'
OFFSET = 763.0

T = {
    'hook': ('¡Ahora en\nespañol!', 'SyncScout Video Editor, con menús en español'),
    'raw': ('Tu video\ndel partido…', ''),
    'serve': ('…con tus datos\nde scout', 'Mapa de calor del saque, automático'),
    'court': ('Detecta la cancha\nautomáticamente', 'Y ajustas las esquinas si hace falta'),
    'attack': ('Conos de ataque', 'El % de cada dirección, por jugador'),
    'set': ('Distribución\ndel armado', 'Por armador y rotación'),
    'cta': ('La app para Scout-Based Video', 'SyncScout\nVideo Editor',
            'Archivo de scout × video del partido:\nvideos para las reuniones del equipo',
            'Windows / Mac · Prueba gratis\nEnlace en la bio'),
    'tag': 'Video original',
}


def band_still(src, box, out, k=2):
    """Crop box out of an app screen and fit it into the 1080 x 608 band (dark padding),
    k times larger so zoompan has detail to zoom into."""
    pic = Image.open(src).convert('RGB').crop(box)
    s = min(W * k / pic.width, VID_H * k / pic.height)
    pic = pic.resize((round(pic.width * s), round(pic.height * s)), Image.LANCZOS)
    im = Image.new('RGB', (W * k, VID_H * k), BG)
    im.paste(pic, ((W * k - pic.width) // 2, (VID_H * k - pic.height) // 2))
    im.save(out)


def still_beat(out, still, png, secs, zoom=0.08, fx=0.5, fy=0.5, ease=None):
    """A slow push-in on a band still, toward (fx, fy) of the picture."""
    n = int(secs * FPS)
    z = f'1+{zoom}*on/{n}'
    if ease:  # hold wide, then an eased zoom in from ease[0] s lasting ease[1] s, then hold close
        a, b = ease[0] * FPS, ease[1] * FPS
        z = f'1+{zoom}*(1-cos(PI*clip((on-{a})/{b},0,1)))/2'
    chain = (f"[0:v]zoompan=z='{z}':x='(iw-iw/zoom)*{fx}':y='(ih-ih/zoom)*{fy}':"
             f"d={n}:s={W}x{VID_H}:fps={FPS}," + PLACE +
             '[1:v]format=rgba,fade=in:st=0:d=0.25:alpha=1[t];[b][t]overlay=0:0:shortest=1[o]')
    run(['-i', still, '-loop', '1', '-r', str(FPS), '-t', str(secs),
         '-i', png, '-filter_complex', chain, '-map', '[o]', '-frames:v', str(n), *ENC, out])


def main():
    out = os.path.join(ROOT, 'site', 'media', 'reel-es.mp4')
    tmp = tempfile.mkdtemp(prefix='reel-es-')
    segs = []

    def seg(name):
        p = os.path.join(tmp, f'{len(segs):02d}-{name}.mp4')
        segs.append(p)
        return p

    def cap(name, head, sub, tag=None):
        p = os.path.join(tmp, f'{name}.png')
        caption_png(p, head, sub, tag=tag)
        return p

    # 1. the app in Spanish: filters, play list, video with cones and the Mostrar tab
    still = os.path.join(tmp, 'hook-still.png')
    # whole app first, then into the Mostrar tab (Jugada seleccionada, Golpes del jugador) so it reads
    band_still(os.path.join(ES, 'ui-mostrar.png'), (0, 0, 1560, 1130), still, k=4)
    still_beat(seg('hook'), still, cap('hook', *T['hook']), 3.8, zoom=1.2, fx=0.61, fy=1.0, ease=(0.9, 1.6))

    # 2-3. the raw serve, then the same moment from the export with the heatmap
    video_beat(seg('raw'), SOURCE, [(3.4 + OFFSET, 5.4 + OFFSET)], cap('raw', *T['raw'], tag=T['tag']))
    video_beat(seg('serve'), EXPORT, [(3.4, 8.4)], cap('serve', *T['serve'], tag=SBV))

    # 4. the court found by itself: the notice bar and the grid (video area of the 1.5x shot)
    still = os.path.join(tmp, 'court-still.png')
    band_still(os.path.join(ES, 'ui-autofit.png'), (0, 40, 1553, 760), still)
    still_beat(seg('court'), still, cap('court', *T['court']), 3.0, zoom=0.12, fx=0.6, fy=0.6)

    # 5. attack cones and chart (Santana X8), 6. set distribution (Hernandez)
    video_beat(seg('attack'), EXPORT, [(9.6, 14.6)], cap('attack', *T['attack'], tag=SBV))
    video_beat(seg('set'), EXPORT, [(24.0, 28.5)], cap('set', *T['set'], tag=SBV))

    p = os.path.join(tmp, 'cta.png')
    cta_png(p, *T['cta'])
    cta_beat(seg('cta'), p)

    lst = os.path.join(tmp, 'list.txt')
    with open(lst, 'w', encoding='utf-8') as f:
        f.writelines(f"file '{s.replace(os.sep, '/')}'\n" for s in segs)
    run(['-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', out])
    print('wrote', out)


if __name__ == '__main__':
    main()

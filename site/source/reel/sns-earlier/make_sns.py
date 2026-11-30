"""Rebuild the SNS plan's pictures #4, #6 and #16 (1080 x 1350) from sns.html, in Japanese and English.

Usage: python site/source/reel/sns-earlier/make_sns.py
Writes, next to this script:
  06-1-court[-en].png, 06-2-floor[-en].png, 06-3-stack[-en].png, 16-pricing[-en].png
  04-vertical[-en].mp4  (16 s, no sound: the hero video twice, laid into the band at y 440-1048)
Each page of sns.html (#<id>) is shot with Edge headless, using a throwaway profile; the fonts come
from Google Fonts, so it needs the network.
"""
import os
import shutil
import subprocess
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
FFMPEG = os.path.join(ROOT, 'vendor', 'ffmpeg', 'bin', 'ffmpeg.exe')
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
VIDEO_Y, VIDEO_H = 440, 608

PICTURES = {   # page id in sns.html -> file name
    's1': '06-1-court', 's2': '06-2-floor', 's3': '06-3-stack', 'p16': '16-pricing', 'v4': '04-background',
}


def shoot(page, out, profile):
    url = 'file:///' + os.path.join(HERE, 'sns.html').replace('\\', '/') + '#' + page
    subprocess.run([EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                    f'--user-data-dir={profile}', '--window-size=1080,1350', '--virtual-time-budget=8000',
                    f'--screenshot={out}', url], check=True, capture_output=True)


def video(background, hero, out):
    """The background with the hero video (8 s, played twice) in the band."""
    chain = (f'[1:v]scale=1080:{VIDEO_H}:flags=lanczos,setsar=1,loop=loop=1:size=240,setpts=N/30/TB[v];'
             f'[0:v][v]overlay=0:{VIDEO_Y}:shortest=1,format=yuv420p[o]')
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-loop', '1', '-r', '30', '-i', background, '-i', hero,
                    '-filter_complex', chain, '-map', '[o]', '-t', '16', '-c:v', 'libx264', '-preset', 'slow',
                    '-crf', '20', '-r', '30', '-an', '-movflags', '+faststart', out], check=True)


def main():
    profile = tempfile.mkdtemp(prefix='edge-sns-')
    try:
        for lang in ('ja', 'en'):
            suffix = '' if lang == 'ja' else '-en'
            for page, name in PICTURES.items():
                out = os.path.join(HERE, f'{name}{suffix}.png')
                shoot(f'{page}-{lang}', out, profile)
                print('wrote', out)
            bg = os.path.join(HERE, f'04-background{suffix}.png')
            out = os.path.join(HERE, f'04-vertical{suffix}.mp4')
            video(bg, os.path.join(HERE, 'src', f'hero-{lang}.mp4'), out)
            os.remove(bg)
            print('wrote', out)
    finally:
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == '__main__':
    main()

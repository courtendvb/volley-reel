"""Build the SNS pictures (1080 x 1350) for "video, scene, marker" from layers.html, in Japanese and English.

Usage: python site/source/reel/sns-layers/make_layers.py
Writes, next to this script:
  layers-one[-en].png               one standalone picture: the three layers and the tree
  layers-1[-en].png .. layers-5[-en].png   a five-slide carousel: cover, video, scene, marker, what plays
Each page of layers.html (#<id>) is shot with Edge headless, using a throwaway profile; the fonts come
from Google Fonts, so it needs the network.
"""
import os
import shutil
import subprocess
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'

PICTURES = {   # page id in layers.html -> file name
    'one': 'layers-one', 'c1': 'layers-1', 'c2': 'layers-2', 'c3': 'layers-3', 'c4': 'layers-4', 'c5': 'layers-5',
}


def shoot(page, out, profile):
    url = 'file:///' + os.path.join(HERE, 'layers.html').replace('\\', '/') + '#' + page
    subprocess.run([EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                    f'--user-data-dir={profile}', '--window-size=1080,1350', '--virtual-time-budget=8000',
                    f'--screenshot={out}', url], check=True, capture_output=True)


def main():
    profile = tempfile.mkdtemp(prefix='edge-layers-')
    try:
        for lang in ('ja', 'en'):
            suffix = '' if lang == 'ja' else '-en'
            for page, name in PICTURES.items():
                out = os.path.join(HERE, f'{name}{suffix}.png')
                shoot(f'{page}-{lang}', out, profile)
                print('wrote', out)
    finally:
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Turn the restyled creature illustrations into 512x512 art sources.

The 48 fresh creatures (29 in tools/fresh_art/ and 20 in tools/fresh_art3/)
were repainted in the older cards' detailed painted card style for 1.43.0.
The raw pictures are 1024x1024 PNGs; this script writes each one as a
512x512 progressive JPEG at the same path the rebuild scripts already use,
so card ids, file names and save data stay the same.

The Mire Jaguar repaint (tools/fresh_art/jaguar.jpg) is never changed.

Usage: python3 tools/restyle_fresh_art.py <raw_dir> [species ...]
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRESH1 = os.path.join(ROOT, 'tools', 'fresh_art')
FRESH3 = os.path.join(ROOT, 'tools', 'fresh_art3')
SIZE = 512
KEEP = {'jaguar'}


def target_for(species):
    if os.path.exists(os.path.join(FRESH3, species + '.jpg')):
        return os.path.join(FRESH3, species + '.jpg')
    if os.path.exists(os.path.join(FRESH1, species + '.jpg')):
        return os.path.join(FRESH1, species + '.jpg')
    raise SystemExit('unknown fresh creature: ' + species)


def restyle(raw_path, out_path):
    im = Image.open(raw_path).convert('RGB')
    if im.size != (SIZE, SIZE):
        im = im.resize((SIZE, SIZE), Image.LANCZOS)
    im.save(out_path, 'JPEG', quality=90, optimize=True, progressive=True)


def main():
    if len(sys.argv) < 2:
        raise SystemExit('usage: restyle_fresh_art.py <raw_dir> [species ...]')
    raw_dir = sys.argv[1]
    if len(sys.argv) > 2:
        names = sys.argv[2:]
    else:
        names = sorted(f[:-4] for f in os.listdir(raw_dir)
                       if f.lower().endswith(('.png', '.jpg', '.jpeg')))
    done = 0
    for sp in names:
        if sp in KEEP:
            print('skip', sp, '(kept repaint)')
            continue
        raw = os.path.join(raw_dir, sp + '.png')
        if not os.path.exists(raw):
            raw = os.path.join(raw_dir, sp + '.jpg')
        if not os.path.exists(raw):
            print('missing raw', sp)
            continue
        out = target_for(sp)
        restyle(raw, out)
        done += 1
        print(sp, '->', os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, 'KB')
    print('restyled', done)


if __name__ == '__main__':
    main()

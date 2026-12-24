"""The two people at the edges of Memory VII (docs/entrances.md), past the edges of its film: the same
silhouettes (scripts/memory-vii/render.py's `back`), out of focus as they are there, and all of them.

    python3 scripts/rooms/two.py

Writes public/memories/shadows/room/two.webp: how much of the wall they hide, 7.2 m by 3.6 m round the
picture's middle, that is 1.7 m from its foot.
"""
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'memory-vii'))
from render import H, W, placed_back  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'public/memories/shadows/room')
K = W / 3.2                    # its pixels to a metre of wall


def main():
    n, m = 1024, 512
    x = (np.arange(n) + 0.5) / n * 7.2 - 3.6
    y = 1.9 - (np.arange(m) + 0.5) / m * 3.6
    gx, gy = np.meshgrid(W / 2 + x * K, H / 2 - y * K)
    s = H * 0.33
    d = np.minimum(placed_back(gx, gy, W * 0.075, H * 1.5, s, head=0.1, hair=False), placed_back(gx, gy, W * 0.93, H * 1.55, s * 0.94, head=-0.1, hair=True))
    a = np.clip(0.5 - d / (2 * 80.0), 0, 1)
    a = a * a * (3 - 2 * a)
    os.makedirs(OUT, exist_ok=True)
    im = Image.fromarray((a * 255 + 0.5).astype(np.uint8)).convert('RGB')
    for suffix, size in (('', (512, 256)), ('@low', (384, 192))):
        p = os.path.join(OUT, f'two{suffix}.webp')
        im.resize(size, Image.LANCZOS).save(p, quality=90, method=6)
        print(f'{os.path.getsize(p) // 1024:5d} KB  two{suffix}  {size[0]}x{size[1]}')


if __name__ == '__main__':
    main()

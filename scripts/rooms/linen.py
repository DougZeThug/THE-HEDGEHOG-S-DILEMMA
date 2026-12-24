"""The linen the bedroom goes under (docs/entrances.md): a sheet's folds, from round where it is held up.

    python3 scripts/rooms/linen.py [--sheet /tmp/linen.jpg]

Writes public/memories/bedroom/room/linen.webp: R and G which way the cloth leans (0.5: not at all),
B how high it stands, A 1. Across, it goes round and round; down, from where it is held to its hem.
Folds run down it side by side, lean together, come and go, and never cross, each with a sharp side
and a soft one, deeper toward the hem.
"""
import argparse, os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public/memories/bedroom/room')
N = 1024
rng = np.random.default_rng(5)


def smooth(across, down):
    """Slow noise over the sheet that goes round across it: `across` and `down` waves of it at most."""
    u, v = np.meshgrid(np.arange(N) / N, np.linspace(0, 1, N))
    out = np.zeros((N, N))
    for k in range(across + 1):
        for f in range(down + 1):
            if k or f:
                out += rng.normal() / (1 + 0.55 * (k + f)) * np.cos(2 * np.pi * (k * u) + rng.random() * 6.283) * np.cos(np.pi * f * v + rng.random() * 6.283)
    return out / np.abs(out).max()


def folds(count, wander, sharp):
    """`count` folds side by side, all leaning the way the cloth does, so that they meet and never cross."""
    u, v = np.meshgrid(np.arange(N) / N, np.linspace(0, 1, N))
    x = u * count + wander * smooth(4, 2) + 0.12 * smooth(9, 3)
    t = x - np.floor(x)
    # A crease with a soft fall on one side and a sharp one on the other.
    ridge = np.where(t < sharp, 0.5 - 0.5 * np.cos(np.pi * t / sharp), 0.5 + 0.5 * np.cos(np.pi * (t - sharp) / (1 - sharp)))
    return ridge ** 1.25


def cloth():
    v = np.linspace(0, 1, N)[:, None]
    here = lambda a, b, across, down: np.clip((smooth(across, down) - a) / (b - a), 0, 1) ** 1.3
    # Deep ones, that come and go; lesser ones between them; and a few creases from being slept in.
    h = folds(7, 1.5, 0.3) * (0.25 + 0.9 * here(-0.5, 0.6, 5, 2)) * (0.35 + 0.75 * v)
    h += 0.42 * folds(16, 1.9, 0.36) * here(-0.25, 0.6, 7, 3)
    h += 0.13 * folds(37, 2.6, 0.42) * here(0.0, 0.7, 8, 5)
    return h


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--sheet')
    args = p.parse_args()
    h = cloth()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / 2 / 26
    gy = np.gradient(h, axis=0) * N / 26
    lean = lambda g: np.clip(0.5 - 0.5 * g / np.sqrt(1 + g * g), 0, 1)
    hh = (h - h.min()) / (np.percentile(h, 99.7) - h.min())
    im = Image.fromarray((np.dstack([lean(gx), lean(gy), np.clip(hh, 0, 1)]) * 255 + 0.5).astype(np.uint8))
    os.makedirs(OUT, exist_ok=True)
    for suffix, n in (('', 768), ('@low', 512)):
        path = os.path.join(OUT, f'linen{suffix}.webp')
        im.resize((n, n), Image.LANCZOS).save(path, quality=90, method=6)
        print(f'{os.path.getsize(path) // 1024:5d} KB  linen{suffix}  {n}x{n}')
    if args.sheet:
        a = np.asarray(im, np.float32) / 255
        Image.fromarray((np.clip(0.45 + 0.9 * (a[..., 0] - 0.5) + 0.35 * a[..., 2], 0, 1) * 255).astype(np.uint8)).save(args.sheet)


if __name__ == '__main__':
    main()

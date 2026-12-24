"""The page the room becomes for "Things I Should Have Said" (docs/entrances.md): a pencil's
hatching, and its long ruled lines.

    python3 scripts/rooms/page.py [--sheet /tmp/page.jpg]

Writes public/memories/things/room/:
    hatch    one pass of hatching, 3.2 m each way, that goes round (turned over, it is the pass across it;
             one grey, as the colours of a small image bleed into one another)
    rule     four pencil lines, one over another, each 4 m long and 0.05 m high, that go round
"""
import argparse, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public/memories/things/room')
N, SS = 1024, 2
rng = np.random.default_rng(21)


def tooth(w, h, blur=0.8):
    a = np.asarray(Image.fromarray((np.tile(rng.random((h, w)), (3, 3)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur)), np.float32)[h:2 * h, w:2 * w]
    return (a - a.mean()) / a.std()


def hatching(angle, gap, seed):
    r = np.random.default_rng(seed)
    n = N * SS
    k = n / 3.2
    im = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(im)
    u, v = np.array([np.cos(angle), -np.sin(angle)]), np.array([np.sin(angle), np.cos(angle)])
    # Patches of strokes laid side by side, as a wrist lays them, a little fanned.
    for _ in range(int(3.2 * 3.2 / (0.34 * 0.42) * 1.15)):
        c, fan, long = r.random(2) * 3.2, r.normal() * 0.05, 0.26 + 0.2 * r.random()
        many = int((0.34 + 0.2 * r.random()) / gap)
        for i in range(many):
            off = (i - many / 2) * gap + r.normal() * gap * 0.12
            # (Lighter and shorter at its two sides, so that no patch has an edge.)
            side = min(1, (i + 1) / 7, (many - i) / 7)
            a = c + v * off - u * long * side * (0.5 + 0.16 * r.normal())
            b = c + v * (off + fan * long) + u * long * side * (0.5 + 0.16 * r.normal())
            t = np.linspace(0, 1, 9)
            for t0, t1 in zip(t[:-1], t[1:]):
                p, q = a + (b - a) * t0, a + (b - a) * t1
                tone = int(240 * side * min(1, 0.35 + 4 * t0, 1.25 * (1 - t0) + 0.1) * (0.75 + 0.25 * r.random()))
                for dx in (-3.2, 0, 3.2):
                    for dy in (-3.2, 0, 3.2):
                        if -0.6 < p[0] + dx < 3.8 and -0.6 < p[1] + dy < 3.8:
                            d.line([(p[0] + dx) * k, (p[1] + dy) * k, (q[0] + dx) * k, (q[1] + dy) * k], fill=tone, width=max(1, round(0.0045 * k)))
    a = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    return np.clip(a * (0.86 + 0.42 * tooth(N, N)), 0, 1)


def rules():
    w, h = 2048, 32
    rows = []
    for i, (dark, wide) in enumerate(((0.95, 1.5), (0.6, 1.15), (0.8, 1.4), (0.5, 1.0))):
        x = np.arange(w) / w * 2 * np.pi
        # A straightedge's line: straight, its pressure coming and going, gone over once more nearly on itself.
        press = np.clip(0.72 + 0.16 * sum(rng.normal() * np.sin(x * f + rng.random() * 6.28) for f in (2, 3, 5, 8, 13)), 0.35, 1.1)
        y = np.arange(h)[:, None] - h / 2 + 0.5
        a = np.exp(-(y / wide) ** 2) * press + 0.5 * np.exp(-((y - 3.2 - 1.2 * np.sin(x + i)) / 0.8) ** 2) * np.clip(np.sin(x * 2 + i * 2.1), 0, 1) * press
        rows.append(np.clip(a * dark * np.clip(1 + 0.55 * tooth(w, h, 0.6), 0.1, 1.5), 0, 1))
    return np.concatenate(rows)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--sheet')
    args = p.parse_args()
    os.makedirs(OUT, exist_ok=True)
    page = Image.fromarray((hatching(1.0, 0.026, 1) * 255 + 0.5).astype(np.uint8)).convert('RGB')
    rule = Image.fromarray((rules() * 255 + 0.5).astype(np.uint8)).convert('RGB')
    for name, im, sizes in (('hatch', page, (1024, 640)), ('rule', rule, (2048, 1024))):
        for suffix, n in zip(('', '@low'), sizes):
            path = os.path.join(OUT, f'{name}{suffix}.webp')
            size = (n, round(im.height * n / im.width))
            im.resize(size, Image.LANCZOS).save(path, quality=86, method=6)
            print(f'{os.path.getsize(path) // 1024:5d} KB  {name}{suffix}  {size[0]}x{size[1]}')
    if args.sheet:
        page.save(args.sheet)


if __name__ == '__main__':
    main()

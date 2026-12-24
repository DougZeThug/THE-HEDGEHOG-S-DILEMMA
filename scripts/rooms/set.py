"""The miniature set the room becomes for "Almost" (docs/entrances.md), as large as it is in the
film's picture on its wall: the wall behind it, from the wider photograph of the same set
(plate.py), with its paper hung straighter and straighter toward the room's corners; that paper,
for the other walls; and boards.

    python3 scripts/rooms/set.py --plate plate/ [--sheet /tmp/set.jpg]

Writes public/memories/almost/room/:
    lamp     the wall by the film's own light, and on down over the floor: 5.1 m by 5.4 m, the
             picture's middle 2.75 m up it
    day      the same in a white room's
    paper    a stretch of its paper in a white room's light, 1.437 m round (four strips of it, so
             its stripes meet the wall's) and 1.95 m high, from 0.29 m under the picture's middle
    boards   the floor, 3.2 m each way, that goes round both ways
"""
import argparse, os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public/memories/almost/room')
rng = np.random.default_rng(3)
srgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
step = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def field(w, h, across, down, tile_y=False):
    """Slow noise that goes round across (and down, if asked), 0..1."""
    g = rng.random((down, across)).astype(np.float32)
    g = np.pad(g, ((2, 2), (2, 2)), mode='wrap' if tile_y else 'edge')
    g[:, :2], g[:, -2:] = g[:, across:across + 2], g[:, 2:4]
    big = Image.fromarray(g).resize((round(w * (across + 4) / across), round(h * (down + 4) / down)), Image.BICUBIC)
    x0, y0 = round(w * 2 / across), round(h * 2 / down)
    return np.asarray(big, np.float32)[y0:y0 + h, x0:x0 + w]


def cloudy(w, h, across, down, octaves=4, tile_y=False):
    out = sum(field(w, h, across * 2 ** i, down * 2 ** i, tile_y) * 0.55 ** i for i in range(octaves))
    return (out - out.mean()) / out.std()


# The plate's own measures (plate.py), and the film's camera: how far under the picture's middle all
# that is upright in the set would meet, and how long a strip of its paper is at that height.
WIDE, HIGH, MIDDLE = 6.6, 5.6, 2.9
MEET, STRIP = 5.775, 0.35932
WALL, FOOT, TALL, TOP = 5.1, 2.75, 5.4, 1.614
# (The film's web copy is this much darker than the photograph it was made from.)
COPY = np.array([-2.6, -2.0, -2.9], np.float32)


def sampled(plate, x, y):
    """The plate at these places (m from the picture's middle, up is more)."""
    k = plate.shape[1] / WIDE
    u, v = np.clip((x + WIDE / 2) * k - 0.5, 0, plate.shape[1] - 1.001), np.clip((HIGH - MIDDLE - y) * k - 0.5, 0, plate.shape[0] - 1.001)
    i, j = u.astype(int), v.astype(int)
    fu, fv = (u - i)[..., None], (v - j)[..., None]
    at = lambda a, b: plate[np.minimum(j + b, plate.shape[0] - 1), np.minimum(i + a, plate.shape[1] - 1)]
    return (at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv


def wall(plate, ppm=320):
    """The wall, as it is beside the picture, and hung upright by its ends."""
    x, y = (np.arange(round(WALL * ppm)) + 0.5) / ppm - WALL / 2, TALL - FOOT - (np.arange(round(TALL * ppm)) + 0.5) / ppm
    own = np.linspace(-3.4, 3.4, 4001)
    lean = 1 - step(1.1, WALL / 2, np.abs(own))
    out = []
    for h in y:
        # (Under the foot of the set's wall it is the floor, which hangs from nothing.)
        up = min(max(h, -0.352), TOP) / MEET
        x0 = np.interp(x, own * (1 + lean * up), own)
        out.append(sampled(plate, x0 * (1 + up), np.full_like(x0, h)))
    return np.stack(out)


def paper(plate, ppm=320):
    """Four strips of it, from left of the window, upright, its two ends drawn into one another."""
    wide, over = 4 * STRIP, 0.12
    n, m = round(wide * ppm), round(over * ppm)
    y = 1.66 - (np.arange(round(1.95 * ppm)) + 0.5)[:, None] / ppm
    x0 = -WALL / 2 + (np.arange(n + m) + 0.5)[None] * wide / n
    a = sampled(plate, x0 * (1 + np.minimum(y, TOP) / MEET), y * np.ones_like(x0))
    k = step(0, 1, np.arange(m) / m)[None, :, None]
    a[:, :m] = a[:, :m] * k + a[:, n:n + m] * (1 - k)
    # (The image goes round from the picture's middle; it was cut from the wall's left end.)
    return np.roll(a[:, :n], round((-WALL / 2 % wide) / wide * n), axis=1)


def boards():
    n = 1280
    ppm = n / 3.2
    y, x = np.mgrid[0:n, 0:n] / ppm
    wide, c = 0.4, np.zeros((n, n, 3), np.float32)
    base, dark = srgb('#94643a'), srgb('#4c2d17')
    bend, fine = cloudy(n, n, 3, 4, 3, True), cloudy(n, n, 4, 160, 2, True)
    for i in range(8):
        # Flat-sawn: each board from its own log, the rings crossing it as long bands and arches.
        rows = slice(round(i * wide * ppm), round((i + 1) * wide * ppm))
        yy = y[rows] - (i + 0.5 + (rng.random() - 0.5) * 0.7) * wide + 0.012 * bend[rows]
        p1, p2 = rng.random(2) * 6.28
        deep = 0.03 + 0.11 * (1 + np.sin(x[rows] * 2 * np.pi / 3.2 + p1)) + 0.02 * np.sin(x[rows] * 2 * np.pi / 3.2 * 3 + p2)
        ring = (np.hypot(yy, deep) / 0.021) % 1
        late = step(0.55, 0.85, ring) * step(1.0, 0.93, ring)
        k = np.clip(0.20 + 0.30 * late + 0.10 * ring ** 3 + 0.07 * fine[rows], 0, 1)
        c[rows] = (base + (dark - base) * k[..., None]) * (0.86 + 0.26 * rng.random())
    edge = np.abs((y / wide + 0.5) % 1 - 0.5) * wide
    c *= (1 - 0.72 * step(0.007, 0.003, edge))[..., None] * (1 + 0.10 * step(0.016, 0.008, np.abs(edge - 0.012)))[..., None]
    joint = np.full((n, n), 9.0)
    for i in range(8):
        rows = slice(round(i * wide * ppm), round((i + 1) * wide * ppm))
        joint[rows] = np.abs((x[rows] - (0.5 + 1.37 * i) % 3.2 + 1.6) % 3.2 - 1.6)
    c *= (1 - 0.7 * step(0.006, 0.0025, joint))[..., None]
    return c * (1 + 0.02 * cloudy(n, n, 200, 200, 2, True))[..., None]


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--plate', required=True)
    p.add_argument('--sheet')
    args = p.parse_args()
    os.makedirs(OUT, exist_ok=True)
    pic = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    lamp, day = (np.asarray(Image.open(os.path.join(args.plate, f'{n}.png')).convert('RGB'), np.float32) for n in ('lamp', 'room'))
    made = {'lamp': (pic((wall(lamp) + COPY) / 255), 1.0, 0.6), 'day': (pic(wall(day) / 255), 0.8, 0.5),
            'paper': (pic(paper(day) / 255), 1.0, 0.65), 'boards': (pic(boards()), 0.8, 0.5)}
    for name, (im, *sizes) in made.items():
        for suffix, s in zip(('', '@low'), sizes):
            path = os.path.join(OUT, f'{name}{suffix}.webp')
            size = (round(im.width * s), round(im.height * s))
            im.resize(size, Image.LANCZOS).save(path, quality=90 if name == 'lamp' else 84, method=6)
            print(f'{os.path.getsize(path) // 1024:5d} KB  {name}{suffix}  {size[0]}x{size[1]}')
    if args.sheet:
        s = Image.new('RGB', (3300, 1900), (60, 50, 40))
        for (im, *_), at in zip(made.values(), ((0, 0), (1650, 0), (0, 1230), (1650, 1230))):
            s.paste(im, at)
        s.save(args.sheet, quality=88)


if __name__ == '__main__':
    main()

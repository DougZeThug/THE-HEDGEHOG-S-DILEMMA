"""The pencil that runs ahead of the paint as the room grows into woods (docs/entrances.md): leafy
sprigs up from the foot of the wall, boughs down from the top of it, a trunk or two, wild flowers,
drawn as the artist's picture of it has them (references/woodland/03-wall-concept.webp): a stem in
one go, its leaves in outline, light and quick.

    python3 scripts/rooms/sprigs.py [--sheet /tmp/sprigs.jpg]

Writes public/memories/woodland/room/sprigs.webp: 6.4 m round (four times round the room) by 3.6 m
high, how much pencil there is.
"""
import argparse, math, os
import numpy as np
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public/memories/woodland/room')
WIDE, HIGH, K = 6.4, 3.6, 720   # metres, and pixels a metre while it is drawn
rng = np.random.default_rng(8)
img = Image.new('L', (round(WIDE * K), round(HIGH * K)), 0)
pen = ImageDraw.Draw(img)


def stroke(pts, dark=0.8, wide=0.004):
    """One line of a pencil: lighter where it begins and as it is lifted, its weight coming and going."""
    n = len(pts) - 1
    phase = rng.random() * 6
    for i in range(n):
        t = i / max(n - 1, 1)
        w = dark * min(1, 0.45 + 3 * t, 0.35 + 2.5 * (1 - t)) * (0.82 + 0.18 * math.sin(t * 9 + phase))
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        for off in (-WIDE, 0, WIDE):
            if -0.5 < x0 + off < WIDE + 0.5:
                pen.line([(x0 + off) * K, (HIGH - y0) * K, (x1 + off) * K, (HIGH - y1) * K], fill=round(255 * w), width=max(1, round(wide * K * (0.7 + 0.5 * w))))


def leaf(x, y, angle, long, dark):
    """A leaf in outline, in two strokes that don't quite meet, and now and then its rib."""
    broad = long * (0.19 + 0.10 * rng.random())
    c, s = math.cos(angle), math.sin(angle)
    at = lambda t, side: (x + c * t * long - s * side * broad * math.sin(math.pi * t ** 0.8), y + s * t * long + c * side * broad * math.sin(math.pi * t ** 0.8))
    for side in (1, -1):
        stop = 1 - 0.12 * rng.random()
        stroke([at(i / 9 * stop, side * (0.8 + 0.3 * rng.random() * i / 9)) for i in range(10)], dark)
    if rng.random() < 0.35:
        stroke([at(0.1 + 0.08 * i, 0.0) for i in range(8)], dark * 0.6)


def sprig(x, y, angle, long, leaves=0.055, dark=0.75, depth=0, droop=0.0):
    """A stem that bends as it goes, with a leaf now on this side and now on that, and lesser stems."""
    bend, step = rng.normal() * 0.5 - droop * math.cos(angle), 0.02
    pts, side = [(x, y)], 1
    n = int(long / step)
    for i in range(n):
        t = i / n
        angle += (bend * step / 0.5) + rng.normal() * 0.035
        x, y = x + math.cos(angle) * step, y + math.sin(angle) * step
        pts.append((x, y))
        if t > 0.18 and rng.random() < 0.40:
            side = -side
            leaf(x, y, angle + side * (0.75 + 0.35 * rng.random()), leaves * (1.15 - 0.6 * t) * (0.75 + 0.5 * rng.random()), dark * 0.9)
        if depth < 2 and 0.15 < t < 0.8 and rng.random() < 0.075:
            side = -side
            sprig(x, y, angle + side * (0.45 + 0.35 * rng.random()), long * (0.55 - 0.3 * t), leaves * 0.85, dark * 0.9, depth + 1, droop)
    leaf(x, y, angle, leaves * 0.8, dark)
    stroke(pts, dark, 0.0045 - 0.0008 * depth)


def flower(x, high):
    """One of the clearing's flowers: a stem, eight petals, the eye."""
    lean = rng.normal() * 0.12
    stroke([(x + lean * (i / 12) ** 2, high * i / 12) for i in range(13)], 0.7)
    cx, cy, r = x + lean, high, 0.045 + 0.02 * rng.random()
    turn = rng.random()
    for k in range(8):
        leaf(cx + 0.010 * math.cos(turn + k * math.pi / 4), cy + 0.007 * math.sin(turn + k * math.pi / 4), turn + k * math.pi / 4, r * (0.8 + 0.2 * abs(math.cos(turn + k * math.pi / 4))), 0.75)
    for side in (1, -1):
        if rng.random() < 0.7:
            leaf(x + lean * 0.2, high * 0.45, math.pi / 2 + side * 0.7, 0.10, 0.6)


def trunk(x, wide, lean):
    """A tree's two sides, down past the foot of the wall, and some of its bark."""
    for side in (-1, 1):
        for again in range(2):
            j = rng.random() * 9
            stroke([(x + lean * y / HIGH + side * wide * (0.5 + 0.55 * math.exp(-y / 0.35)) + 0.018 * math.sin(y * 3.1 + j) + 0.008 * math.sin(y * 9.7 + j) + again * 0.008, y) for y in np.arange(-0.02, 3.62, 0.03)], 0.8 - 0.35 * again, 0.0055)
    for _ in range(34):
        y, o = rng.random() * 3.3, (rng.random() - 0.5) * wide * 0.8
        stroke([(x + lean * t / HIGH + o + 0.012 * math.sin(t * 7 + o * 40), t) for t in np.arange(y, y + 0.12 + 0.3 * rng.random(), 0.02)], 0.42)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--sheet')
    args = p.parse_args()
    trunk(1.35, 0.30, 0.25)
    trunk(4.75, 0.20, -0.18)
    trunk(5.6, 0.13, 0.10)
    # Up from the foot of the wall: bushes, then what is among them.
    for _ in range(17):
        x, tall = rng.random() * WIDE, 0.45 + 0.75 * rng.random()
        for _ in range(3 + int(rng.random() * 4)):
            sprig(x + rng.normal() * 0.05, -0.02, math.pi / 2 + rng.normal() * 0.42, tall * (0.6 + 0.5 * rng.random()), 0.050 + 0.02 * rng.random())
    for _ in range(260):
        x, tall, lean = rng.random() * WIDE, 0.10 + 0.32 * rng.random() ** 2, rng.normal() * 0.10
        stroke([(x + lean * (i / 8) ** 2, tall * i / 8) for i in range(9)], 0.62, 0.0035)
    for _ in range(13):
        flower(rng.random() * WIDE, 0.22 + 0.42 * rng.random())
    # Down from the top: boughs, their leaves larger, hanging a little.
    for _ in range(15):
        x, way = rng.random() * WIDE, 1 if rng.random() < 0.5 else -1
        sprig(x, HIGH + 0.03, -math.pi / 2 + way * (0.35 + 0.7 * rng.random()), 0.8 + 0.8 * rng.random(), 0.085 + 0.02 * rng.random(), 0.8, 0, 0.5)
    # And between, a few begun by themselves.
    for _ in range(9):
        sprig(rng.random() * WIDE, 1.2 + 1.1 * rng.random(), rng.normal() * 0.6 + (0 if rng.random() < 0.5 else math.pi), 0.45 + 0.35 * rng.random(), 0.055, 0.6, 1)
    a = np.asarray(img, np.float32) / 255
    grain = np.asarray(Image.fromarray((rng.random((a.shape[0] // 2, a.shape[1] // 2)) * 255).astype(np.uint8)).resize(img.size, Image.BILINEAR), np.float32) / 255
    out = Image.fromarray((np.clip(a * (0.55 + 0.9 * grain), 0, 1) * 255).astype(np.uint8))
    os.makedirs(OUT, exist_ok=True)
    for suffix, size in (('', (2048, 1152)), ('@low', (1024, 576))):
        path = os.path.join(OUT, f'sprigs{suffix}.webp')
        small = np.asarray(out.resize(size, Image.LANCZOS), np.float32)
        Image.fromarray(np.clip(small * 1.25, 0, 255).astype(np.uint8)).convert('RGB').save(path, quality=84, method=6)
        print(f'{os.path.getsize(path) // 1024:5d} KB  sprigs{suffix}  {size[0]}x{size[1]}')
    if args.sheet:
        Image.eval(out.resize((2048, 1152), Image.LANCZOS), lambda v: 235 - int(v * 0.75)).save(args.sheet)


if __name__ == '__main__':
    main()

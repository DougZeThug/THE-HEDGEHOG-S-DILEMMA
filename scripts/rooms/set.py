"""The miniature set the room becomes for "Almost" (docs/entrances.md), five times the size it was
built (scripts/almost/kitchen.py): its wallpaper with the raw edge it was cut to, its boards, and the
half of its night window that the film's frame leaves out.

    python3 scripts/rooms/set.py [--sheet /tmp/set.jpg]

Writes public/memories/almost/room/:
    paper    the wallpaper, 3.52 m round and 2.8 m high, that goes round; A 0 over its raw top edge
    boards   the floor, 3.2 m each way, that goes round both ways
    window   the film's own window, turned over, to stand beside it: RGBA, 0.41 m by 0.72 m
"""
import argparse, os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public/memories/almost/room')
FILM = os.path.join(ROOT, 'public/memories/almost/film/film.mp4')
PPM = 400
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


def wallpaper():
    w, h = round(3.52 * PPM), round(2.8 * PPM)
    x = np.arange(w)[None] / PPM + 0.004 * field(w, h, 8, 6)
    y = np.arange(h)[::-1, None] / PPM
    # (kitchen.py's wallpaper(): the stripes 0.022 m apart there, the strips of it 0.088.)
    f = (x / 0.11) % 1
    soft = lambda a, b: step(a - 0.012, a + 0.012, f) * step(b + 0.012, b - 0.012, f)
    paper, stripe = srgb('#b9aa88'), srgb('#8e9278')
    c = np.ones((h, w, 1)) * paper
    over = lambda c, m, k: c + (k - c) * m[..., None]
    c = over(c, soft(0.62, 0.86) * 0.62, stripe)
    c = over(c, (soft(0.27, 0.295) + soft(0.33, 0.355)) * 0.5, stripe * 0.85)
    c = over(c, np.clip(0.18 + 0.16 * cloudy(w, h, 5, 4), 0, 0.6), srgb('#a8946a'))
    c = over(c, np.clip(0.10 * cloudy(w, h, 3, 2) + 0.02, 0, 0.3), srgb('#7a6a48'))
    seam = np.abs(((x + 0.155) / 0.44) % 1 - 0.5) * 0.44
    c = over(c, step(0.0035, 0.0015, seam) * 0.45, srgb('#6f6146'))
    c = over(c, step(0.008, 0.004, np.abs(seam - 0.006)) * 0.12, srgb('#e6dcc2'))
    # Its fibre, as large as it is at this size: a miniature's paper is coarse.
    fibre = cloudy(w, h, 220, 60, 2) * 0.016 + cloudy(w, h, 90, 180, 2) * 0.014
    c = c * (1 + fibre[..., None])
    # Cut by hand at the top, with a thickness to it; darker toward the floor.
    top = 2.5 + 0.02 * (field(w, h, 5, 1)[:1] - 0.5) + 0.012 * (field(w, h, 40, 1)[:1] - 0.5)
    a = step(-0.003, 0.003, top - y)
    c = over(c, step(0.020, 0.012, np.abs(top - y - 0.004)) * 0.75, srgb('#d8ccb0'))
    c = over(c, step(0.026, 0.018, np.abs(top - y - 0.022)) * 0.30, srgb('#5a4d36'))
    c = c * (0.84 + 0.16 * step(0.0, 0.7, y))[..., None]
    return np.dstack([c, a * np.ones((h, w))])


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


def window():
    with tempfile.TemporaryDirectory() as tmp:
        p = os.path.join(tmp, 'f.png')
        subprocess.run(['ffmpeg', '-v', 'error', '-ss', '1', '-i', FILM, '-frames:v', '1', p], check=True)
        f = Image.open(p).convert('RGB')
    # (In the film's 1280 × 1440: its outer side is cut off by the frame's left edge.)
    x1, y0, y1 = 328, 82, 612
    m = Image.new('L', f.size, 0)
    ImageDraw.Draw(m).polygon([(0, 98), (268, 98), (290, 572), (320, 574), (322, 598), (0, 610)], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(1.6))
    im = Image.merge('RGBA', (*f.split(), m)).crop((0, y0, x1, y1))
    return im.transpose(Image.FLIP_LEFT_RIGHT)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--sheet')
    args = p.parse_args()
    os.makedirs(OUT, exist_ok=True)
    pic = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    made = {'paper': (pic(wallpaper()), 1.0, 0.65), 'boards': (pic(boards()), 0.8, 0.5), 'window': (window(), 1.0, 0.6)}
    for name, (im, *sizes) in made.items():
        for suffix, s in zip(('', '@low'), sizes):
            path = os.path.join(OUT, f'{name}{suffix}.webp')
            size = (round(im.width * s), round(im.height * s))
            im.resize(size, Image.LANCZOS).save(path, quality=84, method=6)
            print(f'{os.path.getsize(path) // 1024:5d} KB  {name}{suffix}  {size[0]}x{size[1]}')
    if args.sheet:
        s = Image.new('RGB', (2700, 1300), (60, 50, 40))
        for (im, *_), at in zip(made.values(), ((0, 0), (1410, 0), (1500, 700))):
            s.paste(im.convert('RGB'), at, im.getchannel('A') if im.mode == 'RGBA' else None)
        s.save(args.sheet, quality=88)


if __name__ == '__main__':
    main()

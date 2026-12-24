"""The inside of the car the room becomes (docs/entrances.md), in The Drive Home's own look: flat
shapes of a few night blues with a wavering ink line (scripts/the-drive-home/looks.py), and beyond
the windows the town's lights, cut out of the film's own frames.

    python3 scripts/rooms/car.py [--sheet /tmp/car.jpg]

Writes public/memories/drive/room/:
    car      one side of it, the other its mirror: from the picture's middle out along its wall and
             round, 9.2 m by 3.6 m; then, from 6.6 m, half of the back window. RGB, and A the glass (1)
    lights   what is out there, 6 m by 1.5 m, that goes round: R lamps, G what they light, B the land
"""
import argparse, os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public/memories/drive/room')
FILM = os.path.join(ROOT, 'public/memories/drive/film/film.mp4')
PPM, SS = 240, 2
W, H = 9.2, 3.6
hexrgb = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
# (looks.py's MOON and ROAD: its ground, its cloth, its ink.)
BLACK, DEEP, NIGHT, BLUE, SKY, PALE, INK = map(hexrgb, ('#04060b', '#080e19', '#0f1828', '#1b2a42', '#22385a', '#45607e', '#010103'))
rng = np.random.default_rng(9)


def curve(pts, closed=True, step=0.03, shake=0.006):
    """A drawn line round these corners (each cut and cut again until it is round), as a hand that traces it wavers."""
    p = np.array(pts, float)
    for _ in range(4):
        q = np.roll(p, -1, 0) if closed else p[1:]
        a = p if closed else p[:-1]
        cut = np.stack([a * 0.75 + q * 0.25, a * 0.25 + q * 0.75], 1).reshape(-1, 2)
        p = cut if closed else np.vstack([p[:1], cut, p[-1:]])
    if closed:
        p = np.vstack([p, p[:1]])
    long = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    s = np.arange(0, long[-1], step)
    q = np.stack([np.interp(s, long, p[:, k]) for k in (0, 1)], 1)
    w = sum(np.sin(s[:, None] * f + rng.random(2) * 6.28) * a for f, a in ((2.3, 1.0), (5.1, 0.6), (11.0, 0.3)))
    return q + w * shake


def rounded(x0, y0, x1, y1, r, lean=(0, 0)):
    """A window's shape: corners rounded by `r`, its two ends leaning by `lean` at the top."""
    a, b = x0 + lean[0], x1 + lean[1]
    return [(x0, y0 + r), (x0, y0), (x0 + r, y0), (x1 - r, y0), (x1, y0), (x1, y0 + r), (b, y1 - r), (b, y1), (b - r, y1), (a + r, y1), (a, y1), (a, y1 - r)]


def car():
    k = PPM * SS
    size = (round(W * k), round(H * k))
    im, glass = Image.new('RGB', size, BLACK), Image.new('L', size, 0)
    d, g = ImageDraw.Draw(im), ImageDraw.Draw(glass)
    at = lambda q: [(x * k, (H - y) * k) for x, y in q]
    ink = lambda q, w=0.012, c=INK, closed=True: d.line(at(np.vstack([q, q[:1]]) if closed else q), fill=c, width=max(1, round(w * k)), joint='curve')

    def shape(pts, colour, line=0.013, **kw):
        q = curve(pts, **kw)
        d.polygon(at(q), fill=colour)
        if line:
            ink(q, line)
        return q

    # The lining above the windows, and the door and the panel under them. (Before the picture they
    # come in front of it: the windscreen's edge, which the shader cuts out of them. Everything the
    # film's frame cut off, an arm, a window, goes behind something.)
    shape([(-0.4, 3.12), (1.2, 3.12), (1.42, 3.0), (1.5, 1.3), (1.86, 1.3), (1.9, 2.94), (2.4, 2.98), (4.6, 2.98), (6.6, 2.9), (9.6, 2.92), (9.6, 4), (-0.4, 4)], DEEP)
    shape([(1.7, 1.26), (3.4, 1.24), (6.5, 1.25), (9.6, 1.2), (9.6, -0.4), (-0.4, -0.4), (-0.4, 1.0)], DEEP)
    # Under the picture, the dash: a rounded shelf with the night along its edge.
    shape([(-0.5, 1.78), (1.3, 1.78), (1.86, 1.72), (2.0, 1.34), (1.78, 0.98), (0.7, 0.9), (-0.5, 0.9)], NIGHT)
    ink(curve([(-0.5, 1.505), (1.1, 1.51), (1.62, 1.46), (1.82, 1.26)], closed=False), 0.02, PALE, False)
    shape([(0.24, 1.34), (0.52, 1.35), (0.66, 1.21), (0.52, 1.06), (0.24, 1.06), (0.12, 1.20)], BLACK)
    for y in (1.12, 1.17, 1.22, 1.27):
        ink(curve([(0.22, y), (0.57, y + 0.004)], closed=False), 0.016, BLUE, False)
    # The door: its panel, a rail along it, the handle, the winder.
    shape([(2.02, 1.1), (4.5, 1.09), (4.62, 0.9), (4.6, 0.3), (4.4, 0.16), (2.2, 0.16), (2.0, 0.34)], NIGHT)
    shape([(2.24, 0.94), (4.36, 0.93), (4.4, 0.8), (4.34, 0.7), (2.3, 0.71), (2.2, 0.8)], BLUE, 0.01)
    ink(curve([(2.3, 0.9), (4.3, 0.895)], closed=False), 0.018, PALE, False)
    shape([(3.0, 0.62), (3.36, 0.63), (3.4, 0.58), (3.36, 0.545), (3.02, 0.54), (2.96, 0.58)], PALE, 0.012)
    shape([(3.84, 0.56), (3.93, 0.53), (3.93, 0.45), (3.84, 0.42), (3.76, 0.47)], PALE, 0.012)
    ink(curve([(3.85, 0.48), (3.98, 0.36), (4.1, 0.24)], closed=False), 0.03, PALE, False)
    shape([(4.08, 0.27), (4.15, 0.25), (4.15, 0.19), (4.08, 0.18), (4.05, 0.22)], BLUE, 0.01)
    shape([(4.95, 1.08), (6.3, 1.07), (6.42, 0.9), (6.38, 0.3), (6.2, 0.18), (5.05, 0.17), (4.92, 0.4)], NIGHT)
    ink(curve([(5.05, 0.88), (6.25, 0.875)], closed=False), 0.018, PALE, False)
    # The back shelf, and the seat's top with it.
    shape([(6.62, 1.3), (8.0, 1.34), (9.6, 1.35), (9.6, 1.05), (8.0, 1.04), (6.66, 1.0)], NIGHT)
    # The glass: the big side window with its little one in front, the one behind it, the back one.
    for pts, sheen in ((rounded(1.94, 1.38, 2.42, 2.78, 0.12, (0.16, 0.0)), None),
                       (rounded(2.54, 1.36, 4.62, 2.84, 0.2, (0.0, -0.06)), [(2.62, 2.0), (3.1, 2.72), (3.5, 2.8), (3.06, 2.2), (2.7, 1.62)]),
                       (rounded(4.96, 1.4, 6.34, 2.76, 0.26, (0.0, -0.34)), [(5.02, 2.1), (5.3, 2.62), (5.62, 2.7), (5.3, 2.2), (5.06, 1.8)]),
                       ([(7.02, 1.62), (7.2, 1.46), (8.2, 1.44), (9.9, 1.46), (9.9, 2.62), (8.2, 2.62), (7.4, 2.52), (7.12, 2.2)], [(7.4, 1.9), (7.7, 2.44), (8.05, 2.5), (7.75, 1.98), (7.5, 1.62)])):
        q = curve(pts)
        d.polygon(at(q), fill=BLUE)
        g.polygon(at(q), fill=235)
        if sheen:
            # (A paler piece where the glass has the sky in it, as the film's windows have.)
            s = curve(sheen)
            d.polygon(at(s), fill=SKY)
            g.polygon(at(s), fill=165)
        ink(q, 0.026, BLACK)
        ink(curve(pts, shake=0.009), 0.009, INK)
        inner = np.array(pts)
        inner = inner + (inner.mean(0) - inner) * 0.02
        ink(curve(inner)[: len(q) // 3], 0.008, NIGHT, False)
    im, glass = (a.resize((round(W * PPM), round(H * PPM)), Image.LANCZOS) for a in (im, glass))
    a = np.asarray(im, np.float32)
    # The paper the film is on: a slow mottle in its flats.
    grain = np.asarray(Image.fromarray((rng.random((H_ := im.height // 9, W_ := im.width // 9)) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255
    a = a * (0.86 + 0.28 * grain[..., None])
    return Image.fromarray(np.dstack([a, np.asarray(glass, np.float32)]).clip(0, 255).astype(np.uint8), 'RGBA')


def frame(t):
    with tempfile.TemporaryDirectory() as tmp:
        p = os.path.join(tmp, 'f.png')
        subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t), '-i', FILM, '-frames:v', '1', p], check=True)
        return np.asarray(Image.open(p).convert('RGB'), np.float32)


def lights():
    w, h = 6 * PPM, round(1.5 * PPM)
    lamp, lit = np.zeros((h, w)), np.zeros((h, w))
    # The town behind the boy's head, from three moments of it, bigger and smaller.
    # (x0, y0, x1, y1 in the film's frame, nothing of either of them in it.)
    pieces = []
    for t, box in ((36.0, (150, 0, 1160, 320)), (37.5, (200, 0, 1220, 270)), (36.7, (150, 0, 1160, 320))):
        f = frame(t)[box[1]:box[3], box[0]:box[2]]
        r, gg, b = f[..., 0], f[..., 1], f[..., 2]
        m = np.clip((r - b - 45) / 40, 0, 1) * np.clip((r - 110) / 40, 0, 1)
        dim = np.clip((r - b - 6) / 14, 0, 1) * np.clip((r - 38) / 18, 0, 1) * (1 - m)
        pieces.append((m, dim))
    for i, (x, y, scale, flip) in enumerate(((0.1, 0.62, 0.34, 0), (2.15, 0.70, 0.27, 1), (3.95, 0.56, 0.37, 0), (1.3, 0.80, 0.17, 0), (3.25, 0.83, 0.15, 1), (5.35, 0.82, 0.17, 1))):
        for src, dst in zip(pieces[i % 3], (lamp, lit)):
            a = Image.fromarray((src * 255).astype(np.uint8))
            a = np.asarray(a.resize((round(a.width * scale), round(a.height * scale)), Image.LANCZOS), np.float32) / 255
            a = a[:, ::-1] if flip else a
            yy, xx = np.arange(a.shape[0]) + round(y * h) - a.shape[0] // 2, (np.arange(a.shape[1]) + round(x * PPM)) % w
            ok = (yy >= 0) & (yy < h)
            dst[np.ix_(yy[ok], xx)] = np.maximum(dst[np.ix_(yy[ok], xx)], a[ok])
    # The land under it: hills cut flat.
    x = np.arange(w) / w * 2 * np.pi
    line = 0.66 + 0.05 * np.sin(x * 2 + 1) + 0.03 * np.sin(x * 5 + 2) + 0.012 * np.sin(x * 13)
    land = (np.arange(h)[:, None] / h > line[None]).astype(np.float32)
    land = np.asarray(Image.fromarray((land * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255
    return Image.fromarray((np.dstack([lamp, lit, land]) * 255).clip(0, 255).astype(np.uint8))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--sheet')
    args = p.parse_args()
    os.makedirs(OUT, exist_ok=True)
    made = {'car': car(), 'lights': lights()}
    for name, im in made.items():
        for suffix, s in (('', 1.0 if name == 'car' else 0.72), ('@low', 0.6 if name == 'car' else 0.5)):
            path = os.path.join(OUT, f'{name}{suffix}.webp')
            size = (round(im.width * s), round(im.height * s))
            im.resize(size, Image.LANCZOS).save(path, quality=86, method=6, exact=True)
            print(f'{os.path.getsize(path) // 1024:5d} KB  {name}{suffix}  {size[0]}x{size[1]}')
    if args.sheet:
        a = made['car']
        s = Image.new('RGB', (a.width, a.height + made['lights'].height))
        s.paste(Image.fromarray((np.asarray(a.convert('RGB'), np.float32) * 2).clip(0, 255).astype(np.uint8)), (0, 0))
        s.paste(made['lights'], (0, a.height))
        s.save(args.sheet, quality=88)


if __name__ == '__main__':
    main()

"""The woods the room becomes (docs/entrances.md), made of the clearing's own painting.

    python3 scripts/rooms/woods.py [--sheet /tmp/woods.jpg]

Nothing is painted here. The memory's plate (references/woodland/04-day.webp, and the same place at
dusk) is carried on past its edges by quilting: strips and patches of the same painting, each cut into
the last along the line where the two differ least (Efros and Freeman, 2001). One map of where every
pixel came from makes the day, the dusk and the depth alike, so they lie on each other exactly.

Writes public/memories/woodland/room/:
    day, dusk    the four walls, 12 m round and 3.9 m high, the picture's own place in the middle
    marks        R its pencil, G when each dab of paint is laid (0..1), B how near it is (0 the sky)
    leaves       the canopy, 3 m square and tileable: RGB, and A where there is a leaf and not sky
    grass        the clearing's grass as a cut-out, 3 m long and 0.75 m high: with its yellow flowers, and under it without
"""
import argparse, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public/memories/woodland/room')
REF = os.path.join(ROOT, 'references/woodland')
PPM = 256                      # pixels a metre
TALL = 3.9                     # high enough for a picture nearly anywhere on a 3.6 m wall
W, H = 12 * PPM, round(TALL * PPM)
CLOSE = 1.7                    # how much larger the grass is where it comes down to the floor
PIC = (3.2, 1.801)             # the picture on its wall (m)
MID = 2.65                     # how high its middle is in here (m)
rng = np.random.default_rng(11)


def load(name, size):
    return np.asarray(Image.open(os.path.join(REF, name)).convert('RGB').resize(size, Image.LANCZOS), np.float32) / 255


def seam(cost):
    """The cheapest way down through `cost`, top to bottom: its column in each row."""
    c = cost.copy()
    for y in range(1, len(c)):
        up = np.pad(c[y - 1], 1, constant_values=np.inf)
        c[y] += np.minimum(np.minimum(up[:-2], up[1:-1]), up[2:])
    x = np.empty(len(c), int)
    x[-1] = c[-1].argmin()
    for y in range(len(c) - 2, -1, -1):
        lo = max(0, x[y + 1] - 1)
        x[y] = lo + c[y, lo:x[y + 1] + 2].argmin()
    return x


def keep_left(cost):
    """True where the old one stays (left of the cut)."""
    return np.arange(cost.shape[1])[None] < seam(cost)[:, None]


class Quilt:
    """A canvas that knows, for every pixel, where in the source it came from."""

    def __init__(self, src, w, h):
        self.src, self.w, self.h = src, w, h
        self.at = np.full((h, w, 2), -1, np.int32)

    def colour(self, at):
        return self.src[at[..., 0], at[..., 1]]

    def strip(self, x, y0, at, lap):
        """Lay a strip of the source at column `x` (wrapping), over the last `lap` columns of what is there."""
        h, w = at.shape[:2]
        cols = np.arange(x, x + w) % self.w
        old = self.at[y0:y0 + h, cols]
        new = at.copy()
        had = old[:, :, 0].min(0) >= 0
        for a, b, flip in ((0, lap, False), (w - lap, w, True)):
            if not had[a:b].all():
                continue
            cost = ((self.colour(old[:, a:b]) - self.colour(at[:, a:b])) ** 2).sum(-1)
            k = keep_left(cost[:, ::-1])[:, ::-1] if flip else keep_left(cost)
            new[:, a:b] = np.where(k[..., None], old[:, a:b], at[:, a:b])
        self.at[y0:y0 + h, cols] = new

    def patches(self, ys, size, lap, pick, tries=260, slack=0.12, round_=False, again=0.0):
        """Fill rows of patches (their tops at `ys`) from `pick`'s ranges, each cut into whatever is already round it.
        `round_`: its top goes on from its foot (a tile). `again`: how much it minds what it has used near by."""
        used = []
        edge = np.isin(np.arange(size), np.r_[np.arange(lap), np.arange(size - lap, size)])
        inner = ~(edge[None] | edge[:, None])
        for y in ys:
            for x in range(0, self.w, size - lap):
                rows, cols = np.arange(y, y + size), np.arange(x, x + size) % self.w
                on = np.ones(size, bool) if round_ else (rows >= 0) & (rows < self.h)
                rows = rows % self.h
                old = self.at[np.ix_(rows, cols)]
                had = (old[..., 0] >= 0) & on[:, None]
                if had[on].all():
                    continue
                oldc = self.colour(np.maximum(old, 0))
                found, cost, where = [], [], []
                for _ in range(tries):
                    ax0, ax1, ay0, ay1 = pick[rng.integers(len(pick))]
                    sy, sx = rng.integers(ay0, ay1 - size + 1), rng.integers(ax0, ax1 - size + 1)
                    yy, xx = np.mgrid[sy:sy + size, sx:sx + size]
                    at = np.dstack([yy, xx if rng.random() < 0.5 else xx[:, ::-1]])
                    d = ((self.colour(at) - oldc) ** 2).sum(-1)
                    found.append((at, d))
                    where.append((sy, sx))
                    cost.append(d[had].mean() if had.any() else 0)
                    if again:
                        cost[-1] += again * sum(np.exp(-((sy - a) ** 2 + (sx - b) ** 2) / (0.5 * size) ** 2 - np.hypot(y - v, x - u) / (5 * size)) for a, b, v, u in used)
                cost = np.array(cost)
                chosen = rng.choice(np.flatnonzero(cost <= cost.min() * (1 + slack) + 1e-6))
                at, d = found[chosen]
                used.append((*where[chosen], y, x))
                # Cut in from each side that has something: the old stays only as far as the cut.
                stays = np.zeros_like(had)
                for turn in range(4):
                    hh, dd = np.rot90(had, turn), np.rot90(d, turn)
                    if hh[np.rot90(np.broadcast_to(on[:, None], had.shape), turn)[:, 0], :lap].all():
                        k = np.zeros_like(hh)
                        k[:, :lap] = keep_left(dd[:, :lap])
                        stays |= np.rot90(k, -turn)
                put = np.where((had & (stays | inner))[..., None], old, at)
                self.at[np.ix_(rows[on], cols)] = put[on]


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def nearness(day, w, h):
    """How near each part of the plate is (0 the sky, 1 the grass at the visitor's feet), drawn over it by hand."""
    k = w / 1672
    im = Image.new('L', (w, h), 90)
    d = ImageDraw.Draw(im)
    pts = lambda p: [(x * k, y * k) for x, y in p]
    d.polygon(pts([(780, 0), (1130, 0), (1200, 120), (1120, 200), (880, 210), (800, 130)]), fill=0)
    d.polygon(pts([(860, 170), (1120, 130), (1120, 330), (1000, 380), (880, 260)]), fill=40)
    for y in range(430, 941, 4):
        d.rectangle([0, y * k, w, (y + 4) * k], fill=int(110 + 145 * (y - 430) / 511))
    d.polygon(pts([(1190, 390), (1290, 380), (1672, 430), (1672, 560), (1300, 500), (1180, 450)]), fill=200)
    d.polygon(pts([(1245, 0), (1295, 0), (1350, 340), (1290, 340)]), fill=175)
    d.polygon(pts([(1575, 0), (1620, 0), (1640, 280), (1590, 280)]), fill=165)
    d.polygon(pts([(190, 0), (500, 0), (440, 130), (380, 560), (200, 520), (0, 420), (0, 370), (140, 270)]), fill=240)
    near = np.asarray(im, np.float32) / 255
    lum = day.mean(-1)
    y, x = np.mgrid[0:h, 0:w] / k
    # The leaves that hang over the top of the picture, dark against the sky.
    hang = smooth(0.42, 0.3, lum) * smooth(190, 150, y) * smooth(300, 420, x) * smooth(980, 800, x)
    return np.clip(np.maximum(blur(near, 2), 0.95 * hang), 0, 1)


def pencil(lum):
    """The painting's lines as a soft pencil finds them: darker sides of its edges, broken, lighter where it is busy."""
    a, b = blur(lum, 0.9), blur(lum, 2.2)
    line = smooth(0.012, 0.075, b - a)
    skip = blur(rng.random(lum.shape), 1.4)
    skip = (skip - skip.mean()) / skip.std()
    busy = blur(line, 14)
    return line * smooth(-0.9, 0.5, skip) * np.clip(1.25 - 1.5 * busy, 0.35, 1)


def dabs(rgb, size=11):
    """Dabs of paint: cells round scattered points, pulled to the painting's own shapes. One number each."""
    h, w = rgb.shape[:2]
    gy, gx = h // size, w // size
    cy = (np.arange(gy)[:, None] + rng.random((gy, gx))) * size
    cx = (np.arange(gx)[None] + rng.random((gy, gx))) * size
    cc = rgb[cy.astype(int).clip(0, h - 1), cx.astype(int).clip(0, w - 1)]
    val = rng.random((gy, gx))
    yy, xx = np.mgrid[0:h, 0:w]
    best, out = np.full((h, w), np.inf), np.zeros((h, w), np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            j, i = np.clip(yy // size + dy, 0, gy - 1), (xx // size + dx) % gx
            ddx = np.abs(xx - cx[j, i])
            ddx = np.minimum(ddx, w - ddx)
            d = ((yy - cy[j, i]) ** 2 + ddx ** 2) / size ** 2 + 14 * ((rgb - cc[j, i]) ** 2).sum(-1)
            m = d < best
            best[m], out[m] = d[m], val[j, i][m]
    return out


def save(a, name, sizes, quality=86):
    os.makedirs(OUT, exist_ok=True)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    for suffix, size in sizes.items():
        p = os.path.join(OUT, f'{name}{suffix}.webp')
        (im if im.size == size else im.resize(size, Image.LANCZOS)).save(p, quality=quality, method=6)
        print(f'{os.path.getsize(p) // 1024:5d} KB  {name}{suffix}  {size[0]}x{size[1]}')


def walls():
    w, h = round(PIC[0] * PPM), round(PIC[1] * PPM)
    day, dusk = load('04-day.webp', (w, h)), load('01-dusk.webp', (w, h))
    near = nearness(day, w, h)
    # (And the same painting closer to, under it, for the grass that is nearer than the picture's.)
    big = (round(w * CLOSE), round(h * CLOSE))
    under = lambda a, b: np.concatenate([np.pad(a, ((0, 0), (0, big[0] - w)) + ((0, 0),) * (a.ndim - 2)), b])
    closer = load('04-day.webp', big)
    day, dusk, near = under(day, closer), under(dusk, load('01-dusk.webp', big)), under(near, nearness(closer, *big))
    q = Quilt(day, W, H)
    top, left = round((TALL - MID - PIC[1] / 2) * PPM), (W - w) // 2
    whole = np.dstack(np.mgrid[0:h, 0:w])
    q.at[top:top + h, left:left + w] = whole
    k = w / 1672
    # Strips of the trees, out from both sides of the picture until they meet behind the visitor. Not
    # the sky's gap: the clearing has one, and it is the picture's.
    ranges = [(0, 470), (330, 860), (1130, 1672), (380, 800), (1180, 1672)]
    lap = 56
    used = [(w, left + w), (w - 90, left + w), (0, left), (90, left)]
    for side in (1, -1):
        x = left + w if side > 0 else left
        while (x < W - lap if side > 0 else x > lap):
            best, cost = None, np.inf
            for _ in range(420):
                sw = int(rng.integers(150, 250))
                a, b = ranges[rng.integers(len(ranges))]
                sx = int(rng.integers(int(a * k), max(int(a * k) + 1, int(b * k) - sw)))
                at = whole[:, sx:sx + sw][:, ::rng.choice([1, -1])]
                x0 = x - lap if side > 0 else x + lap - sw
                old = q.at[top:top + h, np.arange(x0, x0 + lap) % W] if side > 0 else q.at[top:top + h, np.arange(x0 + sw - lap, x0 + sw) % W]
                new = at[:, :lap] if side > 0 else at[:, -lap:]
                # (Some way from any of it already near here: the same trunk twice is wallpaper.)
                mid = sx + sw / 2
                again = sum(np.exp(-((mid - m) / 70) ** 2) * np.exp(-abs(x - at_) / 900) for m, at_ in used)
                c = ((q.colour(np.maximum(old, 0)) - day[new[..., 0], new[..., 1]]) ** 2).sum(-1).mean() + 0.05 * again
                if c < cost:
                    best, cost = (x0, at, sw, mid), c
            x0, at, sw, mid = best
            if side > 0:
                sw = min(sw, W - x0)
                q.strip(x0, top, at[:, :sw], lap)
            else:
                cut = max(0, -x0)
                q.strip(x0 + cut, top, at[:, cut:], lap)
            used.append((mid, x))
            x = x + (sw - lap) if side > 0 else x - (sw - lap)
    # Where the two ways round meet.
    x0 = W - 110
    at = whole[:, 60:60 + 220]
    q.strip(x0, top, at, lap)
    # Leaves over it, up to the ceiling, and the grass under it, down to the floor.
    leaves = [(0, round(860 * k), 0, round(330 * k)), (round(1130 * k), w, 0, round(330 * k))]
    size = 112
    q.patches(range(top + 36 - size, -size, 36 - size), size, 36, leaves)
    # (Not its mossy stones: laid in rows, they were a hem. And few of its flowers.)
    size, lap, c = 176, 52, CLOSE * k
    plain = (round(900 * c), round(1600 * c), h + round(545 * c), h + round(860 * c))
    flowers = (round(330 * c), round(1000 * c), h + round(600 * c), h + big[1])
    q.patches(range(top + h - lap, H, size - lap), size, lap, [plain, plain, plain, flowers], tries=300, slack=0.05, again=0.012)
    q.at = np.maximum(q.at, 0)
    return q, day, dusk, near


def canopy(day):
    """A ceiling of its leaves, tileable: the boughs that hang into the picture's sky, cut out and laid
    over each other every way round, the lit ones far up and the dark ones near."""
    n = 3 * PPM * 2
    sky = np.array([0.99, 0.93, 0.80])
    out, cover = np.tile(sky, (n, n, 1)).astype(np.float32), np.zeros((n, n), np.float32)
    lum, blue = day.mean(-1), day[..., 2] - day[..., 1]
    # (Where they hang against the sky, and are told from it by being darker, or by being gold and not blue.)
    boughs = [((560, 0, 940, 165), smooth(0.46, 0.34, lum)), ((1040, 0, 1255, 118), np.maximum(smooth(0.5, 0.4, lum), smooth(-0.13, -0.24, blue))),
              ((480, 20, 760, 170), smooth(0.44, 0.34, lum))]
    cut = []
    for (x0, y0, x1, y1), m in boughs:
        rgba = np.dstack([day, m])[y0:y1, x0:x1]
        yy, xx = np.mgrid[-1:1:(y1 - y0) * 1j, -1:1:(x1 - x0) * 1j]
        rgba[..., 3] *= smooth(1.0, 0.8, np.hypot(xx, yy))
        cut.append(Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA'))
    for layer, (count, scale, tone) in enumerate(((150, 0.9, (1.5, 1.42, 1.0)), (150, 1.15, (1.05, 1.08, 0.85)), (95, 1.5, (0.72, 0.8, 0.72)))):
        for _ in range(count):
            im = cut[rng.integers(len(cut))]
            k = scale * (0.75 + 0.5 * rng.random())
            im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).rotate(rng.random() * 360, Image.BICUBIC, expand=True)
            c = np.asarray(im, np.float32) / 255
            y, x = rng.integers(0, n, 2)
            # (Fewer over two or three places, where the light comes down.)
            if np.cos(2 * np.pi * x / n + 0.6) + np.cos(2 * np.pi * y / n - 0.9) + 0.6 * np.cos(4 * np.pi * (x + y) / n) > 1.25:
                continue
            g = np.ix_(np.arange(y, y + c.shape[0]) % n, np.arange(x, x + c.shape[1]) % n)
            m = c[..., 3:]
            out[g] = out[g] * (1 - m) + c[..., :3] * np.array(tone) * m
            cover[g] = np.maximum(cover[g], m[..., 0])
    small = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((n // 2, n // 2), Image.LANCZOS), np.float32) / 255
    return small(out), small(cover)


def grass(day_hi, dusk_hi, flowers):
    """The clearing's grass as a cut-out: blades with scissors round them, and its yellow flowers over them, in a few clumps."""
    ppm = 512
    n, hh = 3 * ppm, round(0.75 * ppm)
    scale = 2                    # drawn at twice the size, for its edges
    mask = Image.new('L', (n * scale, hh * scale), 0)
    d = ImageDraw.Draw(mask)
    for i in range(1150 if flowers else 900):
        x = rng.random() * n * scale
        tall = hh * scale * (0.2 + 0.62 * rng.random() ** 2.2) * (0.75 + 0.25 * np.sin(x / (n * scale) * 2 * np.pi * 3 + 1))
        lean = (rng.random() - 0.5) * tall * 0.75
        wide = scale * (2.4 + 4.2 * rng.random())
        t = np.linspace(0, 1, 9)
        cx = x + lean * t ** 2
        cy = hh * scale - tall * t * (1 - 0.12 * t * abs(lean) / tall)
        half = wide * (1 - t ** 1.8) + 0.3
        for off in (-n * scale, 0, n * scale):
            d.polygon([(a + off, b) for a, b in zip(cx - half, cy)] + [(a + off, b) for a, b in zip((cx + half)[::-1], cy[::-1])], fill=255)
    a = np.asarray(mask.resize((n, hh), Image.LANCZOS), np.float32) / 255
    # What the blades are cut from: the painting's own grass, nearest the visitor, quilted.
    src_h = day_hi.shape[0]
    q = Quilt(day_hi, n, hh)
    q.patches(range(0, hh, 112), 160, 48, [(480, 900, 640, src_h), (0, 480, 560, 720), (900, 1300, 690, 860)], tries=80)
    q.at = np.maximum(q.at, 0)
    out = [q.colour(q.at), dusk_hi[q.at[..., 0], q.at[..., 1]]]
    # Darker at its foot, lit at its tips.
    y = np.linspace(1, 0, hh)[:, None, None]
    out = [o * (0.42 + 0.95 * smooth(0, 0.75, y)) for o in out]
    # The flowers: the painting's own, found by their yellow.
    for i, (cx, cy, r) in enumerate(((60, 680, 22), (351, 754, 24), (346, 696, 20), (577, 829, 26), (467, 796, 22), (420, 724, 21), (622, 806, 23), (1075, 841, 19), (1098, 886, 20), (386, 676, 17), (123, 671, 17), (302, 570, 13))):
        crop = day_hi[cy - r:cy + r, cx - r:cx + r]
        yy, xx = np.mgrid[-r:r, -r:r] / r
        petal = smooth(0.36, 0.5, crop[..., 0]) * smooth(0.05, 0.16, crop[..., 0] - crop[..., 2]) * smooth(1.0, 0.86, np.hypot(xx, yy))
        petal = np.maximum(petal, smooth(0.42, 0.3, np.hypot(xx, yy)))
        for _ in range(2 if flowers else 0):
            fx, fy = int((0.16, 0.47, 0.55, 0.86)[rng.integers(4)] * n + rng.normal() * 0.045 * n) % n, int(hh * (0.14 + 0.62 * rng.random()))
            # Its stem, down into the blades.
            down = np.arange(hh) / hh
            sx = fx + (rng.random() - 0.5) * 150 * down ** 1.7 + 2.5 * np.sin(down * 9 + fx)
            for yk in range(fy, hh):
                cols = np.arange(int(sx[yk - fy]) - 1, int(sx[yk - fy]) + 2) % n
                m = a[yk, cols] < 0.5
                a[yk, cols[m]] = 0.9
                for o, c in zip(out, ((0.24, 0.31, 0.12), (0.1, 0.15, 0.1))):
                    o[yk, cols[m]] = c
            rows, cols = np.arange(fy - r, fy + r), np.arange(fx - r, fx + r) % n
            ok = (rows >= 0) & (rows < hh)
            g = np.ix_(rows[ok], cols)
            for o, s in zip(out, (day_hi, dusk_hi)):
                o[g] = o[g] * (1 - petal[ok][..., None]) + s[cy - r:cy + r, cx - r:cx + r][ok] * petal[ok][..., None]
            a[g] = np.maximum(a[g], petal[ok])
    # (Colour runs on a little past the cut, so its edge has no dark line.)
    return [np.dstack([o, a]) for o in out]


def sheet(images, path, height=500):
    """What was made, one under another, to look at."""
    rows = []
    for a in images:
        if a.shape[-1] == 4:
            a = a[..., :3] * a[..., 3:] + 0.85 * (1 - a[..., 3:])
        im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
        rows.append(im.resize((im.width * height // im.height, height)))
    s = Image.new('RGB', (max(r.width for r in rows), height * len(rows)), 'white')
    for i, r in enumerate(rows):
        s.paste(r, (0, height * i))
    s.save(path, quality=88)


def make_walls():
    q, day, dusk, near = walls()
    rgb, after = q.colour(q.at), dusk[q.at[..., 0], q.at[..., 1]]
    # The film is a little deeper than its plate, and more so toward its edge: carried on from there.
    rgb, after = rgb * [0.80, 0.80, 0.79], after * 1.25
    marks = np.dstack([pencil(rgb.mean(-1)), dabs(rgb), blur(near[q.at[..., 0], q.at[..., 1]], 1.2)])
    sizes = {'': (W, H), '@low': (2048, 666)}
    save(rgb, 'day', sizes)
    save(after, 'dusk', sizes)
    save(marks, 'marks', {'': (2048, 666), '@low': (1024, 333)}, 90)
    return [rgb, after, 1 - np.repeat(marks[..., :1], 3, 2), np.repeat(marks[..., 1:2], 3, 2), np.repeat(marks[..., 2:], 3, 2)]


def make_leaves():
    leaf, a = canopy(load('04-day.webp', (1672, 941)))
    save(np.dstack([leaf * 0.85, a]), 'leaves', {'': (768, 768), '@low': (512, 512)}, 84)
    return [leaf, np.dstack([leaf, a])]


def make_grass():
    size = (1672, 941)
    plates = load('04-day.webp', size), load('01-dusk.webp', size)
    both = np.concatenate([grass(*plates, flowers=True)[0], grass(*plates, flowers=False)[0]])
    save(both, 'grass', {'': (1536, 768), '@low': (1024, 512)}, 86)
    return [both]


MAKE = {'walls': make_walls, 'leaves': make_leaves, 'grass': make_grass}

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--only', choices=MAKE)
    p.add_argument('--sheet', help='a folder for sheets of what was made')
    args = p.parse_args()
    for name, make in MAKE.items():
        if args.only in (None, name):
            made = make()
            if args.sheet:
                sheet(made, os.path.join(args.sheet, f'{name}.jpg'))

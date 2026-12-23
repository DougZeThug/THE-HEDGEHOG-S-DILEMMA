#!/usr/bin/env python3
"""Contact sheets and measurements of the twenty viewpoints (viewpoints.mjs).

  python3 tests/playtest/viewpoints.py <run> [<run to compare it with>]

With one run: OUT/sheet.jpg. With two: OUT/compare-N.jpg (first run left, second right), and for
each view the light at named places (sRGB luma), the darkest and brightest hundredth of the
frame, and the writing's contrast on the walls: how much darker than the wall round it (Weber) the
ink is on average over its strokes, the strokes being the darkest of its box in each run, as many
pixels as they cover in the first (writing a few millimetres nearer its wall is a pixel or two over).
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

LUMA = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
runs = [Path(a) for a in sys.argv[1:3]]
data = [{f["name"]: f for f in json.loads((r / "viewpoints.json").read_text())["frames"]} for r in runs]
names = [n for n in data[0] if all(n in d for d in data)]


def luma_of(run, name):
    return np.asarray(Image.open(run / f"{name}.png").convert("RGB"), dtype=np.uint8) @ LUMA


def measure(luma, first, f):
    at = lambda p: float(np.median(luma[max(0, p[1] - 5):p[1] + 6, max(0, p[0] - 5):p[0] + 6]))
    ink = {}
    for i in f["ink"]:
        x0, y0, x1, y1 = i["box"]
        if i["surface"] == "floor" or (y1 - y0) * (x1 - x0) <= 200:
            continue
        was, now = first[y0:y1, x0:x1], luma[y0:y1, x0:x1]
        wall, dark = np.percentile(was, 75), np.percentile(was, 2)
        many = int((was < (wall + dark) / 2).sum())
        tones = np.sort(now, axis=None)
        ink[i["key"]] = float(1 - tones[:many].mean() / max(np.median(tones[many:]), 1))
    return {"places": {k: at(p) for k, p in f["places"].items() if p}, "p1": float(np.percentile(luma, 1)), "p50": float(np.median(luma)), "p99": float(np.percentile(luma, 99)), "ink": ink}


firsts = {n: luma_of(runs[0], n) for n in names}
found = [{n: measure(firsts[n] if r is runs[0] else luma_of(r, n), firsts[n], d[n]) for n in names} for r, d in zip(runs, data)]
for n in names:
    a, b = found[0][n], found[-1][n]
    print(f"{n:22} p1 {a['p1']:4.0f} → {b['p1']:4.0f}  p50 {a['p50']:4.0f} → {b['p50']:4.0f}  p99 {a['p99']:4.0f} → {b['p99']:4.0f}  " + "  ".join(f"{k} {v:.0f}→{b['places'].get(k, 0):.0f}" for k, v in a["places"].items()))
pairs = [(n, k, v, found[-1][n]["ink"][k]) for n in names for k, v in found[0][n]["ink"].items() if k in found[-1][n]["ink"]]
if pairs:
    print(f"\nink contrast, median: {np.median([p[2] for p in pairs]):.3f} → {np.median([p[3] for p in pairs]):.3f} over {len(pairs)}")
    for n, k, x, y in sorted(pairs, key=lambda p: p[3] / max(p[2], 1e-3))[:8]:
        print(f"  most lost: {k:16} in {n:20} {x:.3f} → {y:.3f}")
(runs[-1] / "measured.json").write_text(json.dumps(found, indent=1))

W = 640
def cell(path, label):
    im = Image.open(path).convert("RGB")
    im = im.resize((W, round(im.height * W / im.width)))
    ImageDraw.Draw(im).text((8, 6), label, fill=(255, 90, 40))
    return im

if len(runs) == 1:
    cells = [cell(runs[0] / f"{n}.png", n) for n in names]
    h = cells[0].height
    sheet = Image.new("RGB", (W * 4, h * -(-len(cells) // 4)))
    for i, c in enumerate(cells):
        sheet.paste(c, (W * (i % 4), h * (i // 4)))
    sheet.save(runs[0] / "sheet.jpg", quality=88)
else:
    W = 960
    for page in range(0, len(names), 4):
        rows = [[cell(r / f"{n}.png", f"{n}  {r.name}") for r in runs] for n in names[page:page + 4]]
        h = rows[0][0].height
        sheet = Image.new("RGB", (W * 2, h * len(rows)))
        for j, row in enumerate(rows):
            for i, c in enumerate(row):
                sheet.paste(c, (W * i, h * j))
        sheet.save(runs[-1] / f"compare-{page // 4 + 1}.jpg", quality=88)

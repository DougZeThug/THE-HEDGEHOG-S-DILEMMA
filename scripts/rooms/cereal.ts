import { Rand, type Pt } from '../paint/brush';

/**
 * The kitchen the room becomes (docs/entrances.md): its walls and floor coloured in with the
 * picture's own three pencils, by a child: outlines first, then patches of back-and-forth strokes
 * with the paper showing between, some left out, and some, at the laugh, gone over the lines.
 *
 * Coordinates are metres: along the wall from the picture's middle, and up from the floor. What is
 * at the picture's own height is drawn for a picture whose middle is at PIC_Y (the shader fits it).
 *
 * An image's colour is what the colouring lets through of the wall (white: bare paper), its alpha
 * the same of the graphite alone. Beside each, when each stroke is laid (0..1): R the colour, G the
 * line; and B how much wax the strokes leave that go outside, at the laugh (their colour is their
 * neighbour's: src/world/living/turn/cereal.ts).
 */
type Rgb = [number, number, number];
const OCHRE: Rgb = [206, 142, 62], BROWN: Rgb = [186, 122, 62], CREAM: Rgb = [246, 222, 164], BLUE: Rgb = [92, 134, 178], RED: Rgb = [192, 84, 66], SUN: Rgb = [255, 220, 120];
/** All of the colouring is laid by here. */
const DONE = 0.86;
const PIC_Y = 1.84;
const TABLE = 1.745;

interface Page {
  colour: CanvasRenderingContext2D;
  when: CanvasRenderingContext2D;
  lead: CanvasRenderingContext2D;
  leadWhen: CanvasRenderingContext2D;
  w: number;
  h: number;
  ppm: number;
  x0: number;
  r: Rand;
  /** Goes round: what leaves one side comes in at the other. */
  tile: boolean;
  /** Shapes in front of what is being coloured. */
  before: Pt[][];
  /** The strokes that go over the lines. */
  wild?: Page;
}

function page(w: number, h: number, ppm: number, x0: number, tile: boolean, seed: number): Page {
  const make = (fill: string) => {
    const c = document.createElement('canvas');
    c.width = Math.round(w * ppm);
    c.height = Math.round(h * ppm);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = fill;
    g.fillRect(0, 0, c.width, c.height);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    return g;
  };
  return { colour: make('#fff'), when: make('#fff'), lead: make('#fff'), leadWhen: make('#fff'), w, h, ppm, x0, r: new Rand(seed), tile, before: [] };
}

const at = (p: Page, [x, y]: Pt): Pt => [(x - p.x0) * p.ppm, (p.h - y) * p.ppm];

/** The same mark on a canvas, and again a tile over where it goes round. */
function round(p: Page, draw: (dx: number, dy: number) => void): void {
  if (!p.tile) return draw(0, 0);
  for (const dx of [-p.w, 0, p.w]) for (const dy of [-p.h, 0, p.h]) draw(dx * p.ppm, dy * p.ppm);
}

function inside(poly: Pt[], [x, y]: Pt): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}

/** One stroke of a colouring pencil: waxy, a few threads of it, laid from `a` to `b` at `when`. */
function stroke(p: Page, a: Pt, b: Pt, colour: Rgb, wide: number, alpha: number, when: number, clip: Path2D | null): void {
  const [ax, ay] = at(p, a), [bx, by] = at(p, b);
  const d = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / d, ny = (bx - ax) / d;
  const bow = p.r.range(-0.025, 0.025) * d, w = wide * p.ppm;
  const threads = Array.from({ length: 5 }, (_, i) => ({ off: ((i - 2) / 5) * w * 1.1 + p.r.range(-0.12, 0.12) * w, al: alpha * p.r.range(0.35, 1), cut: p.r.range(0, 0.07) }));
  round(p, (dx, dy) => {
    const c = p.colour;
    c.save();
    if (clip) c.clip(clip);
    c.globalCompositeOperation = 'multiply';
    for (const t of threads) {
      c.strokeStyle = `rgba(${colour.join(',')},${t.al})`;
      c.lineWidth = w * 0.3;
      c.beginPath();
      c.moveTo(ax + dx + nx * t.off + (bx - ax) * t.cut, ay + dy + ny * t.off + (by - ay) * t.cut);
      c.quadraticCurveTo((ax + bx) / 2 + dx + nx * (t.off + bow), (ay + by) / 2 + dy + ny * (t.off + bow), bx + dx + nx * t.off, by + dy + ny * t.off);
      c.stroke();
    }
    c.restore();
    const o = p.when, g = o.createLinearGradient(ax + dx, ay + dy, bx + dx, by + dy);
    const v = (k: number) => `rgb(${Math.round(255 * Math.min(1, k))},0,0)`;
    g.addColorStop(0, v(when));
    g.addColorStop(1, v(when + 0.02));
    o.save();
    if (clip) o.clip(clip);
    // (Where two cross, the first one's.)
    o.globalCompositeOperation = 'darken';
    o.strokeStyle = g;
    o.lineWidth = w * 1.9;
    o.beginPath();
    o.moveTo(ax + dx, ay + dy);
    o.quadraticCurveTo((ax + bx) / 2 + dx + nx * bow, (ay + by) / 2 + dy + ny * bow, bx + dx, by + dy);
    o.stroke();
    o.restore();
  });
}

interface Colouring { angle: number; gap: number; wide?: number; alpha?: number; long?: number; from: number; to: number; skip?: number; over?: number }

/** A shape coloured in: patches of strokes back and forth, those nearest the picture first. */
function colourIn(p: Page, poly: Pt[], colour: Rgb, o: Colouring, near: (q: Pt) => number = ([x, y]) => Math.hypot(x, y - PIC_Y) / 4.5): void {
  const clip = new Path2D();
  poly.forEach((q, i) => (i ? clip.lineTo(...at(p, q)) : clip.moveTo(...at(p, q))));
  clip.closePath();
  const u: Pt = [Math.cos(o.angle), Math.sin(o.angle)], v: Pt = [-u[1], u[0]];
  const long = o.long ?? 0.62, deep = 0.42, pr = (q: Pt, k: Pt) => q[0] * k[0] + q[1] * k[1];
  const us = poly.map((q) => pr(q, u)), vs = poly.map((q) => pr(q, v));
  for (let b = Math.min(...vs); b < Math.max(...vs); b += deep) {
    const lag = p.r.range(0, long);
    for (let a = Math.min(...us) - lag; a < Math.max(...us); a += long * 0.93) {
      const mid = (k: number, l: number): Pt => [u[0] * k + v[0] * l, u[1] * k + v[1] * l];
      const m = mid(a + long / 2, b + deep / 2);
      if (![0.1, 0.5, 0.9].some((f) => [0.1, 0.5, 0.9].some((g) => inside(poly, mid(a + long * f, b + deep * g))))) continue;
      if (p.r.next() < (o.skip ?? 0)) continue;
      const starts = o.from + (o.to - o.from) * Math.min(1, Math.max(0, near(m) + p.r.range(-0.08, 0.08)));
      const lean = p.r.range(-0.07, 0.07), over = o.over ?? 0;
      let back = false;
      if (p.before.some((q) => inside(q, m))) continue;
      for (let l = 0; l < deep; l += o.gap * p.r.range(0.7, 1.35)) {
        const e = () => p.r.range(-0.26, 0.2) * long;
        const s: Pt = mid(a + e(), b + l), t: Pt = mid(a + long + e(), b + l + lean * long + p.r.range(-0.3, 0.3) * o.gap);
        const when = starts + (l / deep) * 0.045;
        const ends = back ? [t, s] : [s, t];
        // (It stops at what is in front.)
        const free = Array.from({ length: 13 }, (_, i): Pt => [ends[0][0] + ((ends[1][0] - ends[0][0]) * i) / 12, ends[0][1] + ((ends[1][1] - ends[0][1]) * i) / 12]);
        const stop = free.findIndex((f) => p.before.some((q) => inside(q, f)));
        back = !back;
        if (stop >= 0 && stop < 3) continue;
        stroke(p, ends[0], stop < 0 ? ends[1] : free[stop - 1], colour, (o.wide ?? 0.014) * p.r.range(0.75, 1.2), (o.alpha ?? 0.6) * p.r.range(0.6, 1), when, over ? null : clip);
      }
    }
  }
}

/** Colouring gone over the line: loops of it across an edge, at the laugh. */
function overTheLine(p: Page, a: Pt, b: Pt, n: number): void {
  for (let i = 0; i < n; i++) {
    const k = p.r.range(0.05, 0.95), c: Pt = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 + p.r.range(-0.6, 0.6);
    let from: Pt = [c[0] - Math.cos(ang) * 0.16, c[1] - Math.sin(ang) * 0.16];
    for (let j = 0; j < 6; j++) {
      const s = j % 2 ? -1 : 1, len = p.r.range(0.14, 0.3);
      const to: Pt = [c[0] + s * Math.cos(ang) * len + (j - 3) * 0.022 * Math.sin(ang), c[1] + s * Math.sin(ang) * len - (j - 3) * 0.022 * Math.cos(ang)];
      stroke(p.wild!, from, to, [0, 0, 0], 0.015, 0.7, 0, null);
      from = to;
    }
  }
}

/** A pencil line, gone over twice, in a hand that has no ruler. */
function line(p: Page, pts: Pt[], when: number, o: { wide?: number; alpha?: number } = {}): void {
  for (let pass = 0; pass < 2; pass++) {
    const f = p.r.range(0, 6), amp = 0.006 + 0.005 * pass;
    let n = 0;
    const whole = pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(len / 0.05));
      const q = (k: number): Pt => {
        const t = (k / m) * (1 + 0.004 * pass), l = n + (k / m) * len;
        return [a[0] + (b[0] - a[0]) * t + amp * Math.sin(l * 5.1 + f), a[1] + (b[1] - a[1]) * t + amp * Math.sin(l * 4.3 + f * 1.7)];
      };
      for (let k = 0; k < m; k++) {
        if (p.r.next() < 0.03) continue;
        const [x1, y1] = at(p, q(k)), [x2, y2] = at(p, q(k + 1));
        const w = (o.wide ?? 0.0055) * p.ppm * p.r.range(0.7, 1.25), al = (o.alpha ?? 0.7) * p.r.range(0.6, 1);
        const v = Math.round(255 * Math.min(1, when + (0.1 * (n + (k / m) * len)) / whole + 0.02 * pass));
        round(p, (dx, dy) => {
          for (const [c, style, wide] of [[p.lead, `rgba(48,46,52,${al})`, w], [p.leadWhen, `rgb(0,${v},0)`, w * 3]] as const) {
            c.globalCompositeOperation = 'darken';
            if (c === p.lead) c.globalCompositeOperation = 'multiply';
            c.strokeStyle = style;
            c.lineWidth = wide;
            c.beginPath();
            c.moveTo(x1 + dx, y1 + dy);
            c.lineTo(x2 + dx, y2 + dy);
            c.stroke();
          }
        });
      }
      n += len;
    }
  }
}

/** The two images a page makes: the colouring (its alpha the graphite), and when each mark is made. */
function made(p: Page): { colour: HTMLCanvasElement; when: HTMLCanvasElement } {
  const { width: W, height: H } = p.colour.canvas;
  const c = p.colour.getImageData(0, 0, W, H), l = p.lead.getImageData(0, 0, W, H).data;
  // The paper's tooth, that wax and lead skip over. (Goes round, as a tile must.)
  const n = 256, grain = new Float32Array(n * n).map(() => p.r.next());
  const soft = (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, g = (i: number, j: number) => grain[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    return (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, t = 0.6 * soft((x / W) * n * Math.round(W / n / 1.6), (y / H) * n * Math.round(H / n / 1.6) || y / 1.6) + 0.4 * soft(x / 1.2, y / 1.2);
      const wax = Math.min(1, Math.max(0, (t - 0.18) / 0.3));
      for (let k = 0; k < 3; k++) c.data[i + k] = 255 - (255 - c.data[i + k]) * (0.35 + 0.65 * wax);
      c.data[i + 3] = 255 - (255 - l[i]) * (0.45 + 0.55 * wax);
    }
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  out.getContext('2d')!.putImageData(c, 0, 0);
  const o = p.when;
  o.globalCompositeOperation = 'source-over';
  const over = p.wild?.colour.getImageData(0, 0, W, H).data;
  const w = o.getImageData(0, 0, W, H), lw = p.leadWhen.getImageData(0, 0, W, H).data;
  for (let i = 0; i < w.data.length; i += 4) {
    w.data[i + 1] = lw[i + 1];
    w.data[i + 2] = over ? 255 - over[i] : 0;
  }
  o.putImageData(w, 0, 0);
  return { colour: out, when: o.canvas };
}

/** The walls: 8 m of them, the picture's own place left alone (a little over 3 m from its left). */
function walls(later: boolean): Page {
  const p = page(8, 3.6, 320, -3.4, false, later ? 77 : 41);
  const [L, R] = [-3.4, 4.6];
  p.wild = page(8, 3.6, 320, -3.4, false, 91);
  // Its lines: the table's edge out of the picture both ways, the box, the curtains, the window.
  line(p, [[-0.72, TABLE], [L, TABLE + 0.03]], 0.0);
  line(p, [[0.72, TABLE], [R, TABLE - 0.02]], 0.0);
  line(p, [[-0.7, 1.42], [L, 1.44]], 0.08, { alpha: 0.5 });
  line(p, [[0.7, 1.42], [R, 1.4]], 0.08, { alpha: 0.5 });
  const BOX: Pt[] = later ? [[-2.45, 1.6], [-0.98, 1.62], [-0.99, 2.4], [-2.43, 2.38]] : [[-2.12, 1.58], [-1.14, 1.6], [-1.11, 3.12], [-2.1, 3.16]];
  const SIDE: Pt[] = later ? [[-0.98, 1.62], [-0.8, 1.72], [-0.81, 2.5], [-0.99, 2.4]] : [[-1.14, 1.6], [-0.9, 1.72], [-0.88, 3.2], [-1.11, 3.12]];
  line(p, [...BOX, BOX[0]], 0.1);
  line(p, SIDE, 0.18);
  line(p, later ? [[-2.43, 2.38], [-2.25, 2.5], [-0.81, 2.5]] : [[-2.1, 3.16], [-1.88, 3.24], [-0.88, 3.2]], 0.2);
  // (A round place on its front for whatever was on it. The child hadn't got to that.)
  const ring: Pt[] = Array.from({ length: 41 }, (_, i) => [(later ? -1.72 : -1.62) + (later ? 0.3 : 0.32) * Math.cos((i / 40) * 6.283), (later ? 2.0 : 2.32) + (later ? 0.24 : 0.36) * Math.sin((i / 40) * 6.283)]);
  line(p, ring, 0.2);
  const CURTAIN: Pt[] = [[1.3, 3.5], [2.42, 3.5], [2.3, 2.9], [2.08, 2.2], [2.02, 1.7], [2.1, 1.12], [1.34, 1.1], [1.3, 1.8], [1.36, 2.6]];
  const OTHER: Pt[] = [[3.86, 3.5], [4.62, 3.5], [4.62, 1.12], [4.1, 1.12], [4.14, 1.8], [4.05, 2.4], [3.92, 3.0]];
  line(p, [[1.2, 3.52], [4.6, 3.5]], 0.12, { wide: 0.009 });
  line(p, [...CURTAIN, CURTAIN[0]], 0.14);
  line(p, OTHER, 0.2);
  for (const f of [0.22, 0.45, 0.68, 0.86]) line(p, [[1.3 + 1.1 * f, 3.48], [1.33 + 0.98 * f, 2.9], [1.34 + 0.72 * f, 2.1], [1.34 + 0.74 * f, 1.14]], 0.2, { alpha: 0.42 });
  const WIN = { x0: 2.3, x1: 4.0, y0: 1.98, y1: 3.36 };
  line(p, [[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1], [WIN.x0, WIN.y0]], 0.16);
  line(p, [[3.22, WIN.y0], [3.22, WIN.y1]], 0.2);
  line(p, [[WIN.x0, 2.9], [WIN.x1, 2.9]], 0.2);
  line(p, [[WIN.x0 - 0.06, WIN.y0 - 0.06], [WIN.x1 + 0.06, WIN.y0 - 0.06]], 0.2);

  // Its colours. The table and its front, out both ways and down to the floor.
  const less = later ? 0.3 : 0;
  // (The box and the curtains are in front of them.)
  p.before = [BOX, SIDE, CURTAIN, OTHER];
  colourIn(p, [[L, 1.43], [R, 1.41], [R, TABLE - 0.02], [L, TABLE + 0.03]], OCHRE, { angle: 0.03, gap: 0.016, wide: 0.018, alpha: 0.85, from: 0.12, to: 0.62, skip: less * 0.6 });
  colourIn(p, [[L, 0], [R, 0], [R, 1.4], [L, 1.42]], BROWN, { angle: 0.05, gap: 0.023, wide: 0.02, alpha: 0.72, long: 0.8, from: 0.16, to: 0.7, skip: 0.06 + less });
  p.before = [];
  // The box, its side, the curtains: hard, as one colours what one likes.
  const box = [...BOX, BOX[0], ...ring.slice().reverse(), ring[ring.length - 1]];
  colourIn(p, box, RED, { angle: 1.25, gap: 0.016, wide: 0.018, alpha: later ? 0.55 : 0.9, long: 0.5, from: 0.26, to: 0.8, skip: less * 0.7 }, ([x, y]) => (3.2 - y) / 1.7 + 0.1 * x + 0.1);
  colourIn(p, SIDE, OCHRE, { angle: 1.45, gap: 0.016, wide: 0.018, alpha: 0.85, long: 0.4, from: 0.4, to: 0.7 });
  if (!later) {
    colourIn(p, CURTAIN, BLUE, { angle: 1.52, gap: 0.018, wide: 0.018, alpha: 0.85, long: 0.75, from: 0.3, to: 0.72 });
    for (const f of [0.1, 0.36, 0.6, 0.8]) colourIn(p, [[1.32 + 1.1 * f, 3.48], [1.42 + 1.1 * f, 3.48], [1.42 + 0.74 * f, 2.0], [1.4 + 0.74 * f, 1.13], [1.34 + 0.74 * f, 1.13], [1.34 + 0.72 * f, 2.0]], BLUE, { angle: 1.54, gap: 0.02, alpha: 0.65, long: 0.6, from: 0.55, to: 0.82 });
  } else colourIn(p, [[1.3, 3.5], [2.42, 3.5], [2.3, 2.9], [2.12, 2.3], [1.36, 2.5]], BLUE, { angle: 1.52, gap: 0.027, alpha: 0.5, long: 0.6, from: 0.3, to: 0.72, skip: 0.15 });
  colourIn(p, OTHER, BLUE, { angle: 1.5, gap: 0.02, wide: 0.018, alpha: later ? 0.4 : 0.8, long: 0.7, from: 0.5, to: 0.84, skip: less });
  colourIn(p, [[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1]], SUN, { angle: 0.75, gap: 0.018, wide: 0.02, alpha: later ? 0.45 : 0.9, long: 0.5, from: 0.3, to: 0.6 });
  // The wall behind, loosely, all over the place, not where the words are.
  // (Each stroke stops short of them by itself: cut off together, they left a ruled box round the words.)
  const words: Pt[] = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * 2 * Math.PI, k = 1 + 0.10 * Math.sin(3 * a + 1) + 0.07 * Math.sin(5 * a);
    return [0.02 + 0.95 * k * Math.cos(a), 1.9 + 0.60 * k * Math.sin(a)];
  });
  p.before = [BOX, SIDE, CURTAIN, words];
  colourIn(p, [[L, TABLE + 0.04], [2.3, TABLE + 0.04], [2.3, 3.5], [R, 3.5], [R, 3.6], [L, 3.6]], CREAM, { angle: 1.05, gap: 0.026, wide: 0.024, alpha: 0.95, long: 0.55, from: 0.4, to: DONE - 0.07, skip: 0.16 + less });
  p.before = [];
  if (!later) {
    overTheLine(p, [-2.12, 1.6], [-2.1, 3.16], 5);
    overTheLine(p, [-2.1, 3.16], [-0.9, 3.2], 5);
    overTheLine(p, [1.3, 1.6], [1.34, 3.3], 6);
    overTheLine(p, [1.34, 1.12], [2.1, 1.12], 5);
    overTheLine(p, [L, TABLE + 0.03], [-0.8, TABLE], 7);
    overTheLine(p, [0.8, TABLE], [R, TABLE], 8);
    overTheLine(p, [2.3, 3.36], [4.0, 3.36], 5);
  }
  // The table's lines, taken up from where the picture's own leave off: as thin as they are, there.
  const fine = { wide: 0.0045, alpha: 0.6 };
  line(p, [[-0.555, 1.731], [-0.80, TABLE + 0.002]], 0.0, fine);
  line(p, [[0.575, 1.757], [0.80, TABLE + 0.001]], 0.0, fine);
  line(p, [[-0.55, 1.457], [-0.76, 1.423]], 0.06, fine);
  line(p, [[0.575, 1.457], [0.76, 1.421]], 0.06, fine);
  return p;
}

/** The floor: the table's boards, 3.2 m of them each way, that go round. */
function floor(): Page {
  const p = page(3.2, 3.2, 320, 0, true, 53);
  for (const y of [0.02, 0.56, 1.1, 1.62, 2.14, 2.7]) line(p, [[0, y], [3.2, y]], 0.2 * p.r.next(), { alpha: 0.55 });
  for (const [x, y0, y1] of [[0.7, 0.02, 0.56], [2.3, 0.56, 1.1], [1.3, 1.1, 1.62], [2.8, 1.62, 2.14], [0.4, 2.14, 2.7], [1.9, 2.7, 3.22]]) line(p, [[x, y0], [x, y1]], 0.3, { alpha: 0.5 });
  const any = () => p.r.next();
  for (const [i, y] of [0.02, 0.56, 1.1, 1.62, 2.14, 2.7].entries())
    colourIn(p, [[0, y + 0.02], [3.2, y + 0.02], [3.2, y + 0.52], [0, y + 0.52]], i % 3 === 1 ? BROWN : OCHRE, { angle: 0.02, gap: 0.02, wide: 0.02, alpha: i % 2 ? 0.7 : 0.85, long: 0.8, from: 0.2, to: 0.8, skip: 0.05 }, any);
  return p;
}

export function paint(): Record<string, HTMLCanvasElement> {
  const first = made(walls(false)), later = made(walls(true)), boards = made(floor());
  return { walls: first.colour, 'walls-when': first.when, later: later.colour, 'later-when': later.when, floor: boards.colour, 'floor-when': boards.when };
}
/** How wide each is saved (px), and its quality; `-when` at half that. */
export const SIZES: Record<string, number> = { walls: 2560, 'walls-when': 1280, later: 2560, 'later-when': 1280, floor: 1024, 'floor-when': 512 };

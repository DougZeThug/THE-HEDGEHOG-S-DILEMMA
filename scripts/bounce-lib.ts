/**
 * The room's bounced light, worked out once and kept (scripts/bounce.ts → src/world/bounceMap.ts).
 *
 * The skylight and the key light the room directly; everything else in it is lit by what comes back
 * off its floor, walls and ceiling. Radiosity in the empty box: each surface in patches, each patch
 * lit by all the others through the exact form factor of a rectangle, over and over until nothing
 * changes; then gathered finely enough to look at.
 */
import { PANEL, ROOM } from '../src/world/layout';
import { LOOK } from '../src/world/Style';
import { KEY_Y, SKY_GLOW, AREA_REST } from '../src/world/Lighting';

type V = [number, number, number];
const W = ROOM.halfW * 2, D = ROOM.halfD * 2, H = ROOM.height;
const PI = Math.PI;

/** The six surfaces: a corner, the two edges from it, the way it faces, and how much light it gives back. */
export const FACES: { name: string; at: V; u: V; v: V; n: V; back: number }[] = [
  { name: 'floor', at: [-W / 2, 0, -D / 2], u: [W, 0, 0], v: [0, 0, D], n: [0, 1, 0], back: 0.45 },
  { name: 'ceiling', at: [-W / 2, H, -D / 2], u: [W, 0, 0], v: [0, 0, D], n: [0, -1, 0], back: 0.85 },
  { name: 'north', at: [-W / 2, 0, -D / 2], u: [W, 0, 0], v: [0, H, 0], n: [0, 0, 1], back: 0.78 },
  { name: 'south', at: [-W / 2, 0, D / 2], u: [W, 0, 0], v: [0, H, 0], n: [0, 0, -1], back: 0.78 },
  { name: 'west', at: [-W / 2, 0, -D / 2], u: [0, 0, D], v: [0, H, 0], n: [1, 0, 0], back: 0.78 },
  { name: 'east', at: [W / 2, 0, -D / 2], u: [0, 0, D], v: [0, H, 0], n: [-1, 0, 0], back: 0.78 },
];
/** The two lights whose bounce is kept apart, because they come and go apart. */
export const SOURCES = ['key', 'panel'] as const;
type Pair = [number, number];

const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V) => Math.sqrt(dot(a, a));
const on = (f: (typeof FACES)[number], s: number, t: number): V => add(add(f.at, f.u, s), f.v, t);

/** The share of what a point facing n sees that is this rectangle (Lambert's sum round its edges); all of it before the point. */
function formFactor(p: V, n: V, quad: V[]): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = sub(quad[i], p), b = sub(quad[(i + 1) % 4], p);
    const c = cross(a, b), l = len(c);
    if (l < 1e-12) continue;
    sum += (Math.atan2(l, dot(a, b)) * dot(c, n)) / l;
  }
  return Math.abs(sum) / (2 * PI);
}
const patch = (f: (typeof FACES)[number], i: number, j: number, n: number): V[] => [on(f, i / n, j / n), on(f, (i + 1) / n, j / n), on(f, (i + 1) / n, (j + 1) / n), on(f, i / n, (j + 1) / n)];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const SKYLIGHT: V[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [PANEL.x + x * 0.45, H - 0.02, PANEL.z + z * 0.45] as V);
/** What falls straight on a point, for the key and the panel each at a strength of 1. */
function direct(p: V, n: V): Pair {
  const from: V = [PANEL.x, KEY_Y, PANEL.z], aim: V = [0, 0, -LOOK.aim];
  const to = sub(p, from), d = len(to), axis = sub(aim, from);
  const along = dot(to, axis) / (d * len(axis));
  // (The lit room's pool: surfaceLight.ts, SOFT_EDGE.)
  const edge = Math.cos(LOOK.spread);
  const key = (Math.max(0, -dot(n, to) / d) * Math.max(0, (along - edge) / (1 - edge)) ** 3) / (d * d);
  return [key, n[1] < 0 ? 0 : PI * formFactor(p, n, SKYLIGHT)];
}
/**
 * The skylight's own glow in the upper air, which washes the top of the wall behind the chair (the
 * artist's reference is lit so): with the panel, whose light it is, and never on the ceiling, where
 * it showed as a second lamp.
 */
function airGlow(p: V, n: V): number {
  if (n[1] !== 0) return 0;
  const to = sub(p, [PANEL.x, H - 1, PANEL.z - 0.9]), d = len(to);
  return (Math.max(0, -dot(n, to) / d) / (d * d)) * (SKY_GLOW / AREA_REST);
}

const N = 9;
interface Lit { f: (typeof FACES)[number]; quad: V[]; out: Pair }
/** Every patch and the light it gives back, once it has settled. */
function settle(): Lit[] {
  const patches = FACES.flatMap((f) => Array.from({ length: N * N }, (_, k) => {
    const i = k % N, j = Math.floor(k / N);
    const e: Pair = [0, 0];
    const S = 4;
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) direct(on(f, (i + (a + 0.5) / S) / N, (j + (b + 0.5) / S) / N), f.n).forEach((v, s) => (e[s] += v / (S * S)));
    return { f, quad: patch(f, i, j, N), mid: on(f, (i + 0.5) / N, (j + 0.5) / N), e, out: [e[0] * f.back, e[1] * f.back] as Pair };
  }));
  const F = patches.map((p) => patches.map((q) => (p.f === q.f ? 0 : formFactor(p.mid, p.f.n, q.quad))));
  for (let bounce = 0; bounce < 12; bounce++) {
    const next = patches.map((p, i) => [0, 1].map((s) => p.f.back * (p.e[s] + F[i].reduce((sum, k, j) => sum + k * patches[j].out[s], 0))) as Pair);
    patches.forEach((p, i) => (p.out = next[i]));
  }
  return patches;
}

/** Bounced light falling on each surface, `n` by `n`: [face][row (v)][column (u)] → [key, panel]. */
export function solve(n: number): Pair[][] {
  const lit = settle();
  return FACES.map((f) => Array.from({ length: n * n }, (_, k) => {
    const p = on(f, ((k % n) + 0.5) / n, (Math.floor(k / n) + 0.5) / n);
    const e: Pair = [0, airGlow(p, f.n)];
    for (const q of lit) {
      if (q.f === f) continue;
      const k2 = formFactor(p, f.n, q.quad);
      e[0] += k2 * q.out[0];
      e[1] += k2 * q.out[1];
    }
    return e;
  }));
}

/** Bounced light at a point in the room from each of the six ways (+x, -x, +y, -y, +z, -z), the floor in the chair's own shade darker. */
export function cube(p: V): Pair[] {
  const lit = settle();
  const ways: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  return ways.map((n) => {
    const e: Pair = [0, 0];
    const S = 14;
    for (const q of lit)
      for (let a = 0; a < S; a++)
        for (let b = 0; b < S; b++) {
          const s = add(add(q.quad[0], sub(q.quad[1], q.quad[0]), (a + 0.5) / S), sub(q.quad[3], q.quad[0]), (b + 0.5) / S);
          const to = sub(s, p), d2 = dot(to, to), d = Math.sqrt(d2);
          const c = dot(n, to) / d;
          if (c <= 0) continue;
          const shaded = q.f.name === 'floor' ? 0.35 + 0.65 * smooth(0.2, 0.45, Math.hypot(s[0], s[2] - 0.1)) : 1;
          const w = (c * -dot(q.f.n, to) * W * (q.f.v[1] ? H : D) * shaded) / (d * d2 * PI * N * N * S * S);
          e[0] += w * q.out[0];
          e[1] += w * q.out[1];
        }
    return e;
  });
}

export const SIZE = 20;
/** The heights on the chair the light round it is kept for (m). */
export const HEIGHTS = [0.12, 0.7];

/** All that the room keeps of it (src/world/bounceMap.ts): the map as bytes of its brightest, and the light at the chair. */
export function bake() {
  const faces = solve(SIZE);
  const round = (v: number) => Number(v.toPrecision(4));
  const top = [0, 1].map((s) => Math.max(...faces.flat().map((e) => e[s])));
  const bytes = Uint8Array.from(faces.flatMap((f) => f.flatMap((e) => e.map((v, s) => Math.round((255 * v) / top[s])))));
  const chair = HEIGHTS.map((h) => cube([0, h, 0]).map((e) => e.map(round)));
  const mean = [0, 1].map((s) => round(faces.flat().reduce((m, e) => m + e[s], 0) / faces.flat().length));
  return { faces, top: top.map(round), bytes, chair, mean };
}

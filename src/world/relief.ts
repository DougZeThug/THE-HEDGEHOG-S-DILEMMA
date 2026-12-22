import * as THREE from 'three';
import { Rng } from '../core/rng';

/** The tile's side (m) and how many texels it has. */
export const RELIEF_M = 0.56;
const N = 512;
/** Slopes are kept to this many times their usual (rms) size; heights to 2.5 sd. */
export const RELIEF_SLOPE = 3.5;
export const RELIEF_HEIGHT = 2.5;

/** Value noise that comes round again after `cx` by `cy` cells. */
function tiling(r: Rng, cx: number, cy: number): (u: number, v: number) => number {
  const cells = Float32Array.from({ length: cx * cy }, () => r.next() * 2 - 1);
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * cx, y = v * cy, i = Math.floor(x), j = Math.floor(y);
    const fx = fade(x - i), fy = fade(y - j);
    const i0 = ((i % cx) + cx) % cx, i1 = (i0 + 1) % cx, j0 = (((j % cy) + cy) % cy) * cx, j1 = ((((j + 1) % cy) + cy) % cy) * cx;
    return (cells[j0 + i0] * (1 - fx) + cells[j0 + i1] * fx) * (1 - fy) + (cells[j1 + i0] * (1 - fx) + cells[j1 + i1] * fx) * fy;
  };
}

/**
 * What a hand's breadth of the plaster feels like, for the last metre and a half before it: the
 * trowel's drag, the sand in the coat, a few small pores. One tile, laid on every wall and (lighter)
 * the floor, on top of the relief they are baked with, which is too coarse to be close to. Nothing
 * in it is smaller than about 4 mm, which a phone would show as glitter.
 *
 * rg: its slope along u and v; b: its height, coarse unevenness left out (what a pencil catches on).
 */
export function reliefHeights(seed = 29): { slope: Float32Array; height: Float32Array } {
  const r = new Rng(seed);
  const bend = tiling(r, 3, 2), drag = tiling(r, 5, 22), drag2 = tiling(r, 9, 41);
  const sand = [[34, 1], [57, 0.62], [91, 0.3]].map(([c, a]) => [tiling(r, c, c), a] as const);
  const patch = tiling(r, 6, 6);
  const fine = new Float32Array(N * N), broad = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x;
      // The trowel's passes lean and curve; the sand shows more where it went over once.
      const v2 = v + 0.045 * bend(u, v);
      broad[i] = 1.8 * drag(u, v2) + 0.8 * drag2(u, v2);
      const open = 0.75 + 0.45 * patch(u, v);
      for (const [f, a] of sand) fine[i] += a * open * f(u, v);
    }
  // Pores: where a grain of sand was dragged out, or air came up.
  for (let k = 0; k < 64; k++) {
    const px = r.next() * N, py = r.next() * N, w = r.range(1.8, 3.6), deep = r.range(0.4, 1.4), lean = r.range(1, 2.4);
    for (let dy = -9; dy <= 9; dy++)
      for (let dx = -16; dx <= 16; dx++) {
        const d = Math.hypot(dx / lean, dy) / w;
        if (d < 2.2) fine[(((Math.round(py) + dy) % N + N) % N) * N + (((Math.round(px) + dx) % N) + N) % N] -= deep * Math.exp(-d * d * 1.6);
      }
  }
  const slope = new Float32Array(N * N * 2);
  let s2 = 0, m = 0, h2 = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const at = (a: number, b: number) => {
        const i = ((b + N) % N) * N + ((a + N) % N);
        return fine[i] + broad[i];
      };
      const i = y * N + x;
      slope[i * 2] = at(x + 1, y) - at(x - 1, y);
      slope[i * 2 + 1] = at(x, y + 1) - at(x, y - 1);
      s2 += slope[i * 2] ** 2 + slope[i * 2 + 1] ** 2;
      m += fine[i];
      h2 += fine[i] ** 2;
    }
  const rms = Math.sqrt(s2 / (2 * N * N)), mean = m / (N * N), sd = Math.sqrt(h2 / (N * N) - mean ** 2);
  return { slope: slope.map((v) => v / rms), height: fine.map((v) => (v - mean) / sd) };
}

export function reliefTexture(): THREE.DataTexture {
  const { slope, height } = reliefHeights();
  const byte = (v: number, max: number) => Math.round(255 * THREE.MathUtils.clamp(v / max / 2 + 0.5, 0, 1));
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) data.set([byte(slope[i * 2], RELIEF_SLOPE), byte(slope[i * 2 + 1], RELIEF_SLOPE), byte(height[i], RELIEF_HEIGHT), 255], i * 4);
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

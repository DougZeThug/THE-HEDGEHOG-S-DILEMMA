import * as THREE from 'three';
import { smoothstep as sm } from '../core/math';
import { makeNoise } from './noise';
import { SEAT_V0, END_GRAIN } from './wood';

/**
 * The chair's timbers: square bars, bent rails and the seat, each one closed skin with its corners
 * eased and enough vertices along it for its wear to be somewhere (a box's four corners can only
 * be worn all over). Every bar is cut from its own piece of the log (`grain`), and none is quite
 * straight or quite square: it was planed by hand.
 */

/** Where a bar was cut from the wood (atlas u, v), and which way round it went in. */
export interface Cut {
  u: number;
  v: number;
  flip?: boolean;
}

export interface Timber {
  a: THREE.Vector3;
  b: THREE.Vector3;
  /** Across the bar: its width on each axis (m); `depth` left out for a square bar. */
  width: number;
  depth?: number;
  /** How much of its width it has at `a` (a leg slims toward the foot). */
  taper?: number;
  /** The corners' radius (m). */
  ease?: number;
  /** Bowed across its depth by this much at the middle (m; a rail is bent to take a back). */
  bow?: number;
  /** The end at `b` seen and touched: domed, its end grain showing. */
  crown?: boolean;
  grain?: Cut;
  /** What the wood does along it by hand: out of true by up to this much (m). */
  hand?: number;
}

const CORNER = 3; // segments round each corner
const RING = 0.025; // m between rings
const PER_M = 2.2; // atlas units per metre, along the grain and round the bar

/** A bar's outline: a rounded rectangle, from the middle of one corner round to it again (so the wood's wrap lands on an arris). */
function outline(hw: number, hd: number, r: number): { x: number; z: number; s: number; arris: number }[] {
  const pts: { x: number; z: number; s: number; arris: number }[] = [];
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const add = (q: number, k: number) => {
    const [sx, sz] = corners[q % 4];
    const t = ((q % 4) + k / CORNER) * (Math.PI / 2);
    const x = sx * (hw - r) + r * Math.cos(t), z = sz * (hd - r) + r * Math.sin(t);
    const last = pts[pts.length - 1];
    const s = last ? last.s + Math.hypot(x - last.x, z - last.z) : 0;
    pts.push({ x, z, s, arris: Math.min(1, (1 - Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)))) * 3) });
  };
  for (let k = 2; k <= CORNER; k++) add(0, k);
  for (let q = 1; q < 4; q++) for (let k = 0; k <= CORNER; k++) add(q, k);
  for (let k = 0; k <= 2; k++) add(4, k);
  return pts;
}

/** Normals smoothed across coincident vertices (the wood's seams are not the form's). */
function smoothNormals(pos: number[], index: number[]): Float32Array {
  const keyOf = (i: number) => `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}`;
  const sums = new Map<string, THREE.Vector3>();
  const keys = Array.from({ length: pos.length / 3 }, (_, i) => keyOf(i));
  const at = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (let t = 0; t < index.length; t += 3) {
    const a = at(index[t]), n = at(index[t + 1]).sub(a).cross(at(index[t + 2]).sub(a));
    for (let k = 0; k < 3; k++) {
      const key = keys[index[t + k]];
      const sum = sums.get(key);
      if (sum) sum.add(n);
      else sums.set(key, n.clone());
    }
  }
  const out = new Float32Array(pos.length);
  for (const [i, k] of keys.entries()) {
    const n = sums.get(k) ?? new THREE.Vector3(0, 1, 0);
    const l = n.length() || 1;
    out.set([n.x / l, n.y / l, n.z / l], i * 3);
  }
  return out;
}

function build(pos: number[], uv: number[], wear: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, index), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1));
  g.setIndex(index);
  return g;
}

/** Joins two rings of `n` vertices, the second further along. */
function skin(index: number[], a: number, b: number, n: number) {
  for (let i = 0; i < n - 1; i++) index.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1);
}

/** A bar from a to b, its length along the grain. */
export function timber(o: Timber): THREE.BufferGeometry {
  const { a, b, width, depth = width, taper = 1, ease = 0.0035, bow = 0, crown = false, grain = { u: 0, v: 0 }, hand = 0 } = o;
  const len = a.distanceTo(b);
  const noise = makeNoise(Math.round(grain.u * 997 + grain.v * 7919) + 3);
  const rings = Math.max(2, Math.ceil(len / RING));
  const pos: number[] = [], uv: number[] = [], wear: number[] = [], index: number[] = [];
  const n = outline(width / 2, depth / 2, ease).length;
  const dir = grain.flip ? -1 : 1;
  // `inset` draws the outline in as a crown closes over.
  const ring = (y: number, t: number, inset: number) => {
    const k = taper + (1 - taper) * t;
    const swell = (seed: number) => hand * 2 * (noise.fbm(t * len * 9 + seed, seed * 3.7, 2) - 0.5);
    const hw = (width / 2) * k - inset + swell(1), hd = (depth / 2) * k - inset + swell(5);
    const dx = swell(9), dz = swell(13) + bow * (1 - (2 * t - 1) ** 2);
    // (Worn in places, not along the whole edge: hands and knocks are never even.)
    const uneven = 0.4 + 1.1 * noise.fbm(t * len * 14, 21, 2);
    for (const p of outline(hw, hd, Math.max(0.0005, ease - inset * 0.3))) {
      pos.push(p.x + dx, y, p.z + dz);
      uv.push(grain.u + dir * t * len * PER_M, grain.v + p.s * PER_M);
      wear.push(Math.min(1, p.arris * uneven));
    }
  };
  for (let r = 0; r <= rings; r++) {
    ring((r / rings) * len - len / 2, r / rings, 0);
    if (r) skin(index, (r - 1) * n, r * n, n);
  }
  if (crown) {
    // The end: rounded over by hands, then very slightly domed, its end grain dark.
    const over = 0.0055, last = rings * n;
    const steps = 3;
    for (let k = 1; k <= steps; k++) {
      const q = (k / steps) * (Math.PI / 2);
      ring(len / 2 + over * Math.sin(q), 1, over * (1 - Math.cos(q)));
      for (let i = 0; i < n; i++) wear[wear.length - 1 - i] = 0.5 * Math.sin(q);
      skin(index, last + (k - 1) * n, last + k * n, n);
    }
    const rim = last + steps * n, face = pos.length / 3;
    const cx = END_GRAIN.u + END_GRAIN.w * (0.3 + 0.4 * noise.fbm(3.1, 7.7, 2)), cy = END_GRAIN.v + END_GRAIN.h * (0.3 + 0.4 * noise.fbm(9.3, 1.1, 2));
    for (const s of [1, 0.55])
      for (let i = 0; i < n; i++) {
        const x = pos[(rim + i) * 3] * s, z = pos[(rim + i) * 3 + 2] * s;
        pos.push(x, len / 2 + over + 0.0015 * (1 - s * s), z);
        uv.push(cx + x * PER_M, cy + z * PER_M);
        wear.push(s === 1 ? 0.5 : 0);
      }
    skin(index, face, face + n, n);
    const mid = pos.length / 3;
    pos.push(0, len / 2 + over + 0.0015, 0);
    uv.push(cx, cy);
    wear.push(0);
    for (let i = 0; i < n - 1; i++) index.push(face + n + i, mid, face + n + i + 1);
  }
  return build(pos, uv, wear, index).applyMatrix4(placeOf(a, b));
}

/** A bar's own axes: y along it from a to b, x its width (its height, for one that lies across), z its depth. */
function placeOf(a: THREE.Vector3, b: THREE.Vector3): THREE.Matrix4 {
  const y = b.clone().sub(a).normalize();
  const x = new THREE.Vector3(0, 0, 1).cross(y);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(a.clone().add(b).multiplyScalar(0.5));
}

/** The plain box a bar fills, as a unit cube carried to its place: enough of it to cast its shade. */
export function boxOf({ a, b, width, depth = width }: Timber): THREE.Matrix4 {
  return placeOf(a, b).scale(new THREE.Vector3(width, a.distanceTo(b), depth));
}
/** And the seat's: two boxes crossed, so its corners are cut off as they are rounded. */
export function seatBoxes(top: number): THREE.Matrix4[] {
  const { back, front, depth, thick, corner } = SEAT;
  const w = (back + front) / 2, cut = corner * 0.7;
  return [[w, depth - cut], [w - cut, depth]].map(([x, z]) => new THREE.Matrix4().makeTranslation(0, top - thick / 2, 0).scale(new THREE.Vector3(x, thick, z)));
}

/** The seat's plan (m): a little wider at the front, its corners rounded; and its thickness. */
const SEAT = { back: 0.355, front: 0.395, depth: 0.35, thick: 0.032, corner: 0.042, dish: 0.006 };

/**
 * The seat: two boards, dished where people sat, softened at every edge. One skin: rings from the
 * middle of the top out over the arris, down the edge and in under it, so nothing can open between
 * them. Its front and back edges are the boards' long grain, its sides their ends.
 */
export function seatGeometry(top: number): THREE.BufferGeometry {
  const { back, front, depth, thick, corner, dish } = SEAT;
  // Round the plan from the middle of the left-front corner: each point, its outward direction and which edge it is on.
  const plan: { x: number; z: number; nx: number; nz: number; end: boolean }[] = [];
  const hx = (z: number) => (back + (front - back) * (z / depth + 0.5)) / 2;
  const C = 8, E = 10;
  const quarter = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const;
  const arc = (q: number, from: number, to: number, end: boolean) => {
    const [sx, sz, turn] = quarter[q % 4];
    for (let k = from; k <= to; k++) {
      const t = (turn + k / C) * (Math.PI / 2);
      const z = sz * (depth / 2 - corner) + corner * Math.sin(t);
      plan.push({ x: sx * (hx(sz * (depth / 2 - corner)) - corner) + corner * Math.cos(t), z, nx: Math.cos(t), nz: Math.sin(t), end });
    }
  };
  for (let q = 0; q < 4; q++) {
    // Half this corner, the straight to the next one, half of that: one edge of the seat.
    const end = q % 2 === 1;
    arc(q, C / 2, C, end);
    const from = plan[plan.length - 1];
    const next = plan.length;
    arc(q + 1, 0, C / 2, end);
    const to = plan[next];
    const between = Array.from({ length: E - 1 }, (_, i) => {
      const t = (i + 1) / E;
      return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, nx: from.nx, nz: from.nz, end };
    });
    plan.splice(next, 0, ...between);
  }
  const n = plan.length;
  const pos: number[] = [], uv: number[] = [], wear: number[] = [], index: number[] = [];
  const topUv = (x: number, z: number) => [0.8 * THREE.MathUtils.clamp(x / front + 0.5, 0.004, 0.996), SEAT_V0 + (1 - SEAT_V0) * THREE.MathUtils.clamp(0.5 - z / depth, 0.006, 0.994)];
  /** A ring of the plan drawn in by `inset` (m) or scaled by `s`, at height y. */
  const ring = (y: number, inset: number, s: number, w: number, side: number | null): number => {
    const start = pos.length / 3;
    let along = 0;
    for (const [i, p] of plan.entries()) {
      const x = (p.x - p.nx * inset) * s, z = (p.z - p.nz * inset) * s;
      pos.push(x, y - (side === null && y > top - thick / 2 ? dish * (1 - sm(0.2, 0.97, s)) : 0), z);
      if (side === null) uv.push(...topUv(x, z));
      else if (p.end) uv.push(END_GRAIN.u + 0.02 + side * PER_M, END_GRAIN.v + END_GRAIN.h * (0.5 + 0.98 * (z / depth)));
      else {
        if (i) along += Math.hypot(p.x - plan[i - 1].x, p.z - plan[i - 1].z);
        uv.push(0.13 + along * PER_M, (p.nz > 0 ? 0.06 : 0.31) + side * PER_M);
      }
      wear.push(w);
    }
    return start;
  };
  const loop = (a: number, b: number) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      index.push(a + i, b + i, a + j, a + j, b + i, b + j);
    }
  };
  // The top, from its middle out; over the arris; down the edge (its own wood); under and in.
  const over = 0.0055, under = 0.0025, low = top - thick;
  const middle = pos.length / 3;
  pos.push(0, top - dish, 0);
  uv.push(...topUv(0, 0));
  wear.push(0);
  let last = -1;
  for (const s of [0.12, 0.25, 0.38, 0.5, 0.62, 0.73, 0.83, 0.92, 1]) {
    const r = ring(top, over, s, 0, null);
    if (last < 0) for (let i = 0; i < n; i++) index.push(middle, r + ((i + 1) % n), r + i);
    else loop(r, last);
    last = r;
  }
  for (let k = 1; k <= 4; k++) {
    const t = (k / 4) * (Math.PI / 2);
    const r = ring(top - over * (1 - Math.cos(t)), over * (1 - Math.sin(t)), 1, Math.sin(2 * t), null);
    loop(r, last);
    last = r;
  }
  last = ring(top - over, 0, 1, 0, over);
  const foot = ring(low + under, 0, 1, 0, thick - under);
  loop(foot, last);
  last = ring(low, under, 1, 0.3, thick);
  loop(last, foot);
  last = ring(low, under, 1, 0, null);
  for (const s of [0.6, 0.25]) {
    const r = ring(low, under, s, 0, null);
    loop(r, last);
    last = r;
  }
  for (let i = 0; i < n; i++) index.push(pos.length / 3, last + i, last + ((i + 1) % n));
  pos.push(0, low, 0);
  uv.push(...topUv(0, 0));
  wear.push(0);
  return build(pos, uv, wear, index);
}

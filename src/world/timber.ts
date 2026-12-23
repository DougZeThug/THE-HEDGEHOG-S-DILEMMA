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

/** A closed skin as it is made: its vertices, where each is on the wood and how worn it is, and its triangles. */
class Skin {
  readonly pos: number[] = [];
  readonly index: number[] = [];
  private readonly uv: number[] = [];
  private readonly wear: number[] = [];

  get count() {
    return this.wear.length;
  }

  /** Adds a vertex: its place (m), its place on the wood, and how worn it is there. */
  add(at: readonly [number, number, number], wood: readonly [number, number], wear: number) {
    this.pos.push(...at);
    this.uv.push(...wood);
    this.wear.push(wear);
  }

  /** The last `n` vertices worn this much. */
  worn(n: number, wear: number) {
    this.wear.fill(wear, -n);
  }

  /** Joins two rings of `n` vertices, the second further along. */
  join(a: number, b: number, n: number) {
    for (let i = 0; i < n - 1; i++) this.index.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(this.pos, this.index), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('wear', new THREE.Float32BufferAttribute(this.wear, 1));
    g.setIndex(this.index);
    return g;
  }
}

/** How far an end that is seen is rounded over by hands (m), and how much it is domed. */
const OVER = 0.0055, DOME = 0.0015;

/** The end grain that closes a crown: the rim's ring drawn in to the middle, very slightly domed. */
function endGrain(skin: Skin, rim: number, n: number, y: number, at: [number, number]) {
  const face = skin.count;
  for (const s of [1, 0.55])
    for (let i = 0; i < n; i++) {
      const x = skin.pos[(rim + i) * 3] * s, z = skin.pos[(rim + i) * 3 + 2] * s;
      skin.add([x, y + DOME * (1 - s * s), z], [at[0] + x * PER_M, at[1] + z * PER_M], s === 1 ? 0.2 : 0);
    }
  skin.join(face, face + n, n);
  const mid = skin.count;
  skin.add([0, y + DOME, 0], at, 0);
  for (let i = 0; i < n - 1; i++) skin.index.push(face + n + i, mid, face + n + i + 1);
}

const PLAIN = { taper: 1, ease: 0.0035, bow: 0, crown: false, grain: { u: 0, v: 0 } as Cut, hand: 0 };

/** A bar from a to b, its length along the grain. */
export function timber(o: Timber): THREE.BufferGeometry {
  const { a, b, width, depth = width } = o;
  const { taper, ease, bow, crown, grain, hand } = { ...PLAIN, ...o };
  const len = a.distanceTo(b);
  const noise = makeNoise(Math.round(grain.u * 997 + grain.v * 7919) + 3);
  const rings = Math.max(2, Math.ceil(len / RING));
  const skin = new Skin();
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
    for (const p of outline(hw, hd, Math.max(0.0005, ease - inset * 0.3)))
      skin.add([p.x + dx, y, p.z + dz], [grain.u + dir * t * len * PER_M, grain.v + p.s * PER_M], Math.min(1, p.arris * uneven));
  };
  for (let r = 0; r <= rings; r++) {
    ring((r / rings) * len - len / 2, r / rings, 0);
    if (r) skin.join((r - 1) * n, r * n, n);
  }
  if (crown) {
    // The end: rounded over by hands, its end grain dark.
    const last = rings * n, steps = 3;
    for (let k = 1; k <= steps; k++) {
      const q = (k / steps) * (Math.PI / 2);
      ring(len / 2 + OVER * Math.sin(q), 1, OVER * (1 - Math.cos(q)));
      skin.worn(n, 0.2 * Math.sin(q));
      skin.join(last + (k - 1) * n, last + k * n, n);
    }
    endGrain(skin, last + steps * n, n, len / 2 + OVER, [END_GRAIN.u + END_GRAIN.w * (0.3 + 0.4 * noise.fbm(3.1, 7.7, 2)), END_GRAIN.v + END_GRAIN.h * (0.3 + 0.4 * noise.fbm(9.3, 1.1, 2))]);
  }
  return skin.build().applyMatrix4(placeOf(a, b));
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

/** A point round the seat's plan: where, which way is out, and whether it is on an end of the boards. */
interface PlanPoint {
  x: number;
  z: number;
  nx: number;
  nz: number;
  end: boolean;
}

/** Round the seat's plan, from the middle of its left-front corner. */
function seatPlan(): PlanPoint[] {
  const { back, front, depth, corner } = SEAT;
  const plan: PlanPoint[] = [];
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
  return plan;
}

/** Where a point of the seat's top (or its underside) is on the wood. (Its front edge keeps clear of the legs' half of the atlas, which is darker and would bleed into it as a line.) */
const boards = (x: number, z: number): [number, number] =>
  [0.8 * THREE.MathUtils.clamp(x / SEAT.front + 0.5, 0.004, 0.996), SEAT_V0 + (1 - SEAT_V0) * (0.03 + 0.96 * (0.5 - z / SEAT.depth))];

/** A ring of the seat's plan: at height `y`, drawn in by `inset` (m) or scaled by `s`; `side`: how far down its edge (m; left out on the flat). */
interface SeatRing {
  y: number;
  inset: number;
  s?: number;
  wear?: number;
  side?: number;
  /** Let down into the dish by this much in the middle (m). */
  dish?: number;
}

/**
 * The seat: two boards, dished where people sat, softened at every edge. One skin: rings from the
 * middle of the top out over the arris, down the edge and in under it, so nothing can open between
 * them. Its front and back edges are the boards' long grain, its sides their ends.
 */
export function seatGeometry(top: number): THREE.BufferGeometry {
  const { depth, thick, dish } = SEAT;
  const plan = seatPlan();
  const n = plan.length;
  const skin = new Skin();
  const ring = ({ y, inset, s = 1, wear = 0, side, dish: d = 0 }: SeatRing) => {
    let along = 0;
    for (const [i, p] of plan.entries()) {
      const x = (p.x - p.nx * inset) * s, z = (p.z - p.nz * inset) * s;
      let wood = boards(x, z);
      if (side !== undefined && p.end) wood = [END_GRAIN.u + 0.02 + side * PER_M, END_GRAIN.v + END_GRAIN.h * (0.5 + 0.98 * (z / depth))];
      else if (side !== undefined) {
        if (i) along += Math.hypot(p.x - plan[i - 1].x, p.z - plan[i - 1].z);
        wood = [0.13 + along * PER_M, (p.nz > 0 ? 0.06 : 0.31) + side * PER_M];
      }
      skin.add([x, y - d * (1 - sm(0.2, 0.97, s)), z], wood, wear);
    }
    return skin.count - n;
  };
  const over = (k: number) => {
    const t = (k * Math.PI) / 8;
    return { y: top - OVER * (1 - Math.cos(t)), inset: OVER * (1 - Math.sin(t)), wear: Math.sin(2 * t), dish };
  };
  // The top, from its middle out; over the arris; down the edge (its own wood); under and in.
  const under = 0.0025, low = top - thick;
  const rings: SeatRing[] = [
    ...[0.12, 0.25, 0.38, 0.5, 0.62, 0.73, 0.83, 0.92, 1].map((s) => ({ y: top, inset: OVER, s, dish })),
    // (Worn through on the arris itself: there the top's darker wood is as pale as the edge's, and goes over into it.)
    ...[1, 2].map((k) => over(k)),
    ...[2, 3, 4].map((k) => ({ ...over(k), wear: 0, side: (OVER * Math.PI * (k - 2)) / 8 })),
    { y: low + under, inset: 0, side: thick - under },
    { y: low, inset: under, wear: 0.3, side: thick },
    ...[1, 0.6, 0.25].map((s) => ({ y: low, inset: under, s })),
  ];
  skin.add([0, top - dish, 0], boards(0, 0), 0);
  let last = -1;
  for (const [i, r] of rings.entries()) {
    const at = ring(r);
    // (Where the wood changes, a ring lies on the one before it.)
    const again = r.side !== rings[i - 1]?.side && (r.side === undefined) !== (rings[i - 1]?.side === undefined);
    for (let k = 0; k < n; k++) {
      const next = (k + 1) % n;
      if (last < 0) skin.index.push(0, at + next, at + k);
      else if (!again) skin.index.push(at + k, last + k, at + next, at + next, last + k, last + next);
    }
    last = at;
  }
  for (let i = 0; i < n; i++) skin.index.push(skin.count, last + i, last + ((i + 1) % n));
  skin.add([0, low, 0], boards(0, 0), 0);
  return skin.build();
}

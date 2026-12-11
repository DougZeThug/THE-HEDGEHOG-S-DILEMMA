import type { Marker, Sections, TimelineSource, Values } from './types';

/**
 * A memory's authored timeline (docs/memories.md): its keyframes, sampled. Each track is a list of
 * [position, value] keyframes (seconds); its sections and its sounds are markers. A keyframe's ease
 * shapes the segment that starts at it: soft (an ease in and out) unless it says linear or hold.
 */
export type Key = [position: number, value: number] | [position: number, value: number, ease: 'linear' | 'hold'];

export interface SheetSeed {
  /** `object.prop` → keyframes; a single [0, v] is a static value. */
  tracks: Record<string, Key[]>;
  markers: Marker[];
}

/** A memory's objects: object → prop → [default, min, max]. */
export type Schema = Record<string, Record<string, [number, number, number]>>;

/** One coordinate of a cubic bezier from (0,0) to (1,1) with control points a, b. */
const bez = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;

/** y at x of the curve with control points (x1, y1), (x2, y2): x solved by bisection. */
function cubic(x1: number, y1: number, x2: number, y2: number, x: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (bez(x1, x2, mid) < x) lo = mid;
    else hi = mid;
  }
  return bez(y1, y2, (lo + hi) / 2);
}

/**
 * The segment's curve: the right handle of the key it leaves and the left handle of the key it
 * reaches. Soft is (0.5, 0) out and (0.5, 1) in; straight is (1/3, 1/3) out and (2/3, 2/3) in.
 */
function sample(keys: Key[], p: number): number {
  if (p <= keys[0][0]) return keys[0][1];
  const i = keys.findIndex((k) => k[0] > p) - 1;
  if (i < 0) return keys[keys.length - 1][1];
  const [p0, v0, ease] = keys[i];
  const [p1, v1] = keys[i + 1];
  if (ease === 'hold') return v0;
  const out = ease === 'linear' ? [1 / 3, 1 / 3] : [0.5, 0];
  const into = ease === 'linear' ? [2 / 3, 2 / 3] : [0.5, 1];
  return v0 + (v1 - v0) * cubic(out[0], out[1], into[0], into[1], (p - p0) / (p1 - p0));
}

const SECTION_LABELS = ['active', 'exit', 'residue', 'end'] as const;
const SOUND = /^(sfx|bed|music):/;

/** A memory's timeline as the controller positions it: every prop of its schema, keyed or not. */
export function timeline(seed: SheetSeed, schema: Schema, fallback: { sections: Sections; markers: Marker[] }): TimelineSource {
  const sections = { ...fallback.sections };
  for (const k of SECTION_LABELS) {
    const m = seed.markers.find((x) => x.label === k);
    if (m) sections[k] = m.position;
  }
  const sounds = seed.markers.filter((m) => SOUND.test(m.label)).sort((a, b) => a.position - b.position);
  // (A keyed value is kept inside its prop's range, as authored values always were.)
  const props = Object.entries(schema).flatMap(([obj, ps]) => Object.entries(ps).map(([prop, [def, lo, hi]]) => {
    const keys = seed.tracks[`${obj}.${prop}`]?.map((k) => [k[0], Math.min(hi, Math.max(lo, k[1])), ...k.slice(2)] as Key);
    return { path: `${obj}.${prop}`, keys: keys && keys.length > 1 ? keys : null, value: keys?.[0]?.[1] ?? def };
  }));
  return {
    sections,
    markers: sounds.length ? sounds : fallback.markers,
    at(position: number): Values {
      const out: Values = {};
      for (const p of props) out[p.path] = p.keys ? sample(p.keys, position) : p.value;
      return out;
    },
    dispose() {
      // Nothing to release: the sheet is plain data.
    },
  };
}

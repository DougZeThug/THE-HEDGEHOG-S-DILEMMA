import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MEMORIES } from '../src/memory/defs';
import { compose, weightsFor } from '../src/memory/compose';
import { FILMED, onWall, PAINTED, presenceOf } from '../src/world/living/Bleed';
import { frontOf } from '../src/world/living/Inside';
import { Lighting } from '../src/world/Lighting';
import { ROOM } from '../src/world/layout';
import type { Environment } from '../src/state/Director';

/** What a memory does to the room it plays in (docs/bleed.md). */
type Tracks = Record<string, [number, number, string?][]>;
/** Every authored value of a memory at `t` (straight between keys, held after a 'hold'). */
const valuesAt = (tracks: Tracks, t: number) => Object.fromEntries(Object.entries(tracks).map(([k, ks]) => {
  const i = ks.findIndex(([at]) => t <= at);
  if (i === 0) return [k, ks[0][1]];
  if (i < 0) return [k, ks[ks.length - 1][1]];
  const [a, b] = [ks[i - 1], ks[i]];
  return [k, a[2] === 'hold' ? a[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0])];
}));
const seeds = Object.values(MEMORIES).flatMap((def) => def.variants.map((v) => ({ def, v, tracks: def.seed(v).tracks as Tracks })));

describe("a memory's light in the room", () => {
  it.each(seeds)('$def.id ($v): none before it, none left after it', ({ def, v, tracks }) => {
    for (const t of [0, def.sections.end]) {
      const at = valuesAt(tracks, t);
      expect(presenceOf(at, null)).toBeCloseTo(0, 6);
      // (A film's; the woodland's revisit is a painting on the wall.)
      if (def.living && v !== 'empty') expect(onWall(at)).toBeCloseTo(0, 6);
    }
  });

  it('a film gives more once it is its own light, and nothing when it is let go', () => {
    const v = valuesAt(MEMORIES.almost.seed('film').tracks as Tracks, 10.3);
    expect(presenceOf(v, 0)).toBeGreaterThan(0.2);
    expect(presenceOf(v, 1)).toBeGreaterThan(2 * presenceOf(v, 0));
    expect(presenceOf({ ...v, 'window.presence': 0 }, 1)).toBe(0);
  });

  it.each([['almost', 'film', 20], ['drive', 'film', 8], ['cereal', 'first', 9]] as const)('gentle, it is 0.6 of itself (%s)', (id, v, t) => {
    const at = (gentle: boolean) => presenceOf(compose(valuesAt(MEMORIES[id].seed(v).tracks as Tracks, t), { emerge: 1 }, weightsFor(false, gentle), MEMORIES[id].living), MEMORIES[id].living ? 1 : null);
    expect(at(false)).toBeGreaterThan(0.2);
    expect(at(true) / at(false)).toBeCloseTo(0.6, 6);
  });

  it("the Drive's dark draws in as it goes, and under reduced motion only fades where it is", () => {
    const { seed, sections: S } = MEMORIES.drive;
    const at = (t: number, reduced: boolean) => compose(valuesAt(seed('film').tracks as Tracks, t), { emerge: 1 }, weightsFor(reduced, false), true);
    expect(at(S.residue - 0.5, false)['window.reveal']).toBeLessThan(0.35);
    for (let t = S.exit; t <= S.residue; t += 0.5) expect(at(t, true)['window.reveal']).toBe(1);
    expect(at(S.residue, true)['layer:scene.opacity']).toBe(0);
  });

  it('someone stops outside the door, and the light it gives the room goes down with it', () => {
    const at = (t: number) => presenceOf(valuesAt(MEMORIES.door.seed('approach').tracks as Tracks, t), null);
    expect(at(13.5)).toBeLessThan(0.6 * at(8.5));
    // Passing, they cross it, and it comes back.
    const by = (t: number) => presenceOf(valuesAt(MEMORIES.door.seed('passing').tracks as Tracks, t), null);
    expect(Math.min(by(9.8), by(9.9), by(10))).toBeLessThan(0.7 * by(8.5));
    expect(by(10.8)).toBeGreaterThan(0.9 * by(8.5));
  });

  it('only a night takes light; a shadow play, lit by the room itself, gives none', () => {
    for (const def of Object.values(MEMORIES)) {
      const s = { ...(def.living ? FILMED : PAINTED), ...def.spill };
      expect(s.night > 0, def.id).toBe(def.id === 'drive');
      expect(s.light > 0, def.id).toBe(def.id !== 'shadows');
      expect(s.give, def.id).toBeLessThanOrEqual(0.5);
    }
  });
});

describe('a painting opening over the room', () => {
  it('comes from inside its own edge, only ever outward, and is over all of the room when they are in', () => {
    expect(frontOf(0)).toBeLessThan(0);
    for (let e = 0; e < 1; e += 0.01) expect(frontOf(e + 0.01)).toBeGreaterThanOrEqual(frontOf(e));
    // Up to about its edge while it becomes its own light, and on the ceiling before it fills the view.
    expect(frontOf(0.5)).toBeLessThan(0);
    expect(frontOf(0.8)).toBeGreaterThan(0.5);
    expect(frontOf(1)).toBeGreaterThan(Math.hypot(2 * ROOM.halfW, ROOM.height, 2 * ROOM.halfD) + 1);
  });
});

describe('the room giving way to it', () => {
  const env = { lightIntensity: 1, lightWarmth: 0, shadowDrift: 0, chairGlow: 0 } as Environment;
  const room = () => {
    const l = new Lighting('low');
    Object.assign(l.score, { key: 1, area: 1, hemi: 1, glow: 1 });
    return l;
  };
  const run = (l: Lighting, from: number, seconds: number) => {
    let step = 0;
    for (let t = from; t < from + seconds; t += 0.05) {
      const was = l.roomLight;
      l.update(0.05, env, t, new THREE.Vector3());
      step = Math.max(step, Math.abs(l.roomLight - was));
    }
    return step;
  };

  it('goes down a little at a time, and comes back; the look of the room stays with it', () => {
    const l = room();
    run(l, 0, 2);
    const { lit } = l, area = l.area.intensity;
    l.giveWay = 0.5;
    expect(run(l, 2, 5)).toBeLessThan(0.06);
    expect(l.roomLight).toBeCloseTo(0.5, 2);
    expect(l.area.intensity / area).toBeCloseTo(0.5, 2);
    expect(l.lit).toBe(lit);
    l.giveWay = 0;
    expect(run(l, 7, 5)).toBeLessThan(0.06);
    expect(l.roomLight).toBeCloseTo(1, 2);
  });

  it('is never dimmed twice: a memory that takes the room down itself has the lower of the two', () => {
    const l = room();
    run(l, 0, 2);
    l.dimToChair(0.6, 30, 2);
    l.giveWay = 0.3;
    run(l, 2, 6);
    expect(l.roomLight).toBeCloseTo(0.6, 2);
    l.cancelDim();
    expect(l.roomLight).toBe(1);
  });
});

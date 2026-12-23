import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { MEMORIES } from '../src/memory/defs';
import { compose, weightsFor } from '../src/memory/compose';
import { TURNS } from '../src/world/living/turn';
import { turnImages } from '../src/world/living/turn/head';
import { letsGo, type Look, type Watching } from '../src/world/living/watching';

/** The room turned into each memory's own place (docs/entrances.md). */
type Tracks = Record<string, [number, number, string?][]>;
const valueAt = (keys: [number, number, string?][], t: number) => {
  const i = keys.findIndex(([at]) => t <= at);
  if (i === 0) return keys[0][1];
  if (i < 0) return keys[keys.length - 1][1];
  const [a, b] = [keys[i - 1], keys[i]];
  return a[2] === 'hold' && t < b[0] ? a[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
};
const played = Object.values(MEMORIES).flatMap((def) => def.variants.map((v) => ({ def, v, tracks: def.seed(v).tracks as Tracks })));

describe('the room becomes the place a memory is of', () => {
  it('every memory has its own, unlike any other', () => {
    expect(Object.keys(TURNS).sort()).toEqual(Object.keys(MEMORIES).sort());
    expect(new Set(Object.values(TURNS).map((t) => t.glsl)).size).toBe(Object.keys(MEMORIES).length);
  });

  it.each(played)('$def.id ($v): the plain room before it and after it, and the whole of its place between', ({ def, tracks }) => {
    const [into, back] = [tracks['turn.in'], tracks['turn.out']];
    for (const t of [0, 1]) expect(valueAt(into, t)).toBe(0);
    expect(valueAt(back, def.sections.end)).toBe(1);
    let was = 0;
    for (let t = 0; t <= def.sections.end; t += 0.1) {
      const now = valueAt(into, t);
      expect(now).toBeGreaterThanOrEqual(was - 1e-9);
      was = now;
    }
    expect(was).toBe(1);
    // It has all come before any of it goes.
    expect(back[0][0]).toBeGreaterThan(into[into.length - 1][0] + 4);
  });

  it.each(played.filter(({ tracks }) => tracks['scene.immerse']?.some(([, v]) => v === 1)))('$def.id ($v): it is all there before the picture opens, and still there as they come back out', ({ tracks }) => {
    const open = tracks['scene.immerse'];
    const opens = open.find(([, v]) => v === 0.68)![0], out = open.filter(([, v]) => v === 1).pop()![0];
    expect(valueAt(tracks['turn.in'], opens)).toBe(1);
    // (0.72: the picture is back within its own edge, and the room is seen round it.)
    const seen = open.find(([t, v]) => t > out && v === 0.72)![0];
    expect(valueAt(tracks['turn.out'], seen)).toBe(0);
  });

  it.each(played)('$def.id ($v): its images are there, at both sizes, and its program asks for each', ({ def, v }) => {
    const turn = TURNS[def.id];
    const images = turnImages(turn, v !== def.variants[0]);
    expect(Object.keys(images)).toEqual(Object.keys(turn.images));
    for (const [name, file] of Object.entries(images)) {
      expect(turn.glsl).toMatch(new RegExp(`uniform sampler2D [^;]*\\b${name}\\b`));
      for (const size of ['', '@low']) expect(existsSync(join('public/memories', def.art, `${file}${size}.webp`)), `${def.art}/${file}${size}`).toBe(true);
    }
    for (const name of turn.data ?? []) expect(Object.keys(turn.images)).toContain(name);
    expect(turn.glsl).toContain('vec4 turned( Place s, vec3 room )');
    expect(turn.glsl).toContain('vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room )');
  });

  it('let go early, it turns back as it does at the end, and never forward again', () => {
    const at = (exit: number) => compose({ 'turn.in': 0.8, 'turn.out': 0 }, { emerge: 1, exit }, weightsFor(false, false), true);
    expect(at(1)['turn.out']).toBe(0);
    let was = 0;
    for (let i = 20; i >= 0; i--) {
      const v = at(i / 20);
      expect(v['turn.in']).toBe(0.8);
      expect(v['turn.out']).toBeGreaterThanOrEqual(was);
      was = v['turn.out'];
    }
    expect(was).toBe(1);
  });
});

describe('looking round it', () => {
  const fresh = (): Watching => ({ away: false, awayFor: 0, watched: 0, from: Infinity });
  const look = (o: Partial<Look>): Look => ({ angle: 0, half: 0.4, dist: 3, turned: 0, ...o });
  const hold = (w: Watching, l: Look, seconds: number, o = { early: false, touch: false }) => {
    for (let t = 0; t < seconds; t += 0.1) {
      const why = letsGo(w, l, 0.1, o);
      if (why) return { why, after: t };
    }
    return null;
  };

  it('in the plain room, looking away lets it go after 2 s (3 on a touch screen, 6 before it is seen)', () => {
    const away = look({ angle: 2 });
    expect(hold(fresh(), away, 9)!.after).toBeCloseTo(2, 0);
    expect(hold(fresh(), away, 9, { early: false, touch: true })!.after).toBeCloseTo(3, 0);
    expect(hold(fresh(), away, 9, { early: true, touch: false })).toMatchObject({ why: 'look-away' });
    expect(hold(fresh(), away, 5.5, { early: true, touch: false })).toBeNull();
    expect(hold(fresh(), look({ angle: 2, dist: 5 }), 9)).toMatchObject({ why: 'walk-away', after: 0 });
  });

  it('once the room has turned, they may look anywhere in it for as long as they like, and it is watched', () => {
    const w = fresh();
    expect(hold(w, look({ angle: Math.PI, turned: 1 }), 60)).toBeNull();
    expect(w.watched).toBeGreaterThan(59);
    expect(w.away).toBe(true); // (their back is to its picture: it doesn't take them in)
    // From the far side of the room too, if that is where they stood.
    expect(hold(fresh(), look({ angle: Math.PI, dist: 5.4, turned: 1 }), 60)).toBeNull();
  });

  it('walking off, their back to it, still lets it go', () => {
    const w = fresh();
    hold(w, look({ dist: 3, turned: 1 }), 1);
    expect(hold(w, look({ dist: 5, angle: 2.4, turned: 1 }), 9)).toMatchObject({ why: 'walk-away' });
  });

  it('stepping back to see it, then looking round from there, does not', () => {
    const w = fresh();
    hold(w, look({ dist: 3, turned: 1 }), 1);
    expect(hold(w, look({ dist: 5, turned: 1 }), 30)).toBeNull();
    expect(hold(w, look({ dist: 5, angle: 2.4, turned: 1 }), 30)).toBeNull();
  });

  it('someone who was walking off before the room turned is let go, though they began it from across the room', () => {
    const w = fresh();
    hold(w, look({ dist: 4 }), 1);
    expect(hold(w, look({ dist: 4.3, angle: 2.4 }), 1, { early: true, touch: false })).toBeNull();
    expect(hold(w, look({ dist: 5.6, angle: 2.4, turned: 1 }), 9)).toMatchObject({ why: 'walk-away' });
    const far = fresh();
    hold(far, look({ dist: 5.4, turned: 1 }), 1);
    expect(hold(far, look({ dist: 5.9, angle: 2.4, turned: 1 }), 9)).toMatchObject({ why: 'walk-away' });
  });

  it('half turned back, it is a picture on a wall again', () => {
    expect(hold(fresh(), look({ angle: 2, turned: 0.4 }), 9)).toMatchObject({ why: 'look-away' });
  });
});

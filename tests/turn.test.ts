import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { DRIVE_BEATS, FILM_AT, FILM_BEATS, MEMORIES, SHADOWS_AT, SHADOWS_BEATS, THINGS_AT, THINGS_BEATS, WOODLAND_FILM } from '../src/memory/defs';
import { leaveEnv } from '../src/memory/behaviours';
import { compose, weightsFor } from '../src/memory/compose';
import { coverQuad, lensTo, projectQuad } from '../src/world/living/Immersion';
import { colourLeft, TURNS } from '../src/world/living/turn';
import { turnImages } from '../src/world/living/turn/head';
import { letsGo, type Look, type Watching } from '../src/world/living/watching';
import { RoomTurn } from '../src/world/living/RoomTurn';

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
    for (const t of [0, 0.7]) expect(valueAt(into, t)).toBe(0);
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
    // (0.68: from there on it opens; and on the way back it is within its own edge again, the room seen round it.)
    const opens = open.find(([, v]) => v === 0.68)![0], covers = open.find(([, v]) => v === 1)![0], out = open.filter(([, v]) => v === 1).pop()![0];
    const seen = open.find(([t, v]) => t > out && v === 0.68)![0];
    expect(valueAt(tracks['turn.in'], opens)).toBe(1);
    expect(valueAt(tracks['turn.out'], seen)).toBe(0);
    // The pace (the artist, 2026-12-24: "more build up, room to breath, and ease out"): they stand in
    // it, whole, a while; the opening takes its time; so does the way back; and what goes, goes slowly.
    const full = tracks['turn.in'].find(([, v]) => v === 1)![0], takes = open.filter(([t, v]) => t < covers && v === 0).pop()![0];
    expect(opens - full).toBeGreaterThanOrEqual(1.4);
    expect(covers - opens).toBeGreaterThanOrEqual(3);
    expect(seen - out).toBeGreaterThanOrEqual(3);
    // Before they are taken their look is their own, and their body has come less than a third of the way.
    const body = valueAt(tracks['scene.approach'], takes), eased = Math.pow(body * body * (3 - 2 * body), 1.3);
    expect(takes).toBeGreaterThanOrEqual(full);
    expect(eased).toBeLessThan(1 / 3);
    const back = tracks['turn.out'];
    expect(back[back.length - 1][0] - back[0][0]).toBeGreaterThanOrEqual(5);
  });

  it('what a screen reader tells only those inside is told once they are, or nobody hears it', () => {
    for (const { def, v, tracks } of played.filter((p) => p.tracks['scene.immerse']?.some(([, x]) => x === 1)))
      for (const line of (def.announce?.(v) ?? []).filter((l) => l.inside)) expect(valueAt(tracks['scene.immerse'], line.at), `${def.id}: ${line.text}`).toBeGreaterThan(0.84);
  });

  it('someone who was looking elsewhere may still be taken in, but never over what a film is about to do', () => {
    // (The first thing in each that a move over it would spoil: a cut, or a beat.)
    const first: Record<string, number> = {
      woodland: WOODLAND_FILM.shots.close, almost: FILM_AT + FILM_BEATS.touch, things: THINGS_AT + THINGS_BEATS.lift,
      shadows: SHADOWS_AT + SHADOWS_BEATS.meet, drive: DRIVE_BEATS.hands,
    };
    for (const { def, tracks } of played.filter((p) => p.tracks['scene.immerse']?.some(([, v]) => v === 1))) {
      const takes = tracks['scene.immerse'].filter(([, v]) => v === 0)[1][0];
      expect(def.takesUntil!, def.id).toBeGreaterThan(takes + 2);
      expect(def.takesUntil! + 3, def.id).toBeLessThanOrEqual(first[def.id]);
    }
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
    // (Its picture in 3 s; the room, that is all round them, in 5.)
    const at = (since: number) => compose({ 'turn.in': 0.8, 'turn.out': 0 }, { emerge: 1, ...leaveEnv(since, { mode: 'interrupt', seconds: 3, all: 5 }) }, weightsFor(false, false), true);
    expect(at(0)['turn.out']).toBe(0);
    let was = 0;
    for (let t = 0; t <= 5; t += 0.25) {
      const v = at(t);
      expect(v['turn.in']).toBe(0.8);
      expect(v['turn.out']).toBeGreaterThanOrEqual(was);
      // (Never much of it at once.)
      expect(v['turn.out'] - was).toBeLessThan(0.1);
      was = v['turn.out'];
    }
    expect(was).toBe(1);
  });
});

describe('nothing shows where the picture meets the room', () => {
  const PICTURE = new THREE.Object3D();
  PICTURE.position.set(0, 1.5, -3);
  PICTURE.scale.set(3.2, 1.8, 1);
  /** Someone before the wall, not quite facing it. */
  const eye = (aspect: number) => {
    const c = new THREE.PerspectiveCamera(60, aspect, 0.05, 60);
    c.position.set(0.7, 1.45, 0.4);
    c.lookAt(-0.2, 1.3, -3);
    c.updateMatrixWorld();
    return c;
  };
  const four = () => [0, 1, 2, 3].map(() => new THREE.Vector2());

  it.each([[16 / 9], [390 / 844], [2.4]])('the lens takes the room with the picture: every corner of it lands where the picture\'s does (aspect %f)', (aspect) => {
    const camera = eye(aspect), from = projectQuad(PICTURE, camera, four())!;
    const to = coverQuad(aspect, 16 / 9).map((c, i) => from[i].clone().lerp(c, 0.6));
    // Two things on one line of sight.
    const [near, beyond] = [0.5, 0.9].map((k) => camera.position.clone().lerp(new THREE.Vector3(0.4, 0.8, -4), k));
    lensTo(camera, from, to);
    projectQuad(PICTURE, camera, four())!.forEach((c, i) => {
      expect(c.x).toBeCloseTo(to[i].x, 5);
      expect(c.y).toBeCloseTo(to[i].y, 5);
    });
    // What was in front of something still is, and none of it is cut off by the far plane.
    const [a, b] = [near.project(camera).z, beyond.project(camera).z];
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(1);
    // And the way back through it, that the room's own light is found by, is the same lens.
    const there = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.projectionMatrixInverse).elements;
    new THREE.Matrix4().elements.forEach((v, i) => expect(there[i]).toBeCloseTo(v, 4));
  });

  it('a lens with nowhere to go is the one it was', () => {
    const camera = eye(16 / 9), from = projectQuad(PICTURE, camera, four())!, p = new THREE.Vector3(1, 0.3, -2.5);
    const was = p.clone().project(camera);
    lensTo(camera, from, from.map((c) => c.clone()));
    const now = p.clone().project(camera);
    expect(now.x).toBeCloseTo(was.x, 5);
    expect(now.y).toBeCloseTo(was.y, 5);
  });

  it('where the room paints the picture itself, its colour has left the plaster first, and is not there on the way back', () => {
    const bare = Object.keys(TURNS).filter((id) => TURNS[id].bare);
    expect(bare.sort()).toEqual(['shadows', 'woodland']);
    for (const id of bare) {
      expect(colourLeft(id, 0)).toBe(1);
      expect(colourLeft(id, TURNS[id].bare!)).toBe(0);
      expect(colourLeft(id, 1)).toBe(0);
    }
    for (const id of Object.keys(TURNS).filter((k) => !bare.includes(k))) expect(colourLeft(id, 1)).toBe(1);
  });

  it('on a later visit to the woodland its picture comes with the paint round it, never alone under the pencil', () => {
    const tracks = MEMORIES.woodland.seed('empty').tracks as Tracks;
    // (The pencil is the first half of the way in: src/world/living/turn/woodland.ts, `grown`.)
    expect(valueAt(tracks['turn.in'], tracks['window.reveal'][0][0])).toBeGreaterThan(0.5);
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

describe('the pass that draws it', () => {
  it('lets go of everything a memory lent it, and asks for the room\'s depth only while it needs it', () => {
    const drawn = new THREE.WebGLRenderTarget(4, 4), pass = new RoomTurn(drawn, new THREE.Texture());
    const image = new THREE.Texture(), film = new THREE.Texture(), group = new THREE.Group();
    const held = () => {
      const all = [...(pass as unknown as { turns: Map<string, { mat: THREE.ShaderMaterial }> }).turns.values()];
      return all.flatMap(({ mat }) => Object.values(mat.uniforms).map((u) => u.value as unknown)).filter((v) => v === image || v === film).length;
    };
    const frame = (turn: number, back: number) => pass.set({
      id: 'woodland', images: Object.fromEntries(Object.keys(TURNS.woodland.images).map((k) => [k, image])), turn, back, beat: 0, amount: 1, after: 0, time: 9, reduced: false,
      group, rect: { cx: 0, cy: 1.5, w: 3, h: 1.7 }, scene: film, view: new THREE.Vector4(0, 0, 1, 1), open: 0, camera: new THREE.PerspectiveCamera(), room: { halfW: 3, halfD: 3 },
    });
    frame(0, 0);
    expect([pass.enabled, drawn.resolveDepthBuffer, held()]).toEqual([false, false, 0]);
    frame(0.5, 0);
    expect([pass.enabled, drawn.resolveDepthBuffer]).toEqual([true, true]);
    expect(held()).toBeGreaterThan(Object.keys(TURNS.woodland.images).length);
    frame(1, 1);
    expect([pass.enabled, drawn.resolveDepthBuffer]).toEqual([false, false]);
    pass.off();
    expect(held()).toBe(0);
  });
});

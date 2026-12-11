import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { WASH, washInputs, washOf } from '../src/world/living/wash';
import { MemoryWindow } from '../src/world/MemoryWindow';
import { compose, FULL, weightsFor } from '../src/memory/compose';
import { coverQuad, squareToQuad, visiblePart } from '../src/world/living/Immersion';
import { useInitialState, sheetSource } from '../src/memory/theatre';
import { memorySchema } from '../src/memory/sheets';
import { CUT as CUT_AT, MEMORIES, SHOTS, WOODLAND as WOODLAND_DEF, WOODLAND_FILM, sheetId } from '../src/memory/defs';
import { FilmScene } from '../src/memory/living/FilmScene';
import { WOODLAND_FILM_SPEC, closeCover } from '../src/memory/living/woodlandFilm';
import { SCENE_MEMORIES } from '../src/content/memories';
import { MemoryPlaybackController } from '../src/memory/MemoryPlaybackController';
import { renderCicadas, renderWoods, cicada, midPhrases, RATE, TIMES } from '../src/memory/synthWoods';
import state from '../src/memory/theatre-state.json';
import manifest from '../public/memories/woodland/manifest.json';

// The woodland memory (docs/reviews/2026-10-woodland.md): its people's involuntary life, the
// rules it composes by, the way into it, and its ending: a cut, on one frame. Since 2026-10-24 the
// afternoon plays a film (scripts/woodland-film/); the painted rig it played before is kept
// (dormant), and what is tested of it here is the rig itself, on its own 53 s timeline (`RIG`).
/** The film's frame at a timeline's values (src/memory/living/FilmScene.ts `frameAt`). */
const frameOf = (v: Record<string, number>) => Math.max(0, Math.min(WOODLAND_FILM.frames - 1, Math.floor((v['scene.film'] ?? 0) * WOODLAND_FILM.fps + 1e-6)));

describe('a living memory composes in order', () => {
  const base = { 'scene.immerse': 1, 'scene.people': 1, 'layer:scene.opacity': 1, 'window.reveal': 1, 'window.presence': 1 };
  it('let go early: the people first, then the way in reverses, the wall painting last', () => {
    const at = (exit: number) => compose(base, { emerge: 1, exit, dissolve: 0.4 }, FULL, true);
    const mid = at(0.6);
    expect(mid['scene.people']).toBeLessThan(0.2);
    expect(mid['scene.immerse']).toBeGreaterThan(0.6);
    expect(mid['layer:scene.opacity']).toBe(1);
    const late = at(0.2);
    expect(late['scene.immerse']).toBe(0);
    expect(late['layer:scene.opacity']).toBeGreaterThan(0.4);
    // Its withdrawal is authored: the dissolve doesn't take its colour.
    expect(at(1)['window.reveal']).toBe(1);
  });
  it('gentle intensity still goes all the way in', () => {
    expect(compose(base, { emerge: 1, exit: 1 }, { ...FULL, presence: 0.6 }, true)['scene.immerse']).toBe(1);
  });
});

describe('the way in: one homography from the wall to the view', () => {
  it('maps the painting square to its quad, corner for corner', () => {
    const q = [new THREE.Vector2(0.2, 0.3), new THREE.Vector2(0.7, 0.25), new THREE.Vector2(0.75, 0.8), new THREE.Vector2(0.15, 0.7)];
    const m = squareToQuad(q);
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => {
      const p = new THREE.Vector3(u, v, 1).applyMatrix3(m);
      expect(p.x / p.z).toBeCloseTo(q[i].x, 6);
      expect(p.y / p.z).toBeCloseTo(q[i].y, 6);
    });
  });
  it('covers any screen, keeping the focus as central as the painting allows', () => {
    for (const aspect of [0.46, 0.75, 1.33, 1.78, 2.33]) {
      const c = coverQuad(aspect, 16 / 9, [0.37, 0.5]);
      expect(c[0].x).toBeLessThanOrEqual(0);
      expect(c[0].y).toBeLessThanOrEqual(0);
      expect(c[2].x).toBeGreaterThanOrEqual(1);
      expect(c[2].y).toBeGreaterThanOrEqual(1);
    }
    // Upright, only a column of it is seen: the one with the two of them.
    const up = coverQuad(0.46, 16 / 9, [0.37, 0.5]);
    const inv = squareToQuad(up).invert();
    const v = visiblePart(inv, new THREE.Vector3(0.5, 0.5, 1), new THREE.Vector4());
    expect(v.z).toBeLessThan(0.35);
    expect(v.x).toBeLessThan(0.37);
    expect(v.x + v.z).toBeGreaterThan(0.37);
  });
});

describe('the ending: a cut, on one frame', () => {
  useInitialState(state as never);
  const def = MEMORIES.woodland;
  const src = sheetSource(sheetId('woodland', 'afternoon'), memorySchema(def.layers, true), { sections: def.sections, markers: def.markers });
  const CUT = CUT_AT;
  const F = WOODLAND_FILM;
  /** The film's frame where the dusk begins (its fourth shot's first). */
  const DUSK = Math.round((F.shots.dusk - F.at) * F.fps);

  it("the afternoon and the two of them until it; the same place later, empty, from it: the film's own cut", () => {
    expect(CUT).toBe(F.shots.dusk);
    expect(DUSK).toBe(504);
    const before = src.at(CUT - 1 / 60);
    const after = src.at(CUT);
    expect(frameOf(before)).toBe(DUSK - 1);
    expect(frameOf(after)).toBe(DUSK);
    // (What reads the cut, the captions over the dusk: held, never in between.)
    expect(before['scene.after']).toBe(0);
    expect(after['scene.after']).toBe(1);
    for (let t = CUT - 2; t < CUT + 2; t += 1 / 60) expect([0, 1]).toContain(src.at(t)['scene.after']);
    // The view doesn't move across it: inside before and after.
    expect(before['scene.immerse']).toBe(1);
    expect(after['scene.immerse']).toBe(1);
  });

  it('seeking back across it brings them back; forward past it, they are gone', () => {
    expect(frameOf(src.at(CUT + 5))).toBeGreaterThanOrEqual(DUSK);
    expect(frameOf(src.at(CUT - 5))).toBeLessThan(DUSK);
    expect(src.at(CUT + 0.5)['scene.after']).toBe(1);
    expect(src.at(10)['scene.after']).toBe(0);
  });

  it('the empty clearing is held 6–8 s before the way out begins', () => {
    const exit = src.sections.exit;
    expect(exit - CUT).toBeGreaterThanOrEqual(6);
    expect(exit - CUT).toBeLessThanOrEqual(8);
    expect(src.at(exit - 0.01)['scene.immerse']).toBe(1);
    expect(src.at(exit + 2)['scene.immerse']).toBeLessThan(1);
  });

  it('played through the controller, the film runs on one clock: every frame once, in order, the cut on a single step', () => {
    // (Held as the room holds it: src/memory/runtime.ts. Held longer, it waits before its exit, the
    // film on the frame it has reached, and plays its last half second on the way out.)
    const c = new MemoryPlaybackController({ timeline: src, weights: FULL, reduced: false, entrance: 2, sways: [], exit: def.exit, maxHold: Math.max(def.maxHold, src.sections.exit), tail: 0, living: true });
    c.start();
    let prev = 0, flips = 0, last = -1, back = 0, skipped = 0;
    // (At 48 steps a second, two to a frame: no frame of the film may be passed over.)
    for (let t = 0; t < 46; t += 1 / 48) {
      const f = c.step(1 / 48)!;
      const p = f.final['scene.after'];
      if (p !== prev) flips++;
      prev = p;
      const k = frameOf(f.final);
      if (k < last) back++;
      if (last >= 0 && k > last + 1) skipped++;
      last = k;
    }
    expect(flips).toBe(1);
    expect(back).toBe(0);
    expect(skipped).toBe(0);
    expect(last).toBe(F.frames - 1);
    c.dispose(0);
  });

  it("let go early, the room's writing under the painting comes back as the painting goes, never after it", () => {
    // A line inside the painting where the colour has come.
    const box = { x: 0.2, y: 0.1, w: 1, h: 0.1 }, painting = { cx: 0, cy: 0, w: 3.2, h: 1.8 };
    for (const at of [7, 20]) {
      const c = new MemoryPlaybackController({ timeline: src, weights: FULL, reduced: false, entrance: 2, sways: [], exit: def.exit, maxHold: 60, tail: 0, living: true });
      c.start();
      for (let t = 0; t < at; t += 1 / 60) c.step(1 / 60);
      c.release('interrupt');
      let prev: number | null = null, gone = false;
      for (let k = 0; k < 60 * 12; k++) {
        const f = c.step(1 / 60);
        if (!f || f.state === 'complete') break;
        const presence = f.final['window.presence'] ?? 1;
        const w = washed(box, painting, () => 0.2, f.final);
        if (presence <= 0.02) (gone = true), expect(w, `${at} s, let go`).toBeLessThanOrEqual(0.02);
        if (prev !== null) expect(Math.abs(w - prev)).toBeLessThanOrEqual(0.1);
        prev = w;
      }
      expect(gone).toBe(true);
      c.dispose(0);
    }
  });

  it("played through, the writing stays a trace while the pencil stays, the colour gone, and comes back with the plaster", () => {
    const box = { x: 0.2, y: 0.1, w: 1, h: 0.1 }, painting = { cx: 0, cy: 0, w: 3.2, h: 1.8 };
    // (Held to the hold point and a little past it: then the memory ends as it was made to.)
    const c = new MemoryPlaybackController({ timeline: src, weights: FULL, reduced: false, entrance: 2, sways: [], exit: def.exit, maxHold: src.sections.exit + 1, tail: 0, living: true });
    c.start();
    let prev: number | null = null, coloured = false, pencilOnly = 0, plaster = 0;
    for (let k = 0; k < 60 * 80; k++) {
      const f = c.step(1 / 60);
      if (!f || f.state === 'complete') break;
      const reveal = f.final['window.reveal'] ?? 0, sketch = f.final['window.sketch'] ?? 0;
      const w = washed(box, painting, () => 0.2, f.final);
      if (reveal >= 0.99) coloured = true;
      // The colour gone, the pencil still there: the writing still a trace.
      if (coloured && reveal <= 0.01 && sketch >= 0.99) pencilOnly++, expect(w).toBeGreaterThanOrEqual(WASH * 0.99);
      // The pencil gone after it: the writing back, whole.
      if (coloured && sketch <= 0.01) plaster++, expect(w).toBeLessThanOrEqual(0.01);
      if (prev !== null) expect(Math.abs(w - prev)).toBeLessThanOrEqual(0.1);
      prev = w;
    }
    expect(pencilOnly).toBeGreaterThan(60);
    expect(plaster).toBeGreaterThan(0);
    c.dispose(0);
  });
});

/** As the App washes the writing (src/App.ts, `washUnderPainting`), from a frame's values. */
function washed(box: { x: number; y: number; w: number; h: number }, painting: { cx: number; cy: number; w: number; h: number }, colourAt: (u: number, v: number) => number, final: Record<string, number>) {
  const hold = Math.min(final['window.sketch'] ?? 0, final['window.wash'] ?? 0);
  return washOf(box, painting, colourAt, final['window.reveal'] ?? 0, final['window.presence'] ?? 1, hold);
}

describe("the room's writing under a living memory's painting", () => {
  const painting = { cx: 0, cy: 0, w: 3.2, h: 1.8 };
  const coloured = () => 0.3;
  it('goes to a trace where the colour has come, only as far as the painting is there', () => {
    expect(washOf({ x: 0, y: 0, w: 1, h: 0.1 }, painting, coloured, 1, 1)).toBeCloseTo(WASH, 6);
    expect(washOf({ x: 0, y: 0, w: 1, h: 0.1 }, painting, coloured, 0.1, 1)).toBe(0);
    expect(washOf({ x: 0, y: 0, w: 1, h: 0.1 }, painting, coloured, 1, 0.6)).toBeCloseTo(WASH * 0.6, 6);
    expect(washOf({ x: 0, y: 0, w: 1, h: 0.1 }, painting, coloured, 1, 0)).toBe(0);
  });
  it('a line partly over the painting goes all the way; one off it, or above or below it, not at all', () => {
    // Its middle just past the painting's right edge (1.6 m from the centre): two of its five
    // points on it. (Washed by that share, the part over the picture still read: QA, 2026-10-21.)
    expect(washOf({ x: 1.65, y: 0, w: 1, h: 0.1 }, painting, coloured, 1, 1)).toBeCloseTo(WASH, 6);
    expect(washOf({ x: 3, y: 0, w: 1, h: 0.1 }, painting, coloured, 1, 1)).toBe(0);
    expect(washOf({ x: 0, y: 1.2, w: 1, h: 0.1 }, painting, coloured, 1, 1)).toBe(0);
  });
  it('a block of lines whose middle is off the painting, with a line across it, goes all the way', () => {
    // Its middle 5 cm below the painting's bottom edge (0.9 m below its centre), its top line on it
    // ("I wanted you to" across the kitchen table: the cinematic director's review, 2026-10-21).
    expect(washOf({ x: 0, y: -0.95, w: 1, h: 0.3 }, painting, coloured, 1, 1)).toBeCloseTo(WASH, 6);
    // Its letters all below the edge: kept.
    expect(washOf({ x: 0, y: -1.1, w: 1, h: 0.3 }, painting, coloured, 1, 1)).toBe(0);
  });
  it('a line goes as soon as the colour comes to any of it, a little ahead of it, not once it has crossed it', () => {
    // The colour comes from the left: the line's left end (u 0.2) at 0.28, its right (u 0.8) at 0.76.
    const fromLeft = (u: number) => 0.12 + 0.8 * u;
    const box = { x: 0, y: 0, w: 2.4, h: 0.1 };
    const at = (reveal: number) => washOf(box, painting, fromLeft, reveal, 1);
    expect(at(0.14)).toBe(0);
    expect(at(0.22)).toBeGreaterThan(0);
    // Its left end coloured (0.28), its right far from it: the whole line gone.
    expect(at(0.32)).toBeCloseTo(WASH, 6);
    // (No caption over the colour: a line half washed, words still read over the two of them.)
    for (let r = 0.14; r < 1; r += 0.01) expect(at(r + 0.01)).toBeGreaterThanOrEqual(at(r));
  });
  it('held, it stays a trace after the colour has gone, as far as it is held and the painting is there', () => {
    const box = { x: 0, y: 0, w: 1, h: 0.1 };
    expect(washOf(box, painting, coloured, 0, 1, 1)).toBeCloseTo(WASH, 6);
    expect(washOf(box, painting, coloured, 0, 1, 0.5)).toBeCloseTo(WASH * 0.5, 6);
    expect(washOf(box, painting, coloured, 0, 0.5, 1)).toBeCloseTo(WASH * 0.5, 6);
    expect(washOf(box, painting, coloured, 0, 1, 0)).toBe(0);
    // Off the painting, held or not, it is never washed.
    expect(washOf({ x: 3, y: 0, w: 1, h: 0.1 }, painting, coloured, 0, 1, 1)).toBe(0);
  });
});

describe("which memories lie under the room's writing (the App's wiring, through washInputs)", () => {
  // (The committed timelines: the state was set for the cut's tests, above.)
  const box = { x: 0.2, y: 0.1, w: 1, h: 0.1 }, painting = { cx: 0, cy: 0, w: 3.2, h: 1.8 };
  const scenes = manifest.living as Record<string, unknown>;
  // Played as the App plays a memory (src/memory/runtime.ts, LivingMemory), to its end, its
  // writing washed as the App washes it (src/App.ts, washUnderPainting).
  const play = (id: string, variant: string, gentle = false) => {
    const def = MEMORIES[id];
    const src = sheetSource(sheetId(id, variant), memorySchema(def.layers, def.living), { sections: def.sections, markers: def.markers });
    const scene = def.living && scenes[variant] ? { colourAt: () => 0.2 } : null;
    const c = new MemoryPlaybackController({ timeline: src, weights: weightsFor(false, gentle), reduced: false, entrance: Math.min(2, src.sections.active * 0.4), sways: def.sways, exit: def.exit, maxHold: Math.max(def.maxHold, src.sections.exit), tail: def.tail, living: !!scene });
    c.start();
    const frames: { t: number; w: number; state: string; pos: number }[] = [];
    for (let k = 0; k < 60 * 120; k++) {
      // (Its last frame is the residue's; then it completes, and gives no frame.)
      const f = c.step(1 / 60);
      if (!f) break;
      const m = washInputs(def, scene, f.final, c.weights.presence);
      frames.push({ t: f.t, w: m ? washOf(box, painting, m.colourAt, m.reveal, m.presence, m.hold) : 0, state: f.state, pos: f.position });
    }
    const complete = c.state === 'complete';
    c.dispose(0);
    return Object.assign(frames, { complete });
  };

  it('every other memory keeps its words, on every frame of every variant', () => {
    let played = 0;
    for (const def of Object.values(MEMORIES)) {
      if (def.living) continue;
      for (const v of def.variants) {
        expect(washInputs(def, null, { 'window.reveal': 1, 'window.presence': 1, 'window.sketch': 1, 'window.wash': 1 })).toBeNull();
        const frames = play(def.id, v);
        expect(frames.complete, `${def.id}-${v}`).toBe(true);
        expect(Math.max(...frames.map((x) => x.w)), `${def.id}-${v}`).toBe(0);
        played++;
      }
    }
    expect(played).toBeGreaterThanOrEqual(6);
  });

  it("Almost's writing comes back as its wool sinks into the plaster, not in one frame at its end", () => {
    // (It held a trace until the memory completed, then came back to full in one frame, the wool
    // gone 2 s before: the cinematic director's review, 2026-10-21.)
    for (const v of MEMORIES.almost.variants) {
      const frames = play('almost', v);
      expect(frames.complete).toBe(true);
      expect(Math.max(...frames.map((x) => x.w)), v).toBeGreaterThan(0.8);
      expect(frames[frames.length - 1].w, v).toBeLessThan(0.02);
      for (let i = 1; i < frames.length; i++) expect(Math.abs(frames[i].w - frames[i - 1].w), `${v} at ${frames[i].t.toFixed(2)}`).toBeLessThan(0.1);
    }
  });

  it("the writing stays a trace while the picture and the wool crossfade: combined coverage, not the larger of the two", () => {
    const def = MEMORIES.almost, scene = { colourAt: () => 0.2 };
    const at = (s: number, f: number) => washInputs(def, scene, { 'window.reveal': 1, 'window.presence': 1, 'window.sketch': 1, 'window.wash': 1, 'layer:scene.opacity': s, 'layer:fibres.opacity': f })!.presence;
    expect(at(1, 0)).toBe(1);
    expect(at(0, 1)).toBe(1);
    // (Half and half: 0.75 of the wall is covered, not 0.5.)
    expect(at(0.5, 0.5)).toBeCloseTo(0.75, 5);
    expect(at(0.5, 0.5)).toBeGreaterThan(at(0.5, 0));
  });

  it("the woodland's revisit, watched to its end, plays past the position that counts it as seen", () => {
    const frames = play('woodland', 'empty');
    expect(frames.complete).toBe(true);
    const seenAt = SCENE_MEMORIES.find((m) => m.id === 'woodland')!.seenAt!;
    expect(Math.max(...frames.map((x) => x.pos))).toBeGreaterThanOrEqual(seenAt);
  });

  it("the woodland's revisit, on the wall with no scene of its own, washes them as its colour comes, and gives them back by its end", () => {
    expect(scenes.empty).toBeNull();
    const frames = play('woodland', 'empty');
    expect(frames.find((x) => x.w >= WASH * 0.99)?.t ?? Infinity).toBeLessThanOrEqual(6);
    expect(frames.complete).toBe(true);
    expect(frames[frames.length - 1].w).toBeLessThanOrEqual(0.01);
  });

  it('gentle intensity paints it fainter, but the words still go to their trace', () => {
    for (const v of ['afternoon', 'empty']) {
      const peak = Math.max(...play('woodland', v, true).map((x) => x.w));
      expect(peak, v).toBeCloseTo(WASH, 3);
    }
  });

  it("the wall: the revisit sunk and lifted in the plaster, keeping no plaster round its words; let go, as any memory's", () => {
    const w = new MemoryWindow();
    const u = w['u'] as Record<string, { value: unknown }>;
    w.setLiving(null, true);
    expect(u.uUnder.value).toBe(1);
    expect(u.uSunk.value).toBeCloseTo(0.72, 6);
    expect(u.uLift.value).toBeGreaterThan(0);
    w.release();
    expect([u.uUnder.value, u.uSunk.value, u.uLift.value]).toEqual([0, 1, 0]);
    // Any other memory's painting: none of it.
    w.setLiving(null);
    expect([u.uUnder.value, u.uSunk.value, u.uLift.value]).toEqual([0, 1, 0]);
  });
});

describe('the afternoon as a film: its shots at their own speed, the two of them close, her glance', () => {
  // (The committed timeline: the state was set for the cut's tests, above.)
  const def = MEMORIES.woodland;
  const src = sheetSource(sheetId('woodland', 'afternoon'), memorySchema(def.layers, true), { sections: def.sections, markers: def.markers });
  const F = WOODLAND_FILM;
  const seconds = F.frames / F.fps;

  it("one clock: its first frame through the way in, then each shot at its own 24 fps, whole, then its last frame held; the memory 47.5 s", () => {
    expect(seconds).toBe(29.5);
    for (let t = 0; t < def.sections.end; t += 1 / 120) {
      const film = src.at(t)['scene.film'];
      const want = t < F.at ? 0 : t < F.at + seconds ? t - F.at : seconds;
      expect(Math.abs(film - want), `${t.toFixed(3)} s`).toBeLessThan(1e-6);
    }
    // Each shot begins on its own first frame, where the brief's timeline puts it (frames 132, 378, 504).
    const frames = [F.shots.opening, F.shots.close, F.shots.wideAgain, F.shots.dusk].map((t) => frameOf(src.at(t + 1e-4)));
    expect(frames).toEqual([0, 132, 378, 504]);
    expect(Math.round((F.shots.end - F.shots.dusk) * F.fps)).toBe(204);
    expect(F.shots.end).toBe(F.at + seconds);
    expect(def.sections.end).toBe(47.5);
    expect(CUT_AT).toBe(30.5);
    expect(SHOTS).toEqual({ two: 15.0, wideAgain: 25.25 });
    // (The way back begins as its last half second plays, as Almost's does: then its last frame.)
    expect(def.sections.exit).toBe(F.shots.end - 0.5);
  });

  it('the room frames the two of them close as close, for exactly that shot (by the frame on the screen), and by its own focus', () => {
    const c = WOODLAND_FILM_SPEC.close!;
    // (The shot's frames are its seconds on the film.)
    expect(c.frames).toEqual(c.spans.map(([a, b]) => [Math.round((a - F.at) * F.fps), Math.round((b - F.at) * F.fps)]));
    const on = (close: [number, number][], frame: number, seeking = false, uploaded = frame) => FilmScene.prototype.choose.call({ close, uploaded, art: { video: { currentTime: (frame + 0.5) / F.fps, seeking }, fps: F.fps } } as unknown as FilmScene);
    for (let k = 0; k < F.frames; k++) expect(on(c.frames, k), `frame ${k}`).toBe(k >= 132 && k < 378 ? 1 : 0);
    // (A film with no close shots is never close: Almost, Things.)
    expect(on([], 200)).toBe(0);
    // While a seek is landing, by the frame still on the screen, not the seek's target.
    expect(on(c.frames, 20, true, 200)).toBe(1);
    expect(on(c.frames, 200, true, 20)).toBe(0);
    // Before its first frame is sent (its load may have left it anywhere): not close.
    expect(on(c.frames, 200, false, -1)).toBe(0);
    // Let go before the cut, the film goes back to its first frame (the painting's, as the pencil draws it).
    expect(WOODLAND_FILM_SPEC.leave).toEqual({ before: CUT_AT, to: 0 });
    // On a 16:9 screen the close-up is centred, as the wides are; wider, its top is kept (their
    // faces); never above the shot's own top.
    expect(closeCover(16 / 9)[1]).toBeCloseTo(0.5, 2);
    const top = 1 - 22 / 764;
    for (const aspect of [2.0, 2.39, 2.6]) {
      const [, v] = closeCover(aspect);
      const seen = Math.min(1, (1354 / 764) / aspect) / 1.06;
      expect(v).toBeGreaterThan(0.5);
      expect(v + seen / 2).toBeLessThanOrEqual(top + 1e-9);
    }
    // Upright: her face (the glance is hers), not the column between them the wides use.
    expect(WOODLAND_FILM_SPEC.close!.upright[0]).toBeGreaterThan(WOODLAND_FILM_SPEC.cover.upright[0] + 0.1);
    // Narrower than 16:9: both faces (u 0.07–0.68) while the view is wide enough, else hers.
    for (const aspect of [1.2, 1.33, 1.5, 1.6]) {
      const [u] = closeCover(aspect), half = Math.min(1, aspect / (1354 / 764)) / 1.06 / 2;
      expect(u - half, `${aspect}`).toBeLessThanOrEqual(0.07);
      expect(u + half, `${aspect}`).toBeGreaterThanOrEqual(0.68);
    }
    expect(closeCover(1.0)[0]).toBe(0.55);
  });

  it('her glance is the close-up\'s own, inside it, and the room counts the afternoon seen once she has turned to him', () => {
    const g = F.glance;
    expect(g.eyes).toBeGreaterThan(SHOTS.two + 1);
    expect(g.eyes).toBeLessThan(g.head);
    expect(g.head).toBeLessThan(g.turned);
    expect(g.turned).toBeLessThanOrEqual(g.settled);
    expect(g.settled).toBeLessThan(SHOTS.wideAgain - 3);
    const woodland = SCENE_MEMORIES.find((m) => m.id === 'woodland')!;
    expect(woodland.seenAt).toBe(g.head);
    expect(woodland.span).toBe(def.sections.end);
    expect(woodland.maxHold).toBe(def.sections.exit);
  });

  it('their hands: nothing is heard of them', () => {
    expect(def.markers.some((m) => m.label === 'sfx:grass')).toBe(false);
    expect(Object.keys(def.cues('afternoon').cues)).not.toContain('sfx:grass');
  });

  it('the rig is not played: nothing of it is keyed on the committed timeline', () => {
    const tracks = def.seed('afternoon').tracks;
    for (const k of Object.keys(tracks)) expect(/^(figure:|scene\.(shot|people|life|breeze|dusk|colour))/.test(k), k).toBe(false);
  });

  it('what a screen reader is told of it: only what is seen, in order, at least 3.5 s apart, to whoever sees it', () => {
    const lines = def.announce!('afternoon').filter((l) => l.at >= SHOTS.two && l.at < SHOTS.wideAgain);
    expect(lines.map((l) => l.text)).toEqual(['Closer: the two of them side by side in the grass, looking up.', 'Her eyes go to him, then her head. He keeps looking up.']);
    const all = def.announce!('afternoon');
    for (let i = 1; i < all.length; i++) if (!(all[i].at === all[i - 1].at && all[i].inside !== all[i - 1].inside)) expect(all[i].at - all[i - 1].at).toBeGreaterThanOrEqual(3.5);
    // (The film shows the same shots on the wall and inside: no line waits for a shot the room frames.)
    for (const l of all) expect(l.shot).toBeUndefined();
    expect(lines[1].at).toBeGreaterThan(F.glance.head);
    expect(lines[1].at).toBeLessThan(F.glance.settled);
  });
});

describe('the woodland, heard', () => {
  const energy = (x: Float32Array, a: number, b: number) => {
    let e = 0;
    for (let i = Math.floor(a * RATE); i < Math.floor(b * RATE); i++) e += x[i] * x[i];
    return e / ((b - a) * RATE);
  };
  it('the cicada over them falls quiet while the two of them are close, and is at its height when the cut takes it', () => {
    const [x] = renderCicadas();
    // (Quiet from before the cut to the two of them until after the cut back: her glance in it.)
    expect(energy(x, SHOTS.two - 0.3, SHOTS.wideAgain + 0.7)).toBeLessThan(energy(x, 11, 14) * 0.01);
    expect(energy(x, CUT_AT - 1, CUT_AT)).toBeGreaterThan(energy(x, 11, 14) * 0.2);
    expect(energy(x, CUT_AT - 0.5, CUT_AT) / energy(x, CUT_AT - 1.5, CUT_AT - 1)).toBeGreaterThan(0.7);
    expect(x.length).toBe(Math.ceil(CUT_AT * RATE));
  });
  it('the afternoon ends on the cut and the evening begins on it, already singing; nothing goes on across it', () => {
    const sheet = WOODLAND_DEF.cues('afternoon').cues;
    const markers = WOODLAND_DEF.seed('afternoon').markers.filter((m) => sheet[m.label]);
    // (No wind: the breeze is seen, not heard: the artist, 2026-10-20.)
    expect(Object.values(sheet).some((c) => /air/.test(c.asset))).toBe(false);
    for (const m of markers) {
      const c = sheet[m.label];
      if (m.position < CUT_AT && m.label !== 'music:evening') {
        expect(c.until, m.label).toBe(CUT_AT);
        // (Nothing of the afternoon rings on past it in the memory's room.)
        if (m.label !== 'sfx:bird-1' && m.label !== 'sfx:bird-2') expect(c.dry, m.label).toBe(true);
      }
    }
    const evening = markers.find((m) => m.label === 'music:evening')!;
    const e = sheet['music:evening'];
    // Already under way: full on the cut (it comes up over the afternoon's last 40 ms, so the two
    // cross and nothing dips), past the file's own first moments, dry.
    expect(evening.position).toBeLessThan(CUT_AT);
    expect(evening.position + (e.fadeIn ?? 0)).toBeCloseTo(CUT_AT, 6);
    expect(e.fadeIn).toBeLessThanOrEqual(0.04);
    expect(e.offset ?? 0).toBeGreaterThan(0.02);
    expect(e.dry).toBe(true);
    // Named a second and a half after the cut (nothing in its first second): what is there, then
    // the piano's absence as a plain fact (never "stopped").
    expect(evening.position + e.captionAt!).toBeCloseTo(CUT_AT + 1.5, 6);
    expect(e.caption).toMatch(/^\[evening cicadas.*no piano\]$/);
    expect(e.caption).not.toMatch(/stop/);
    // Nothing else begins on the cut or in the dusk until the far cicada heard from the room.
    expect(markers.filter((m) => m.position >= evening.position && m.label !== 'music:evening').map((m) => m.label)).toEqual(['sfx:cicada-last']);
    // The piano: dry, one cue, never named on its own; the place is named once, with it, after
    // the painting has come to rest and gone before the cut to the two of them.
    const p = sheet['music:score'];
    expect(p.dry).toBe(true);
    expect(p.caption).toBeUndefined();
    const place = sheet['music:woods'], placeAt = markers.find((m) => m.label === 'music:woods')!.position;
    expect(place.caption).toMatch(/a piano/);
    expect(placeAt + place.captionAt!).toBeGreaterThan(9.85);
    // (A music caption is held 3.7 s and fades for 1.4: src/ui/Captions.ts.)
    expect(placeAt + place.captionAt! + 3.7 + 1.4).toBeLessThanOrEqual(SHOTS.two + 0.01);
    // The revisit: the evening alone, nothing of the afternoon's.
    expect(Object.values(WOODLAND_DEF.cues('empty').cues).map((c) => c.asset).sort()).toEqual(['music/woodland-evening-empty.mp3']);
  });
  it('the woods neither swell nor fall on either cut of the two-shot, and stay level through it (nothing scores the looks)', async () => {
    const [l, r] = await renderWoods();
    const e = (a: number, b: number) => energy(l, a, b) + energy(r, a, b);
    // Half a second either side of each cut: within 1 dB.
    for (const c of [SHOTS.two, SHOTS.wideAgain]) {
      const db = 10 * Math.log10(e(c, c + 0.5) / e(c - 0.5, c));
      expect(Math.abs(db), `${c} s`).toBeLessThan(1);
    }
    // Through the heart its half seconds range by no more than 3 dB (the chorus's swells, deep,
    // ranged 7.6 dB under the looks).
    const dbs: number[] = [];
    for (let a = SHOTS.two; a < SHOTS.wideAgain; a += 0.5) dbs.push(10 * Math.log10(e(a, a + 0.5)));
    expect(Math.max(...dbs) - Math.min(...dbs)).toBeLessThan(3);
  });
  it("the two either side go quiet at a phrase's end and come back at a phrase's start (never a fade mid-phrase)", () => {
    const [start, end] = TIMES.midQuiet;
    const lists = midPhrases();
    for (const list of lists) {
      for (const [a, b] of list) expect((a < end && b > end) || (a < start && b > start), `${a.toFixed(2)}–${b.toFixed(2)} s`).toBe(false);
      // Nothing begins as the cut nears; what comes back sings on into it (the cut takes it).
      for (const [a, b] of list) {
        expect(a > CUT_AT - 3 && a < CUT_AT, `${a.toFixed(2)} s`).toBe(false);
        if (a >= end) expect(b).toBeGreaterThan(CUT_AT);
      }
    }
    // One of them comes back within a few seconds, a phrase of at least 3 s; the other stays quiet.
    const back = lists.map((l) => l.filter(([a]) => a >= end));
    expect(back.filter((l) => l.length > 0).length).toBe(1);
    const [a, b] = back.flat()[0];
    expect(a).toBeLessThan(end + 4);
    expect(b - a).toBeGreaterThanOrEqual(3);
  });
  it("a cicada's phrase swells in and falls away, never a gated tone", () => {
    const x = new Float32Array(8 * RATE);
    cicada(x, { f: 5200, q: 3, pulse: 230, beat: 2.6, seed: 1 }, 1, 7, () => 1);
    expect(energy(x, 0, 1)).toBe(0);
    expect(energy(x, 1, 1.15)).toBeLessThan(energy(x, 3, 5) * 0.1);
    expect(energy(x, 6.85, 7)).toBeLessThan(energy(x, 3, 5) * 0.1);
  });
});

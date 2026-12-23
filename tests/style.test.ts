import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Lighting } from '../src/world/Lighting';
import { LOOK, neutralFor, type Look } from '../src/world/Style';

/** The room before the look: every multiple 1, the light near-white. */
const ORIGINAL: Look = { bounce: 1, area: 1, key: 1, cone: 1, glow: 1, warmth: 0, exposure: 1.05, vignette: 0.32, grain: 0.032, texture: 1, contact: 0, shadowSoft: 1.8, faint: 1, contrast: 0, stains: 0, aim: 0, spread: 0.95, panel: 1, vigLow: 0 };
const LOOKS = { original: ORIGINAL, reference: LOOK };
const lookFor = (name: 'original' | 'reference') => LOOKS[name];
import type { Environment } from '../src/state/Director';

const env = { lightIntensity: 1, lightWarmth: 0, shadowDrift: 0, chairGlow: 0.2 } as unknown as Environment;
const settle = (l: Lighting, e = env) => {
  const chair = new THREE.Vector3();
  for (let t = 0; t < 40; t += 0.05) l.update(0.05, e, t, chair);
  return l;
};

describe('the room’s look', () => {
  it('the look belongs to the lit room: while the opening holds only the chair lit, it changes nothing, colour included', () => {
    const lit = (name: 'original' | 'reference') => {
      const l = new Lighting('low');
      l.look = lookFor(name);
      // The chair alone: the room's own light not yet up (OpeningScore: area 0, a little sky).
      Object.assign(l.score, { key: 0.45, area: 0, hemi: 0.1, glow: 0.5, cone: 0.7 });
      settle(l);
      return [l.key.intensity, l.key.angle, l.hemi.intensity, l.glow.intensity, l.area.intensity, l.key.color.r, l.key.color.g, l.key.color.b, l.warmthNow];
    };
    const a = lit('original'), b = lit('reference');
    for (let i = 0; i < a.length; i++) expect(b[i]).toBeCloseTo(a[i], 6);
  });

  it('warmth lives in the light, and the light still cools as far when the visitor comes close', () => {
    const cooled = (name: 'original' | 'reference') => {
      const l = new Lighting('low');
      l.look = lookFor(name);
      settle(l, { ...env, lightWarmth: -0.6 } as Environment);
      return l.key.color.r / l.key.color.b;
    };
    // At rest the reference is cream; cooled, it is no warmer than the original cooled.
    expect(neutralFor(1).r / neutralFor(1).b).toBeGreaterThan(neutralFor(0).r / neutralFor(0).b);
    expect(cooled('reference')).toBeCloseTo(cooled('original'), 3);
  });

  it('a dim still takes the room back to the chair: as far as before, further in the brighter look', () => {
    const fraction = (name: 'original' | 'reference') => {
      const l = new Lighting('low');
      l.look = lookFor(name);
      settle(l);
      const before = l.area.intensity + l.hemi.intensity * 10;
      l.dimToChair(0.3, 30, 40);
      const chair = new THREE.Vector3();
      for (let t = 40; t < 46; t += 0.05) l.update(0.05, env, t, chair);
      // The motif's own level (what the fixture and the tests read) is the same in every look.
      expect(l.roomLight).toBeCloseTo(0.3, 2);
      return (l.area.intensity + l.hemi.intensity * 10) / before;
    };
    expect(fraction('original')).toBeCloseTo(0.3, 2);
    expect(fraction('reference')).toBeLessThan(0.3);
  });

  it('the chair’s shadow is redrawn when the chair or the light moves, and not otherwise', () => {
    const l = new Lighting('low');
    const chair = new THREE.Vector3();
    const e = { ...env, shadowDrift: 0 } as Environment;
    l.update(0.05, e, 0, chair, 0.22);
    expect(l.shadowDirty).toBe(true); // the first frame
    l.update(0.05, e, 0.05, chair, 0.22);
    expect(l.shadowDirty).toBe(false); // nothing moved
    l.update(0.05, e, 0.1, chair, 0.3);
    expect(l.shadowDirty).toBe(true); // the chair turned
    l.update(0.05, e, 0.15, chair, 0.3);
    chair.x += 0.05;
    l.update(0.05, e, 0.2, chair, 0.3);
    expect(l.shadowDirty).toBe(true); // the chair was nudged
    // The Director drifting the shadow: redrawn as it drifts.
    let redraws = 0;
    for (let t = 0.25; t < 6; t += 0.05) {
      l.update(0.05, { ...env, shadowDrift: 0.6 } as Environment, t, chair, 0.3);
      if (l.shadowDirty) redraws++;
    }
    expect(redraws).toBeGreaterThan(10);
    // Asked to (quality changed, the GL context came back): redrawn though nothing moved.
    const still = { ...env, shadowDrift: 0 } as Environment;
    for (let t = 7; t < 30; t += 0.05) l.update(0.05, still, t, chair, 0.3);
    expect(l.shadowDirty).toBe(false);
    l.invalidateShadow();
    l.update(0.05, still, 30, chair, 0.3);
    expect(l.shadowDirty).toBe(true);
  });

  it('the light is slow to warm to a visitor and quick to cool, and the chair’s shadow goes with it', () => {
    const l = settle(new Lighting('low'));
    const chair = new THREE.Vector3();
    /** How long until two thirds of the way to `to`. */
    const takes = (to: number) => {
      const from = l.key.color.r / l.key.color.b;
      const end = new Lighting('low');
      settle(end, { ...env, lightWarmth: to } as Environment);
      const goal = end.key.color.r / end.key.color.b;
      let t = 0;
      for (; t < 60 && Math.abs(l.key.color.r / l.key.color.b - goal) > Math.abs(from - goal) / 3; t += 0.05) l.update(0.05, { ...env, lightWarmth: to } as Environment, 40 + t, chair);
      return t;
    };
    const rest = l.keyWidth;
    const warming = takes(0.6);
    expect(warming).toBeGreaterThan(9);
    settle(l, { ...env, lightWarmth: 0.6 } as Environment);
    expect(l.keyWidth).toBeGreaterThan(rest);
    const cooling = takes(-0.6);
    expect(cooling).toBeLessThan(warming / 2);
    settle(l, { ...env, lightWarmth: -0.6 } as Environment);
    expect(l.keyWidth).toBeLessThan(rest);
  });

  it('the light the room gives back comes and goes with it: none while only the chair is lit, less in a dim, kept in a recoil of the chair’s', () => {
    const l = settle(new Lighting('low'));
    const chair = new THREE.Vector3();
    const whole = l.fromKey.g, key = l.keyLevel;
    expect(whole).toBeGreaterThan(0);
    l.dimToChair(1, 7, 40, { delay: 0, fall: 0.9, rise: 5, key: 0.3 });
    for (let t = 40; t < 41.5; t += 0.05) l.update(0.05, env, t, chair);
    expect(l.keyLevel).toBeLessThan(key * 0.8);
    expect(l.fromKey.g).toBeCloseTo(whole, 5);
    Object.assign(l.score, { key: 0.45, area: 0 });
    l.update(0.05, env, 60, chair);
    expect(l.fromKey.g).toBe(0);
    expect(l.fromPanel.g).toBe(0);
  });
});

/**
 * The room's look, the artist's reference: a frame where the wall you read is the brightest vertical surface,
 * the corners and the ceiling fall away, a soft pool holds the chair, and the light is cream
 * rather than grey. (docs/reviews/2026-10-illustrated.md.)
 *
 * Everything here is a light level, a light colour or a grade value (uniforms only: nothing
 * compiles). Each multiple is against the room as it was before the look (1 = as it was).
 *
 * Warmth lives in the light, never in the plaster or the grade: when the visitor comes close
 * the Director cools the light, and a warm wall or a warm grade would quietly undo that.
 */
import * as THREE from 'three';

export interface Look {
  /** Hemisphere fill (sky/ground bounce), as a multiple of the original. */
  fill: number;
  /** The frosted panel's soft area light (what lights the walls), multiple. */
  area: number;
  /** The shadow-casting key on the chair, multiple. */
  key: number;
  /** The key's cone, multiple. */
  cone: number;
  /** The warm glow at the chair, multiple. */
  glow: number;
  /** The light's own colour: 0 the original near-white, 1 cream. */
  warmth: number;
  /** The ceiling's stand-in bounce, strongest round the panel (Room's glow map), multiple; warms with `warmth`. */
  ceiling: number;
  /** Tone-mapping exposure. */
  exposure: number;
  /** Vignette (radial; the Director's darkness still deepens it). */
  vignette: number;
  /** Film grain (moving); the still one-step dither stays regardless. */
  grain: number;
  /** The plaster's relief (bump), multiple. */
  texture: number;
  /** The chair's contact with the floor: 0 none, 1 full. */
  contact: number;
  /** The chair's shadow: blur, multiple. */
  shadowSoft: number;
  /** Faint writing's strength, multiple (a brighter wall compresses faint graphite). */
  faint: number;
  /** The skylight's glow in the upper room (candela-ish; 0 = none): the ceiling round it and the walls' tops. */
  skyGlow: number;
  /** A gentle tonal S-curve in the grade (0 = none): deeper darks, fuller lights. */
  contrast: number;
  /** Weathering on the walls (streaks, damp marks, corner grime): 0 none, 1 as in the reference. */
  stains: number;
  /** How far behind the chair the key is aimed (m), so its pool spreads toward the wall behind, as in the reference. */
  aim: number;
  /** The skylight's glass: brightness, multiple (it should be the one near-white thing in the frame). */
  panel: number;
  /** The vignette's shape: 0 centred on the frame, 1 centred lower and sparing the highlights (the dark top comes from the unlit ceiling, not the lens). */
  vigLow: number;
}

/** The artist's reference: the room as visitors see it. */
export const LOOK: Look = { fill: 0.85, area: 1.5, key: 1.1, cone: 0.6, glow: 0.6, warmth: 1, ceiling: 3.5, exposure: 1.15, vignette: 0.2, grain: 0.015, texture: 1.15, contact: 1, shadowSoft: 1.6, faint: 1.2, skyGlow: 0.7, contrast: 0.15, stains: 1, aim: 0.55, panel: 1.35, vigLow: 1 };

/** Tone-mapping exposure of the unlit room (the look's exposure belongs to the lit room). */
export const BASE_EXPOSURE = 1.05;

/** The light's colour at rest, from near-white to cream (the Director's warm and cool are its ends). */
const NEUTRAL_0 = new THREE.Color('#fff8ee');
const NEUTRAL_1 = new THREE.Color('#ffe9cb');
export const neutralFor = (warmth: number, out = new THREE.Color()) => out.copy(NEUTRAL_0).lerp(NEUTRAL_1, warmth);

/** The ceiling's stand-in bounce: cool grey before, a warm grey after. */
const CEIL_0 = new THREE.Color(0x23262a);
const CEIL_1 = new THREE.Color(0x26221e);
export const ceilingFor = (warmth: number, out = new THREE.Color()) => out.copy(CEIL_0).lerp(CEIL_1, warmth);

/** The panel's glass: white before, a warm cream after (still the brightest thing in the room). */
const PANEL_0 = new THREE.Color(0xffffff);
const PANEL_1 = new THREE.Color('#fff4e2');
export const panelFor = (warmth: number, out = new THREE.Color()) => out.copy(PANEL_0).lerp(PANEL_1, warmth);

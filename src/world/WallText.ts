import * as THREE from 'three';
import type { Phrase, Surface, Hand, Size } from '../content/types';
import { PHRASES, PHRASE_BY_ID } from '../content/phrases';
import type { Room } from './Room';
import { layoutPhrases, surfaceSize, drawingSpots, drawingBeside, tilt, isWall, type Placement, type Rect, type SurfaceLayout } from './layout';
import type { HandStroke } from '../audio/pencil';
import { HANDS, measureText, wordPosition, textTexture, pencilLineTexture, inkTexture, type TextBake } from './textures';
import { DRAWINGS, DRAWING_BY_ID, type DrawingDef } from '../content/drawings';
import { bakeDrawing, bakedSize } from './sketch';
import { wordRanges } from './handwriting';
import { approach, clamp, smoothstep } from '../core/math';
import { hashString } from '../core/rng';
import type { Environment } from '../state/Director';
import { must, present } from '../core/must';
import { inTheRoom } from './surfaceLight';

/**
 * Writing on the walls. Every piece of writing is a textured plane lying on its surface, lit
 * by the same light as the plaster. New writing is *written*: a hand puts it down stroke by
 * stroke (the texture carries when each pixel is reached; see textures.ts and strokes.ts),
 * either at its own pace or following a voice. Rubbing out is a dissolve: writing leaves in
 * patches, the way pencil does under an eraser.
 */

/**
 * The hand keeps real time (the same clock the audio plays on), not the scene's clock, which
 * slows when frames are dropped: writing that follows a voice must not drift from it.
 */
export const wallClock = () => performance.now() / 1000;

const FRAG_HEAD = /* glsl */ `
uniform float uLod;
uniform float uThin;
uniform vec3 uGap;
uniform float uWrite;
uniform float uFresh;
uniform float uReveal;
uniform float uOpacity;
uniform float uEmphasis;
uniform float uSeed;
uniform float uAspect;
uniform float uTooth;
uniform vec2 uInk;
float hhHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hhNoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hhHash(i), hhHash(i+vec2(1,0)), u.x), mix(hhHash(i+vec2(0,1)), hhHash(i+vec2(1,1)), u.x), u.y);
}
float hhFbm(vec2 p){ return 0.6*hhNoise(p) + 0.3*hhNoise(p*2.3) + 0.1*hhNoise(p*5.1); }
`;

const FRAG_MAP = /* glsl */ `
float hhR = 0.0;
{
  // Alpha is the ink; red is when the hand reaches it.
  // A fixed, softer level for a shadow (uLod ≥ 0), so it doesn't sharpen as you come close.
  // (The top of the words is further from the floor: its shadow is softer.)
  // It goes on over the wall's own relief: a line gives a little on every slope, and its edge with it.
  vec4 hhTx = uLod >= 0.0 ? textureLod(map, vMapUv, uLod + vMapUv.y) : texture2D(map, vMapUv + clamp(grain.xy, -1.5, 1.5) * uInk);
  hhR = hhTx.r;
  // Graphite and wax ride on the high grains and miss the pores; ink runs down between them.
  hhTx.a *= 1.0 + uTooth * clamp(grain.z, -1.5, 1.5);
  if (uTooth > 0.0) hhTx.a *= mix(0.55, 1.0, smoothstep(-2.4, -1.2, grain.z));
  // Drawings' fine lines would mip away on a phone: hold their ink as they get small.
  if (uThin > 0.0) hhTx.a = min(1.0, hhTx.a * (1.0 + uThin * clamp(log2(fwidth(vMapUv.x) * float(textureSize(map, 0).x)), 0.0, 2.0)));
  if (hhTx.a < 0.004) discard;
  float hhLeft = uWrite - hhTx.r;
  float hhInk = smoothstep(-0.004, 0.006, hhLeft);
  if (hhInk <= 0.0) discard;
  // Just-written ink sits a little heavier for a moment, like a pen pressed down.
  float hhFreshInk = 1.0 - smoothstep(0.0, uFresh, hhLeft);
  diffuseColor.a *= hhTx.a * hhInk;
  diffuseColor.rgb *= 1.0 - 0.25 * hhFreshInk;
}
// Rubbing out: patches, uneven, like an eraser on plaster (only while it happens).
if (uReveal < 0.999) {
  float n = hhFbm(vMapUv * vec2(uAspect * 5.0, 5.0) + uSeed);
  float edge = uReveal * 1.25 - 0.12;
  diffuseColor.a *= 1.0 - smoothstep(edge - 0.1, edge + 0.02, n);
}
// A word gone: rubbed out unevenly, as an eraser leaves graphite on plaster: patches of a
// faint smudge, most of it gone (never a clean, even grey).
if (uGap.z > 0.0) {
  float hhBand = step(uGap.x, hhR) * step(hhR, uGap.y);
  float hhRub = hhFbm(vMapUv * vec2(uAspect * 8.0, 12.0) + uSeed * 1.7);
  diffuseColor.a *= mix(1.0, 0.08 + 0.2 * smoothstep(0.45, 0.85, hhRub), uGap.z * hhBand);
}
diffuseColor.a *= uOpacity;
diffuseColor.rgb *= 1.0 - 0.45 * uEmphasis;`;

type Ink = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;

/** How far a line gives on a slope of the plaster's usual size (m). */
const GIVE = 0.0005;

/**
 * Ink lies over the plaster as anything drawn there does; and takes as much away from the target's
 * alpha, which is how what the room turns into knows it is there, and leaves it (living/RoomTurn.ts).
 */
const INK = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;

/**
 * How a hand takes to the plaster: pencil and wax leave more on its high grains (over 0), ink runs
 * a little into its hollows (under 0). None on faint writing, which has none to lose.
 */
function toothOf(hand: Hand): number {
  if (hand === 'faint') return 0;
  return HANDS[hand].grain > 0.3 ? 0.16 : -0.025;
}

/** `w`, `h`: the piece's size on the wall (m). */
function makeTextMaterial(tex: THREE.Texture, hand: Hand, w: number, h: number, seed: number, duration: number) {
  const st = HANDS[hand];
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(st.ink),
    map: tex,
    transparent: true,
    ...INK,
    depthWrite: false,
    roughness: hand === 'marker' || hand === 'pen' ? 0.7 : 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const uniforms = {
    /** How far the hand has got, as a fraction of the whole piece (≥1: all written). */
    uWrite: { value: 2 },
    /** How long just-written ink stays heavier, in the same units. */
    uFresh: { value: 0.5 / Math.max(0.5, duration) },
    uReveal: { value: 0 },
    uOpacity: { value: st.opacity },
    uEmphasis: { value: 0 },
    uSeed: { value: (seed % 1000) / 37 },
    uAspect: { value: w / h },
    uTooth: { value: toothOf(hand) },
    uInk: { value: new THREE.Vector2(GIVE / w, GIVE / h) },
    /** A fixed mip level for a shadow of the writing; -1 (the usual sampling) everywhere else. */
    uLod: { value: -1 },
    /** Drawings only: how much fine lines are held as they get small (0 for writing). */
    uThin: { value: 0 },
    /**
     * One word gone (a vignette's trace): the band of the hand's time [x, y] that is that word,
     * and how far it has gone (z, 0–1). Every text material has it (one shared program): off by
     * default, so no piece of writing inherits another's gap.
     */
    uGap: { value: new THREE.Vector3(-1, -1, 0) },
  };
  inTheRoom(mat, {
    relief: true,
    also: {
      name: 'text',
      patch: (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = FRAG_HEAD + shader.fragmentShader.replace('#include <map_fragment>', FRAG_MAP);
      },
    },
  });
  return { mat, uniforms };
}

type Uniforms = ReturnType<typeof makeTextMaterial>['uniforms'];

type Purpose = 'phrase' | 'annotation' | 'recall' | 'recontext' | 'contribution' | 'drawing';

/** [wall from, wall to, hand from, hand to] (seconds). */
type Segment = [number, number, number, number];

/**
 * How the hand is moving: on its own from `start` (wall-clock seconds), or following a voice
 * through `segments` (in order). It never goes below `floor` (what is already written stays)
 * or past `cap` (a sentence nobody finished).
 */
export interface WritePlan {
  start: number;
  segments: Segment[] | null;
  floor: number;
  cap: number;
}

export interface TextItem {
  key: string;
  /** What is written ('' for a drawing). */
  text: string;
  purpose: Purpose;
  /** The phrase as authored, for a phrase's own writing. */
  phrase: Phrase | null;
  /** The phrase this writing is, or repeats, or stands for. */
  source: string | null;
  hand: Hand;
  size: Size;
  placement: Placement;
  mesh: Ink;
  uniforms: Uniforms;
  vis: number;
  target: number;
  rate: number;
  shy: number;
  emphasis: number;
  /** A touch on the words, felt in the ink: darker at once, settling back over about a second. */
  pressed: number;
  /** Touched, and it shows a little afterwards, like handled paper (fades over minutes). */
  handled: number;
  presses: number;
  /** Scene time it fades by itself (Infinity: never). Writing that isn't a phrase is let go once gone, unless it never expires. */
  expires: number;
  centre: THREE.Vector3;
  normal: THREE.Vector3;
  /** The hand's own time for each word, and for the whole piece (seconds). */
  words: [number, number][];
  duration: number;
  /** The hand at work, or null once the writing simply exists. */
  plan: WritePlan | null;
  /** A fraction of the hand's usual strength (drawings are fainter than writing). */
  strength: number;
  /** Washed out by light falling across it (0–1): a memory's sun on the wall. */
  wash: number;
  /** One word going (or gone), as a vignette leaves it: its band of the hand's time. */
  gap: { lo: number; hi: number; gone: number; target: number; rate: number } | null;
  /** Harder to read the closer one comes (0–1), and how far it is receding now. */
  recede: RecedeState | null;
}

/** Where a piece of writing is on its wall, to lay light across it: its centre and size, and the wall's extent (writing-group metres). */
/** Distance legibility (0..1) of an item `dist` metres from the eye. */
function legibility(it: TextItem, dist: number): number {
  if (it.purpose === 'drawing') return 0.5 + 0.5 * smoothstep(5.5, 1.6, dist);
  if (it.phrase?.tier === 'near') return smoothstep(2.8, 1.1, dist);
  if (it.size === 'xs') return 0.35 + 0.65 * smoothstep(5.5, 2.2, dist);
  if (it.hand === 'faint') return 0.45 + 0.55 * smoothstep(6, 2.5, dist);
  return 1;
}

export interface Anchor {
  key: string;
  group: THREE.Object3D;
  x: number;
  y: number;
  w: number;
  h: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * The band of a piece of writing's red (time) channel that is word `k`: from halfway through the
 * gap before it to halfway through the gap after (so no ink of a neighbour is caught).
 */
export function wordBand(words: [number, number][], duration: number, k: number): [number, number] {
  const d = Math.max(1e-3, duration);
  const lo = k === 0 ? -1 : (words[k - 1][1] + words[k][0]) / 2 / d;
  const hi = k === words.length - 1 ? 2 : (words[k][1] + words[k + 1][0]) / 2 / d;
  return [lo, hi];
}

/**
 * Receding writing (E's line, once E has been heard) answers being come close to, rather than
 * fading with distance: whole beyond 2.2 m; someone within 1.7 m for 0.6 s and it withdraws
 * (over about 2 s; the very first time slower, so it is watched leaving); it comes back only once
 * they have stepped back past 2.6 m for 1.5 s, and slowly.
 */
export interface RecedeState {
  amount: number;
  k: number;
  near: number;
  far: number;
  away: boolean;
  /** It has withdrawn before (the first withdrawal is the slow one). */
  once: boolean;
}

export function recedeStep(r: RecedeState, dist: number, dt: number): RecedeState {
  const near = dist < 1.7 ? r.near + dt : 0;
  const far = dist > 2.6 ? r.far + dt : 0;
  const back = r.away && far >= 1.5;
  const away = back ? false : r.away || near >= 0.6;
  const once = r.once || back;
  const target = away ? r.amount : 0;
  const rise = once ? 0.8 : 3;
  const tau = target > r.k ? rise : 2;
  const k = target + (r.k - target) * Math.exp(-dt / tau);
  return { ...r, near, far, away, once, k };
}

/** Where the hand is (its own seconds) at wall-clock time `now`. */
export function handAt(plan: WritePlan, now: number): number {
  let h = now - plan.start;
  if (plan.segments) {
    h = plan.floor;
    for (const [a, b, h0, h1] of plan.segments) {
      if (now < a) break;
      h = now >= b ? h1 : h0 + ((now - a) / Math.max(1e-3, b - a)) * (h1 - h0);
    }
  }
  return Math.min(plan.cap, Math.max(plan.floor, h));
}

/**
 * A hand following a voice. `speech` is the recording's timing for each character of this
 * exact text (seconds from the start of the file), `audioStart` when the file starts playing
 * (wall clock). Each word starts as it is heard; a hand can't write as fast as people speak,
 * so a long word may run on a little, and the next one waits — pauses in the speech stay
 * pauses in the writing.
 */
export function speechPlan(text: string, words: [number, number][], speech: [number, number][], audioStart: number, speedUp = 1.3): Segment[] {
  const out: Segment[] = [];
  let free = -Infinity;
  for (const [k, [i0, i1]] of wordRanges(text).entries()) {
    const hw = words[k];
    if (!hw) continue;
    const s = audioStart + (speech[i0]?.[0] ?? 0);
    const e = audioStart + (speech[i1 - 1]?.[1] ?? 0);
    const start = Math.max(s, free);
    const end = start + Math.max(e - s, (hw[1] - hw[0]) / speedUp);
    out.push([start, end, hw[0], hw[1]]);
    free = end + 0.04;
  }
  return out;
}

/** The hand moved on to now: the plan it still has (null once all of it is written). */
function writeStep(plan: WritePlan | null, duration: number, u: Uniforms): WritePlan | null {
  if (!plan) return null;
  const h = handAt(plan, wallClock());
  u.uWrite.value = h < duration ? h / Math.max(1e-3, duration) : 2;
  return h < duration ? plan : null;
}

const toward = (v: number, target: number, by: number) => (v < target ? Math.min(target, v + by) : Math.max(target, v - by));

function drop(mesh: THREE.Mesh, ...owned: ({ dispose(): void } | null)[]) {
  mesh.removeFromParent();
  for (const o of owned) o?.dispose();
}

/** A faint pencil line: joining two pieces of writing on one surface, or striking one through. */
interface LineItem {
  key: string;
  mesh: Ink;
  vis: number;
  target: number;
  expires: number;
  shape: { kind: 'link'; a: Placement; b: Placement } | { kind: 'strike'; of: Placement };
}

interface AirShadow {
  mesh: Ink;
  uniforms: Uniforms;
  light: THREE.Vector3;
  local: Float32Array;
}

interface AirItem {
  key: string;
  mesh: Ink;
  uniforms: Uniforms;
  duration: number;
  plan: WritePlan | null;
  vis: number;
  target: number;
  rate: number;
  opacity: number;
  centre: THREE.Vector3;
  /** Which way it faces (world x, z), unit. */
  facing: THREE.Vector2;
  born: number;
  goesAt: number;
  expires: number;
  shadow: AirShadow | null;
}

interface WriteOptions {
  key: string;
  text: string;
  hand: Hand;
  size: Size;
  purpose: Exclude<Purpose, 'phrase'>;
  now: number;
  source?: string | undefined;
  /** False: made, but written later (by a voice). */
  start?: boolean;
}

interface Spot {
  surface: Surface;
  rect: Rect;
  size: Size;
  /** How far off level it may be written (radians, either way). */
  tilt: number;
}

/** How much of a touch the words keep (of the emphasis, 0–1; a long look reaches 0.7). */
const HANDLED = 0.25;

const idle = (f: () => void) => ((globalThis as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((g: () => void) => setTimeout(g, 200)))(f);

export class WallText {
  readonly items = new Map<string, TextItem>();
  private readonly lines = new Map<string, LineItem>();
  private readonly layout: SurfaceLayout;
  private readonly placements: Map<string, Placement>;
  private readonly drawingPlaces: Map<string, Placement>;
  private lastScale = 1;
  private readonly lineTex: THREE.CanvasTexture[];
  private readonly geo = new THREE.PlaneGeometry(1, 1);
  reducedMotion = false;
  /** How much faint writing is strengthened (the look's, with the room's light; 1 = as written). */
  faintBoost = 1;
  /** Writing in the air (add to the scene): at most one piece, which goes when approached. */
  readonly air = new THREE.Group();
  private airItem: AirItem | null = null;
  /** The key light's strength relative to the room's usual (the shadow follows it). */
  airShadowLight = 1;
  /** Told once when the writing in the air goes: rubbed out by someone coming close, or simply fading. */
  onAirGone: ((how: 'approach' | 'faded', at: THREE.Vector3) => void) | null = null;

  private readonly room: Room;
  constructor(room: Room, seed: number) {
    this.room = room;
    // The drawings already on the walls have their places first: nothing is written over them.
    this.drawingPlaces = drawingSpots(DRAWINGS);
    ({ placements: this.placements, layout: this.layout } = layoutPhrases(PHRASES, (p) => measureText(p.text, p.hand, p.size), seed, [...this.drawingPlaces.values()]));
    this.lineTex = [pencilLineTexture(1), pencilLineTexture(2), pencilLineTexture(3)];
    // Writing is made when it is first needed: the room begins nearly empty, and baking every
    // phrase up front would cost a phone seconds and tens of megabytes.
  }

  /** The item for a phrase (or a drawing), made the first time it is asked for. */
  private ensure(id: string): TextItem | undefined {
    const have = this.items.get(id);
    if (have) return have;
    const def = DRAWING_BY_ID.get(id);
    if (def) return this.createDrawing(def);
    const p = PHRASE_BY_ID.get(id);
    const pl = this.placements.get(id);
    if (!p || !pl) return undefined;
    // A drawing made beside this line later: baked now, when the browser is idle, not in the frame it is drawn.
    const later = DRAWINGS.find((d) => d.when !== 'start' && d.when.seen === id);
    if (later) idle(() => void this.ensure(later.id));
    const it = this.make(p.id, p.text, 'phrase', p.hand, p.size, pl);
    it.phrase = p;
    it.source = p.id;
    return it;
  }

  /** Make the writing for these phrases now (e.g. while the screen is dark), so writing them later costs nothing. */
  prepare(ids: string[]) {
    for (const id of ids) this.ensure(id);
  }

  /** A drawing: baked once from its strokes, on the wall in the writing's own material. */
  private createDrawing(def: DrawingDef): TextItem | undefined {
    let pl = this.drawingPlaces.get(def.id);
    if (!pl && def.beside) {
      pl = drawingBeside(this.layout, def, this.placementOf(def.beside)) ?? undefined;
      if (pl) this.drawingPlaces.set(def.id, pl);
    }
    if (!pl) return undefined;
    const bake = bakeDrawing(def);
    const [w, h] = bakedSize(def, bake);
    const placement = { ...pl, rot: def.upright ? 0 : ((hashString(def.id) % 7) - 3) * 0.012 };
    const it = this.make(def.id, '', 'drawing', def.hand, 's', placement, { tex: inkTexture(bake.data, bake.W, bake.H), w, h, words: bake.words, duration: bake.duration });
    it.uniforms.uThin.value = def.style === 'ghost' ? 0 : 0.5;
    it.strength = def.strength;
    return it;
  }

  /** A drawing drawn while someone watches: stroke by stroke, the hand's own pace. False if there was no room for it. */
  draw(id: string): boolean {
    if (!this.ensure(id)) return false;
    this.writeOn(id);
    return true;
  }

  private make(key: string, text: string, purpose: Purpose, hand: Hand, size: Size, placement: Placement, bake: TextBake = textTexture(text, hand, size, key)): TextItem {
    const { mat, uniforms } = makeTextMaterial(bake.tex, hand, bake.w, bake.h, hashString(key), bake.duration);
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.scale.set(bake.w, bake.h, 1);
    mesh.renderOrder = 2;
    mesh.visible = false;
    mesh.receiveShadow = true;
    this.room.frames[placement.surface].writing.add(mesh);
    const it: TextItem = {
      key, text, purpose, phrase: null, source: null, hand, size, placement, mesh, uniforms,
      vis: 0, target: 0, rate: 0.1, shy: 1, emphasis: 0, pressed: 0, handled: 0, presses: 0, expires: Infinity,
      centre: new THREE.Vector3(), normal: new THREE.Vector3(),
      words: bake.words, duration: bake.duration, plan: null, strength: 1, wash: 0, gap: null, recede: null,
    };
    this.position(it);
    this.items.set(key, it);
    return it;
  }

  private position(it: TextItem) {
    const pl = it.placement;
    const l = this.room.local(pl.surface, pl.u, pl.v);
    it.mesh.position.set(l.x, l.y, 0.0004 + (hashString(it.key) % 7) * 0.0001);
    it.mesh.rotation.z = pl.rot;
    this.room.world(pl.surface, pl.u, pl.v, it.centre);
    this.room.normal(pl.surface, it.normal);
  }

  /** Show without animation (already there). */
  setShown(id: string) {
    const it = this.ensure(id);
    if (!it) return;
    it.vis = it.target = 1;
    it.plan = null;
    it.mesh.visible = true;
  }

  /** Writing that isn't there yet is written by hand; writing already half there comes back in patches. */
  reveal(id: string, seconds: number) {
    const it = this.ensure(id);
    if (!it) return;
    if (it.vis <= 0.02) {
      this.writeOn(id);
      return;
    }
    this.fadeTo(it, 1, seconds);
    it.mesh.visible = true;
  }

  private fadeTo(it: { target: number; rate: number }, target: number, seconds: number) {
    it.target = target;
    it.rate = 1 / Math.max(0.5, seconds);
  }

  /**
   * A hand writes this (again, if it was there: it is gone at once and written anew). On its own,
   * or — with `speech` (the recording's character timing for this exact text) and `audioStart`
   * (wall-clock time the recording starts) — following the voice. `upto` stops after that many
   * words: a sentence nobody finished; `instant`: as far as it goes, at once (a skipped opening);
   * `after`: how long before the hand begins (s). Returns the wall-clock time the hand will be done.
   */
  writeOn(id: string, o: { speech?: [number, number][]; audioStart?: number; upto?: number | undefined; instant?: boolean; after?: number } = {}): number {
    const it = this.ensure(id);
    if (!it) return 0;
    const start = wallClock() + (o.after ?? 0);
    const cap = o.upto !== undefined && o.upto < it.words.length ? it.words[Math.max(0, o.upto - 1)][1] : it.duration;
    // Reduced motion: no stroke-by-stroke animation; the writing is simply there, word by word, quickly.
    let segments: Segment[] | null = null;
    if (o.speech?.length === it.text.length && o.audioStart !== undefined) segments = speechPlan(it.text, it.words, o.speech, o.audioStart);
    else if (this.reducedMotion) segments = it.words.map(([a, b], k): Segment => [start + k * 0.15, start + k * 0.15 + 0.01, a, b]);
    it.plan = { start, segments, floor: o.instant ? cap : 0, cap };
    it.vis = it.target = 1;
    it.mesh.visible = true;
    return segments ? segments[segments.length - 1][1] : start + cap;
  }

  /** The words the hand is writing or about to, in order: when each is written (wall clock), and from where to where (world). */
  handPath(id: string): HandStroke[] {
    const it = this.items.get(id);
    const plan = it?.plan;
    if (!it || !plan) return [];
    const pl = it.placement;
    const out: HandStroke[] = [];
    for (const [k, [i0, i1]] of wordRanges(it.text).entries()) {
      const [h0, h1] = it.words[k];
      if (h0 >= plan.cap) break;
      const [start, end] = plan.segments?.[k] ?? [plan.start + h0, plan.start + h1];
      const at = wordPosition(it.text, i0, i1 - i0, it.hand, it.size);
      const u = pl.u - pl.w / 2 + at.x, v = pl.v + pl.h / 2 - ((at.line + 0.5) * pl.h) / at.lines;
      out.push({ start, end, from: this.room.world(pl.surface, u, v).toArray(), to: this.room.world(pl.surface, u + at.w, v).toArray() });
    }
    return out;
  }

  /** Let the hand go on with a sentence it stopped, after `pause` seconds. */
  finish(id: string, pause = 0.4) {
    const it = this.items.get(id);
    if (!it?.plan || it.plan.cap >= it.duration) return;
    const done = it.plan.cap;
    it.plan = { start: wallClock() + pause - done, segments: null, floor: done, cap: it.duration };
  }

  /** Index (in the text) of the first character the hand hasn't reached, for an unfinished line. */
  nextWordStart(id: string): number | null {
    const it = this.items.get(id);
    const plan = it?.plan;
    if (!it || !plan || plan.cap >= it.duration) return null;
    const k = it.words.findIndex(([, end]) => end > plan.cap + 1e-3);
    return k < 0 ? null : (wordRanges(it.text)[k]?.[0] ?? null);
  }

  /** Is the hand still writing this? */
  writing(id: string): boolean {
    const plan = this.items.get(id)?.plan;
    return !!plan && handAt(plan, wallClock()) < plan.cap;
  }

  /** Has the hand stopped part-way? */
  unfinished(id: string): boolean {
    const it = this.items.get(id);
    return !!it?.plan && it.plan.cap < it.duration;
  }

  /** How much of it a hand has written so far (for tests). */
  writtenFraction(id: string): number {
    const it = this.items.get(id);
    if (!it || it.vis <= 0) return 0;
    return it.plan ? Math.min(1, handAt(it.plan, wallClock()) / Math.max(1e-3, it.duration)) : 1;
  }

  hide(id: string, seconds: number) {
    const it = this.items.get(id);
    if (it) this.fadeTo(it, 0, seconds);
  }

  placementOf(id: string): Placement | undefined {
    return this.items.get(id)?.placement ?? this.placements.get(id);
  }

  /** Where a phrase is (or would be) written, in world space, without making it. */
  whereIs(id: string): { surface: Surface; centre: THREE.Vector3 } | undefined {
    const pl = this.placementOf(id);
    return pl && { surface: pl.surface, centre: this.room.world(pl.surface, pl.u, pl.v, new THREE.Vector3()) };
  }

  /**
   * Write a phrase in the air at `at` (world), facing `face`, by the same hand as on the walls
   * but fainter, on no surface at all. It holds its orientation (it is not a sign that turns to
   * follow you) and is legible only from about where it was written to: turn its edge to you and
   * it is gone, and from behind there is nothing. It goes, rubbed out of the air, when the
   * visitor comes within `goesAt` metres of it, or after `ttl` seconds. One at a time.
   */
  writeInAir(o: { key: string; phraseId: string; at: THREE.Vector3; face: THREE.Vector3; light?: THREE.Vector3; goesAt?: number; ttl?: number; now: number }): boolean {
    const p = PHRASE_BY_ID.get(o.phraseId);
    if (!p || this.airItem) return false;
    // In short lines, a narrow block that can stand beside the chair rather than across it.
    const { tex, w, h, duration } = textTexture(p.text, p.hand, p.size, o.key, 2048, 0.85);
    const { mat, uniforms } = makeTextMaterial(tex, p.hand, w, h, hashString(o.key), duration);
    mat.polygonOffset = false;
    uniforms.uWrite.value = 0;
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.scale.set(w, h, 1);
    mesh.position.copy(o.at);
    mesh.lookAt(o.face.x, o.at.y, o.face.z);
    mesh.renderOrder = 3;
    this.air.add(mesh);
    const start = wallClock() + 0.6;
    this.airItem = {
      key: o.key, mesh, uniforms, duration, vis: 1, target: 1, rate: 1, opacity: HANDS[p.hand].opacity * 0.75, centre: o.at.clone(),
      plan: { start, segments: null, floor: this.reducedMotion ? duration : 0, cap: duration },
      facing: new THREE.Vector2(o.face.x - o.at.x, o.face.z - o.at.z).normalize(), born: o.now, goesAt: o.goesAt ?? 1.4, expires: o.now + (o.ttl ?? 45),
      shadow: o.light ? this.airShadow(mesh, o.light, tex, p.hand, [w, h], o.key, duration) : null,
    };
    return true;
  }

  /**
   * A faint shadow of the writing on the floor, cast by the light over the chair: the words'
   * own quad projected from the light onto the floor, the same writing sampled soft. It is
   * written and rubbed out with the words. It is what says they hang in the air.
   */
  private airShadow(text: Ink, light: THREE.Vector3, tex: THREE.Texture, hand: Hand, [w, h]: [number, number], key: string, duration: number): AirShadow {
    // A strip in six rows, so the trapezoid the light casts doesn't fold the writing along its diagonal.
    const geo = new THREE.PlaneGeometry(1, 1, 1, 6);
    const local = Float32Array.from(geo.attributes.position.array);
    const n = geo.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    const { mat, uniforms } = makeTextMaterial(tex, hand, w, h, hashString(key), duration);
    mat.color.set(0x000000);
    // Soft enough that no letter can be read: grey under the words, not a mirror of them.
    uniforms.uLod.value = 4;
    uniforms.uTooth.value = 0;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    this.air.add(mesh);
    const shadow = { mesh, uniforms, light, local };
    this.projectShadow(text, shadow);
    // Wound to face up, whichever way the words face.
    const idx = present(geo.index, 'index'), pos = geo.attributes.position;
    const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i)));
    if (b.sub(a).cross(c.sub(a)).y < 0) {
      for (let i = 0; i < idx.count; i += 3) {
        const t = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, t);
      }
      idx.needsUpdate = true;
    }
    return shadow;
  }

  private readonly tmp = new THREE.Vector3();
  /** Cast the words' quad from the light onto the floor (every frame: the light drifts, the words bob). */
  private projectShadow(text: Ink, s: AirShadow) {
    text.updateMatrixWorld();
    const pos = s.mesh.geometry.attributes.position;
    const L = s.light, y0 = 0.003, p = this.tmp;
    for (let i = 0; i < pos.count; i++) {
      p.set(s.local[i * 3], s.local[i * 3 + 1], 0).applyMatrix4(text.matrixWorld);
      const k = (L.y - y0) / Math.max(0.05, L.y - p.y);
      pos.setXYZ(i, L.x + (p.x - L.x) * k, y0, L.z + (p.z - L.z) * k);
    }
    pos.needsUpdate = true;
  }

  /** Where the writing in the air is, while it is there (for keyboard navigation). */
  get airCentre(): THREE.Vector3 | null {
    const a = this.airItem;
    return a && a.target > 0 ? a.centre.clone() : null;
  }

  /** The writing in the air, if any, and how much of it is there (for tests). */
  get airState(): { key: string; written: number; vis: number } | null {
    const a = this.airItem;
    return a && { key: a.key, written: a.plan ? Math.min(1, handAt(a.plan, wallClock()) / a.duration) : 1, vis: a.vis };
  }

  private updateAir(dt: number, now: number, pos: THREE.Vector3, env: Environment) {
    const a = this.airItem;
    if (!a) return;
    const d = Math.hypot(pos.x - a.centre.x, pos.z - a.centre.z);
    if (a.target > 0 && (d < a.goesAt || now > a.expires)) {
      // Coming close rubs it out quickly, before anyone could walk through it; left alone, it thins away slowly.
      const close = d < a.goesAt;
      this.fadeTo(a, 0, close ? 0.9 : 10);
      this.onAirGone?.(close ? 'approach' : 'faded', a.centre.clone());
    }
    // Barely drifting (1.5 cm over seven seconds): held up by nothing.
    a.mesh.position.y = a.centre.y + 0.0075 * Math.sin(((now - a.born) / 7) * Math.PI * 2);
    // Full within 35° of where it faces, gone by 65°.
    const cos = d > 1e-3 ? (a.facing.x * (pos.x - a.centre.x) + a.facing.y * (pos.z - a.centre.z)) / d : 1;
    const facing = smoothstep(Math.cos((65 * Math.PI) / 180), Math.cos((35 * Math.PI) / 180), cos);
    a.vis = toward(a.vis, a.target, a.rate * dt);
    a.plan = writeStep(a.plan, a.duration, a.uniforms);
    a.uniforms.uReveal.value = a.vis;
    a.uniforms.uOpacity.value = clamp(a.opacity * env.textContrast * facing);
    if (a.shadow) {
      this.projectShadow(a.mesh, a.shadow);
      const s = a.shadow.uniforms;
      s.uWrite.value = a.uniforms.uWrite.value;
      s.uReveal.value = a.vis;
      // Words that can't be seen from here (edge-on, from behind) cast nothing either.
      s.uOpacity.value = 0.22 * this.airShadowLight * facing;
    }
    if (a.vis <= 0 && a.target <= 0) {
      drop(a.mesh, a.mesh.material.map, a.mesh.material);
      if (a.shadow) drop(a.shadow.mesh, a.shadow.mesh.geometry, a.shadow.mesh.material);
      this.airItem = null;
    }
  }

  /**
   * Write new text: beside a phrase (`beside`), by a drawing (`by`), near a point (`near`) or
   * somewhere on a surface. Returns false if there was no room.
   */
  write(o: WriteOptions & { beside?: string | undefined; surface?: Surface | undefined; near?: { u: number; v: number } | undefined; by?: string | undefined; ttl: number }): boolean {
    if (this.items.has(o.key)) return false;
    const spot = this.spotFor(o);
    if (spot) this.put(o, spot, o.ttl > 0 ? o.now + o.ttl : Infinity);
    return !!spot;
  }

  private put(o: WriteOptions, s: Spot, expires: number): Placement {
    const pl = this.layout.add({ surface: s.surface, ...s.rect, rot: tilt(o.key, s.tilt) });
    const it = this.make(o.key, o.text, o.purpose, o.hand, s.size, pl);
    it.source = o.source ?? null;
    it.expires = expires;
    if (o.start !== false) this.writeOn(o.key);
    return pl;
  }

  private spotFor(o: WriteOptions & { beside?: string | undefined; surface?: Surface | undefined; near?: { u: number; v: number } | undefined; by?: string | undefined }): Spot | null {
    const by = o.by ? this.spotBy(o.by, o) : null;
    if (by) return by;
    const m = measureText(o.text, o.hand, o.size);
    const target = o.beside ? this.placementOf(o.beside) : undefined;
    const surface = target?.surface ?? o.surface;
    const open = o.purpose === 'contribution';
    const spot = (rect: Rect | null, s = surface, size = o.size): Spot | null => (rect && s ? { surface: s, rect, size, tilt: 0.06 } : null);
    if (target) {
      const rect = this.layout.findBeside(target, m.w, m.h);
      // The heart's answer is beside the first line or not yet written: anywhere else on that wall it
      // reads as a line of its own, not an answer. (The room tries again as lines there fade.)
      if (rect || o.key.startsWith('heart:')) return spot(rect);
    }
    if (surface && o.near && o.purpose === 'recall' && isWall(surface) && o.key.startsWith('memory:')) return spot(this.inSight(surface, m, o.near));
    if (surface) {
      const L = this.layout;
      const rect =
        (o.near ? this.nearPoint(surface, m, o.near, open) : null) ??
        (target ? L.scan(surface, m.w, m.h, 0.02) : null) ??
        (open && surface === 'south'
          ? (L.findIn(surface, m.w, m.h, [0.3, 0.7], [1.0, 1.95], 0.05, 120, true) ?? L.findIn(surface, m.w, m.h, [0.08, 0.92], [0.6, 2.4], 0.03, 120, true))
          : L.findIn(surface, m.w, m.h, [0.05, 0.95], [0.9, Math.min(2.3, surfaceSize(surface).h - 0.2)], 0.03, 120)) ??
        L.scan(surface, m.w, m.h, 0.02, open);
      if (rect) return spot(rect);
    }
    if (!open) return null;
    // A visitor's words are always written: try the other walls, then the band kept for them, smaller.
    for (const s of ['south', 'north', 'east', 'west'] as const) {
      const rect = s === surface ? null : this.layout.scan(s, m.w, m.h, 0.02, true);
      if (rect) return spot(rect, s);
    }
    if (o.size === 'xs') return null;
    const xs = measureText(o.text, o.hand, 'xs');
    return spot(this.layout.scan('south', xs.w, xs.h, 0, true), 'south', 'xs');
  }

  /**
   * Written by a drawing (a memory's line, by the drawing it opens from): in the place kept for it
   * there, else as close to it as the wall allows, under it or beside it, in a smaller hand if that
   * is what fits.
   */
  private spotBy(id: string, o: WriteOptions): Spot | null {
    const by = this.items.get(id)?.placement ?? this.drawingPlaces.get(id);
    if (!by) return null;
    const kept = this.keptBy(by, o.source);
    if (kept) return { surface: by.surface, rect: kept, size: o.size, tilt: 0.04 };
    for (const size of [o.size, 'xs'] as const) {
      const rect = this.byDrawing(by, measureText(o.text, o.hand, size));
      if (rect) return { surface: by.surface, rect, size, tilt: 0.04 };
    }
    return null;
  }

  /** The place its phrase has had by a drawing since the room was laid out (`at`): taken now, once. */
  private keptBy(d: Placement, id: string | undefined): Rect | null {
    const own = id !== undefined && PHRASE_BY_ID.get(id)?.at ? this.placements.get(id) : undefined;
    if (id === undefined || own?.surface !== d.surface || this.items.has(id)) return null;
    this.layout.remove(own);
    this.placements.delete(id);
    return { u: own.u, v: own.v, w: own.w, h: own.h };
  }

  /** Under a drawing, else to its left or right. */
  private byDrawing(d: Placement, m: { w: number; h: number }): Rect | null {
    const W = surfaceSize(d.surface).w;
    const left = d.u - d.w / 2, right = d.u + d.w / 2, foot = d.v - d.h / 2;
    const regions: [[number, number], [number, number]][] = [
      [[left - 0.1, left + m.w + 0.1], [foot - m.h - 0.25, foot - 0.02]],
      [[left - m.w - 0.2, left - 0.02], [foot - 0.1, d.v + d.h / 2]],
      [[right + 0.02, right + m.w + 0.2], [foot - 0.1, d.v + d.h / 2]],
    ];
    for (const [ur, vr] of regions) {
      const rect = this.layout.findIn(d.surface, m.w, m.h, [Math.max(0, ur[0]) / W, Math.min(W, ur[1]) / W], [Math.max(0.3, vr[0]), vr[1]], 0.03, 120, true);
      if (rect) return rect;
    }
    return null;
  }

  /** Near a point on a surface, in widening rings. */
  private nearPoint(surface: Surface, m: { w: number; h: number }, near: { u: number; v: number }, open: boolean): Rect | null {
    const size = surfaceSize(surface);
    for (const spread of [0.5, 1, 1.8]) {
      const u: [number, number] = [(near.u - spread - m.w / 2) / size.w, (near.u + spread + m.w / 2) / size.w];
      const v: [number, number] = [Math.max(0.3, near.v - spread * 0.5 - m.h / 2), Math.min(size.h - 0.15, near.v + spread * 0.5 + m.h / 2)];
      const rect = this.layout.findIn(surface, m.w, m.h, u, v, 0.03, 120, open);
      if (rect) return rect;
    }
    return null;
  }

  /**
   * A memory's line, offered where the visitor looks: at a height it can be read at, as near
   * their line of sight as the wall allows, or not at all (it is offered again elsewhere). The
   * whole-wall scan put it by the skirting, out of frame on a phone (QA, 2026-11-06). Close to
   * where they look it may go into the space kept behind the chair, as an answer may: from the
   * chair, facing the wall behind it, that is where they look, and the rest of the band is full.
   * Only that space: the band kept on the south wall is the visitors' own.
   */
  private inSight(surface: Surface, m: { w: number; h: number }, near: { u: number; v: number }): Rect | null {
    const behindChair = surface === 'north';
    const W = surfaceSize(surface).w;
    const across = (spread: number): [number, number] => [Math.max(0, near.u - spread - m.w / 2) / W, Math.min(W, near.u + spread + m.w / 2) / W];
    const band = (spread: number, open: boolean) => this.layout.findIn(surface, m.w, m.h, across(spread), [0.9, 1.85], 0.02, 160, open);
    for (const spread of [0.4, 0.9, 1.6, W]) {
      const rect = band(spread, false) ?? (behindChair && spread <= 0.9 ? band(spread, true) : null);
      if (rect) return rect;
    }
    // (The tries are random: before it is given up, the band is gone over cell by cell, so a
    // narrow place they missed is still found.)
    return (
      (behindChair ? this.layout.scanIn(surface, m.w, m.h, across(0.9), [0.9, 1.85], 0.02, near, true) : null) ??
      this.layout.scanIn(surface, m.w, m.h, [0, 1], [0.9, 1.85], 0.02, near, false)
    );
  }

  /**
   * Write a line under another inside a place on its wall (`within`, in the writing group's metres,
   * as the memory window gives a painting's place): just under it and close, clear of what is
   * already written there (decisions 122, 133, 136 and 137). The places kept for lines not yet shown
   * give way, and are found again elsewhere on their wall; a line with its own place close by
   * waits, as does one with no room left on its wall. The ids of the lines that wait (the room keeps
   * them off the walls from then on), or null, and nothing written, if nothing fits.
   */
  writeWithin(o: WriteOptions & { under: string; within: { cx: number; cy: number; w: number; h: number } }): string[] | null {
    if (this.items.has(o.key)) return null;
    const anchor = this.items.get(o.under)?.placement;
    if (!anchor || !isWall(anchor.surface)) return null;
    const size = surfaceSize(anchor.surface), s = this.room.scale;
    const within = { u: o.within.cx / s + size.w / 2, v: o.within.cy + size.h / 2, w: o.within.w / s, h: o.within.h };
    const m = measureText(o.text, o.hand, o.size);
    // (A line not yet on any wall keeps a place: one with no place of its own can go elsewhere, one
    // with its own place can only wait, as can one made ahead (the opening's) and not yet written.)
    const slots = new Map<Placement, string>(), own = new Map<Placement, string>();
    for (const [id, pl] of this.placements) {
      const made = this.items.get(id);
      if (!made) (PHRASE_BY_ID.get(id)?.at ? own : slots).set(pl, id);
      else if (made.placement === pl && made.vis <= 0.05 && made.target <= 0) own.set(pl, id);
    }
    // (What is already written on that wall, drawings too, its own line aside.)
    const written = [...this.items.values()].filter((it) => it.key !== o.under && it.placement.surface === anchor.surface && (it.vis > 0.05 || it.target > 0)).map((it) => it.placement);
    const found = this.layout.findUnder(anchor, m.w, m.h, within, (p) => slots.has(p), written, (p) => own.has(p));
    if (!found) return null;
    for (const p of found.displaced) this.layout.remove(p);
    const pl = this.put(o, { surface: anchor.surface, rect: found.rect, size: o.size, tilt: 0.04 }, Infinity);
    // (Kept clear for the rest of the visit: nothing placed after it, those lines included, comes
    // within 20 cm.)
    this.layout.add({ surface: anchor.surface, u: pl.u, v: pl.v, w: pl.w + 0.4, h: pl.h + 0.4, rot: 0 });
    // (A line moved has no place of its own: it goes elsewhere on its wall, or, with no room left
    // there, waits with the others rather than go to another wall: QA, 2026-10-20.)
    const waiting = found.waiting.map((p) => must(own, p));
    for (const p of found.displaced) {
      const id = must(slots, p);
      const moved = this.layout.placeOn(must(PHRASE_BY_ID, id), (q) => measureText(q.text, q.hand, q.size));
      if (moved) this.placements.set(id, moved);
      else {
        this.placements.delete(id);
        waiting.push(id);
      }
    }
    return waiting;
  }

  private addLine(key: string, shape: LineItem['shape'], target: number, expires: number) {
    const of = shape.kind === 'link' ? shape.a : shape.of;
    const mat = inTheRoom(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4a4b50'),
      map: this.lineTex[hashString(key) % this.lineTex.length],
      transparent: true,
      ...INK,
      depthWrite: false,
      opacity: 0,
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }), { relief: true });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.renderOrder = 3;
    this.room.frames[of.surface].writing.add(mesh);
    const ln: LineItem = { key, mesh, vis: 0, target, expires, shape };
    this.lines.set(key, ln);
    this.positionLine(ln);
  }

  /** A faint pencil line joining two phrases on the same surface. */
  link(a: string, b: string, ttl: number, now: number): boolean {
    const pa = this.items.get(a)?.placement, pb = this.items.get(b)?.placement;
    const key = `link:${a}:${b}`;
    if (!pa || pa.surface !== pb?.surface || this.lines.has(key)) return false;
    this.addLine(key, { kind: 'link', a: pa, b: pb }, 0.5, now + ttl);
    return true;
  }

  strike(id: string, now: number, ttl = 0) {
    const pl = this.items.get(id)?.placement;
    const key = `strike:${id}`;
    if (pl && !this.lines.has(key)) this.addLine(key, { kind: 'strike', of: pl }, 0.6, ttl ? now + ttl : Infinity);
  }

  private positionLine(ln: LineItem) {
    const sh = ln.shape;
    if (sh.kind === 'strike') {
      const p = sh.of;
      const l = this.room.local(p.surface, p.u, p.v);
      ln.mesh.position.set(l.x, l.y - p.h * 0.05, 0.0014);
      ln.mesh.scale.set(p.w * 0.95, Math.max(0.012, p.h * 0.1), 1);
      ln.mesh.rotation.z = p.rot + 0.02;
      return;
    }
    const a = this.room.local(sh.a.surface, sh.a.u, sh.a.v);
    const b = this.room.local(sh.a.surface, sh.b.u, sh.b.v);
    const len = a.distanceTo(b);
    const n = b.clone().sub(a).normalize();
    // Start and end just outside each phrase's box.
    const shrink = (p: Placement) => Math.min(p.w / 2 / Math.max(0.01, Math.abs(n.x)), p.h / 2 / Math.max(0.01, Math.abs(n.y))) + 0.04;
    const s0 = shrink(sh.a);
    const L = Math.max(0.05, len - s0 - shrink(sh.b));
    const mid = a.clone().add(n.clone().multiplyScalar(s0 + L / 2));
    ln.mesh.position.set(mid.x, mid.y, 0.0012);
    ln.mesh.scale.set(L, 0.022, 1);
    ln.mesh.rotation.z = Math.atan2(n.y, n.x);
  }

  /** Every piece of writing that is this line (where it was written, and wherever it was written again). */
  keysOf(phraseId: string): string[] {
    return [...this.items.values()].filter((it) => it.purpose !== 'drawing' && (it.source === phraseId || it.key === phraseId)).map((it) => it.key);
  }

  /**
   * One word of a line goes, over `seconds`, as if rubbed out (a ghost of it stays). Returns
   * false if the line or the word isn't there.
   */
  loseWord(key: string, word: string, seconds: number): boolean {
    const it = this.items.get(key);
    if (!it?.text) return false;
    const k = wordRanges(it.text).findIndex(([a, b]) => it.text.slice(a, b).toLowerCase().replace(/[^a-z']/g, '') === word.toLowerCase());
    if (k < 0 || k >= it.words.length) return false;
    const [lo, hi] = wordBand(it.words, it.duration, k);
    it.gap = { lo, hi, gone: it.gap?.gone ?? 0, target: 1, rate: 1 / Math.max(0.5, this.reducedMotion ? seconds * 1.5 : seconds) };
    return true;
  }

  /**
   * Made but not yet seen (`write` with `start: false`): it is simply there, as if it always had
   * been, coming up in patches over `seconds`. Never the hand writing it.
   */
  appear(key: string, seconds: number): void {
    const it = this.items.get(key);
    if (!it) return;
    it.plan = null;
    it.uniforms.uWrite.value = 2;
    it.vis = 0;
    this.fadeTo(it, 1, seconds);
    it.mesh.visible = true;
  }

  /** The line becomes harder to read as one comes close (for the rest of the visit, or until `amount` 0). */
  recede(key: string, amount: number): void {
    const it = this.items.get(key);
    if (it) it.recede = { amount, k: it.recede?.k ?? 0, near: 0, far: 0, away: it.recede?.away ?? false, once: it.recede?.once ?? false };
  }

  /**
   * Rub out a piece of writing except for one word, which stays where it was written.
   * The remaining word becomes its own item, `${key}:kept`.
   */
  erode(key: string, keep: string, now: number): boolean {
    const it = this.items.get(key);
    if (!it || it.vis <= 0 || !keep) return false;
    const text = it.text;
    // (`keep` has its apostrophes straightened, one character for one, so the index holds in the text as written.)
    const idx = text.toLowerCase().replace(/[’']/g, "'").indexOf(keep);
    const word = idx >= 0 ? text.slice(idx, idx + keep.length) : keep;
    const m = measureText(word, it.hand, it.size);
    const pl = it.placement;
    // (Where it was written: its own line of the wrapped text, and how far along it.)
    const at = idx >= 0 ? wordPosition(text, idx, keep.length, it.hand, it.size) : { line: 0, lines: 1, x: 0, w: 0 };
    const left = pl.u - pl.w / 2 + at.x;
    const kept = this.layout.add({
      surface: pl.surface,
      u: Math.min(left + m.w / 2, pl.u + pl.w / 2 - m.w / 2),
      v: pl.v + pl.h / 2 - ((at.line + 0.5) * pl.h) / at.lines,
      w: m.w, h: m.h, rot: pl.rot,
    });
    const k = this.make(`${key}:kept`, word, it.purpose, it.hand, it.size, kept);
    k.vis = 0.5;
    this.fadeTo(k, 1, 6);
    k.mesh.visible = true;
    k.expires = it.expires;
    // The rest is rubbed out, slowly and unevenly, and let go.
    this.fadeTo(it, 0, 9);
    it.expires = Math.min(it.expires, now);
    return true;
  }

  removeContributions() {
    for (const it of this.items.values())
      if (it.purpose === 'contribution') {
        this.fadeTo(it, 0, 3);
        it.expires = -Infinity;
      }
  }

  /**
   * The visitor touched these words: the ink takes the touch, and keeps a little of it for some
   * minutes, like handled paper. Touching again never deepens it: each further touch can leave less
   * than the last, never more (docs/reviews/2026-11-core-loop.md).
   */
  press(key: string): void {
    const it = this.items.get(key);
    if (!it) return;
    it.pressed = 1;
    it.presses++;
    it.handled = Math.max(it.handled, HANDLED * 0.6 ** (it.presses - 1));
  }

  /** Which phrase holds the visitor's attention: nearest to the centre of view, within its own angular size. */
  attention(cam: THREE.Camera): string | null {
    const pos = cam.getWorldPosition(new THREE.Vector3());
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    let best: string | null = null;
    let bestScore = Infinity;
    const to = new THREE.Vector3();
    for (const it of this.items.values()) {
      if (it.vis < 0.35 || !it.source) continue;
      const dist = to.copy(it.centre).sub(pos).length();
      // Out of reach, behind the surface, or too small to read from here.
      if (dist > 6.5 || dist < 0.2 || it.normal.dot(to) > 0 || Math.atan2(it.placement.h, dist) < 0.006) continue;
      const half = Math.atan2(Math.max(it.placement.w, it.placement.h * 2) / 2, dist) + 0.04;
      const score = fwd.angleTo(to) / half;
      if (score <= 1 && score < bestScore) {
        bestScore = score;
        best = it.key;
      }
    }
    return best;
  }

  update(dt: number, now: number, cam: THREE.Camera, env: Environment, gazeId: string | null, gazeFor: number) {
    if (Math.abs(this.room.scale - this.lastScale) > 0.0005) {
      this.lastScale = this.room.scale;
      for (const it of this.items.values()) this.position(it);
      for (const ln of this.lines.values()) this.positionLine(ln);
    }
    const pos = cam.getWorldPosition(new THREE.Vector3());
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    const to = new THREE.Vector3();
    this.updateAir(dt, now, pos, env);
    for (const it of [...this.items.values()]) {
      if (now > it.expires && it.target > 0) this.fadeTo(it, 0, 12);
      it.vis = toward(it.vis, it.target, it.rate * dt);
      if (it.vis <= 0 && it.target <= 0) {
        it.mesh.visible = false;
        if (it.purpose !== 'phrase' && it.expires !== Infinity) {
          drop(it.mesh, it.mesh.material.map, it.mesh.material);
          this.layout.remove(it.placement);
          this.items.delete(it.key);
        }
        continue;
      }
      it.mesh.visible = true;
      const dist = to.copy(it.centre).sub(pos).length();
      // Distance legibility: small and faint writing needs you to come close; drawings are found
      // rather than displayed, barely there from across the room.
      const legible = legibility(it, dist);
      // Shy writing withdraws from a direct look.
      if (it.phrase?.shy) {
        const target = fwd.angleTo(to) < 0.16 && dist < 6 ? 0.06 : 1;
        it.shy = approach(it.shy, target, dt, target < it.shy ? 0.7 : 2.2);
      }
      const gazed = gazeId === it.key;
      it.emphasis = approach(it.emphasis, gazed ? clamp((gazeFor - 0.8) / 3) * 0.7 : 0, dt, gazed ? 1.2 : 3);
      it.pressed = it.pressed < 0.01 ? 0 : approach(it.pressed, 0, dt, 0.8);
      // A touch leaves a little of itself on the words, fading over minutes (the hand's, not the eye's).
      it.handled = it.handled < 0.005 ? 0 : approach(it.handled, 0, dt, 240);
      // Receding: the closer, the less of it (and a look doesn't bring it back); stepping back
      // returns it, more slowly than it went.
      if (it.recede) it.recede = recedeStep(it.recede, dist, dt);
      const recede = it.recede?.k ?? 0;
      it.emphasis *= 1 - recede;
      if (it.gap) {
        const g = it.gap;
        g.gone = toward(g.gone, g.target, g.rate * dt);
        it.uniforms.uGap.value.set(g.lo, g.hi, g.gone);
      }
      const base = HANDS[it.hand].opacity * it.strength * (1 - it.wash);
      // Pencil high on the tone curve loses contrast: the look gives it back. On a wall only the
      // faint (the strong lines held their own); on the floor by the chair, the brightest surface
      // in the room, all of it, and more.
      const wallBoosted = base < 0.4 ? Math.min(0.4, base * this.faintBoost) : base;
      const boosted = it.placement.surface === 'floor' ? Math.min(0.8, base * this.faintBoost ** 2) : wallBoosted;
      it.plan = writeStep(it.plan, it.duration, it.uniforms);
      it.uniforms.uReveal.value = it.vis * (1 - 0.55 * recede);
      it.uniforms.uOpacity.value = clamp(boosted * legible * Math.min(it.shy, 1 - 0.5 * recede) * env.textContrast * (1 + it.emphasis * 0.3));
      it.uniforms.uEmphasis.value = Math.min(1, Math.max(it.emphasis, it.handled) + it.pressed * 0.35);
    }
    for (const ln of [...this.lines.values()]) {
      if (now > ln.expires) ln.target = 0;
      ln.vis = approach(ln.vis, ln.target, dt, ln.target > ln.vis ? 2.5 : 4);
      ln.mesh.material.opacity = ln.vis * env.textContrast;
      if (ln.target === 0 && ln.vis < 0.01) {
        drop(ln.mesh, ln.mesh.material);
        this.lines.delete(ln.key);
      }
    }
  }

  private anchor(it: TextItem): Anchor | null {
    const pl = it.placement;
    if (!isWall(pl.surface)) return null;
    const l = this.room.local(pl.surface, pl.u, pl.v);
    const size = surfaceSize(pl.surface);
    const half = size.h / 2, halfW = (size.w / 2) * this.room.scale;
    // Inside the corners, above the skirting and its shadow gap, below the cornice.
    return { key: it.key, group: this.room.frames[pl.surface].writing, x: l.x, y: l.y, w: pl.w, h: pl.h, minX: -halfW + 0.1, maxX: halfW - 0.1, minY: -half + 0.1, maxY: half - 0.1 };
  }

  /**
   * Where a phrase is written now, to lay light across it: the visible piece of writing on a wall
   * that is (or repeats) it. The copy being looked at (or touched) first; then the one written for
   * the memory.
   */
  anchorOf(phraseId: string, preferKey?: string | null): Anchor | null {
    let best: TextItem | null = null;
    for (const it of this.items.values()) {
      if (it.vis < 0.5 || it.purpose === 'drawing' || it.source !== phraseId || !isWall(it.placement.surface)) continue;
      if (!best || it.key === preferKey || (best.key !== preferKey && it.key.startsWith('memory:'))) best = it;
    }
    return best && this.anchor(best);
  }

  /** The same, for one item by its key (a drawing a memory opens from). */
  anchorOfKey(key: string): Anchor | null {
    const it = this.items.get(key);
    return it && it.vis >= 0.2 ? this.anchor(it) : null;
  }

  /** A drawing now stands for a phrase: looking at it is meeting that phrase (a memory's drawing). */
  drawingMeans(key: string, phraseId: string): void {
    const it = this.items.get(key);
    if (it) it.source = phraseId;
  }

  /** Light washing a piece of writing out (0–1). */
  wash(key: string, amount: number) {
    const it = this.items.get(key);
    if (it) it.wash = amount;
  }

  /** The phrase a piece of writing is (or repeats). */
  phraseOf(key: string | null): string | null {
    return key ? (this.items.get(key)?.source ?? null) : null;
  }

  centreOf(key: string): THREE.Vector3 | null {
    return this.items.get(key)?.centre.clone() ?? null;
  }
}

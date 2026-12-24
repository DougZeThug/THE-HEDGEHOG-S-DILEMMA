import type { CueSheet } from './cueSheet';
import type { SheetSeed } from './timeline';
import type { Sway } from './behaviours';
import type { Marker, Sections } from './types';
import type { Spill } from '../world/living/Bleed';

/**
 * The living memories' playable definitions (docs/memories.md): what each one's authored
 * timeline is (its keyframes), what it sounds like (its cue
 * sheet; timing is on the timeline's markers), and the few procedural choices. Which phrase
 * opens which memory, and when, is the Director's (src/content/memories.ts).
 *
 * Loaded only with the memory runtime (a lazy chunk).
 */
/** A line told to a screen reader at a moment of a memory (see `announce`). */
export interface Announcement {
  at: number;
  text: string;
  inside?: boolean;
  wall?: boolean;
  shot?: number;
}

export interface MemoryDef {
  id: string;
  /** Art folder in public/memories/<art>/<variant>/. */
  art: string;
  variants: string[];
  /** Layers, back to front, with their kinds (from the art manifest; repeated here for the seed). */
  layers: string[];
  /** Fallbacks if the seed has no section or sound markers. */
  sections: Sections;
  markers: Marker[];
  seed: (variant: string) => SheetSeed;
  cues: (variant: string) => CueSheet;
  sways: Sway[];
  /** Seconds of a graceful early exit. */
  exit: number;
  /** The longest the living scene is held before it closes itself. */
  maxHold: number;
  /** Seconds sound may run on after the image has gone. */
  tail: number;
  /** What stays in the room after a natural close, and when it comes (seconds after `exit`). */
  bleed?: 'kitchen-light';
  bleedAt?: number;
  /** How deep the room hushes while it plays. */
  hush: number;
  /** A drawing on the room's wall the painting opens from, registered onto its lines. */
  opensFrom?: string;
  /** The white room's own light goes down to this while it plays (the door: evening). */
  roomDim?: number;
  /** What it does to the light of the room it plays in, where that is not as usual (docs/bleed.md). */
  spill?: Partial<Spill>;
  /** How long that dim holds once it goes (seconds from `exit`, its last four rising): 4. */
  roomDimOut?: number;
  /**
   * The variant whose music is the room's last (the woodland's afternoon): the room's drone is
   * silent from its start (a chord of the room's under it, a semitone from its key), and once it
   * has been seen the room plays no music of its own again that visit, the drone, its piano, its
   * humming: the music that belonged to that afternoon never returns, and nothing stands in for it
   * (the artist's brief of 2026-10-19; the creative and cinematic directors' reviews).
   */
  lastMusic?: string;
  /**
   * `false`: the room's drone is silent while it plays, and comes back after (a film with no score:
   * a chord under it would be one; the sound designer's review of "Almost", 2026-10-20).
   */
  drone?: false;
  /** What the picture is, for a screen reader (announced once, when it has formed). */
  describe: (variant: string) => string;
  /**
   * What changes later, told to a screen reader at the moment it happens (sequence seconds): only
   * to someone taken in (`inside`), only to someone it stayed on the wall for (`wall`), or only
   * while a close-up is shown (`shot`).
   */
  announce?: (variant: string) => Announcement[];
  /**
   * A line written where the painting was, as it goes (the woodland's: decisions 119–123): once, at
   * `at` (sequence seconds) of `variant`, in the hand and size of the memory's own line, under it
   * and inside the painting's former place; only for someone taken in, to a memory that played on
   * to there unbroken. Told to a screen reader as it is written.
   */
  coda?: { variant: string; at: number; text: string };
  /**
   * A living memory (animated, and entered): its scene's object names in the timeline (`scene`,
   * `figure:a`, `figure:b`) are added to the schema, and the variants that have a living scene in
   * the art manifest are drawn by it (src/memory/living/). The others play on the wall as usual,
   * but sunk in the plaster as the scene is, and over their words, which go to a trace as the
   * colour comes and come back with the pencil (src/App.ts).
   */
  living?: boolean;
  /**
   * Someone looking elsewhere when the picture would take them in may still be, once they turn to it,
   * until this moment (sequence seconds): so that they are inside well before the film's first cut,
   * or what it is about. After it the picture stays on its wall for them.
   */
  takesUntil?: number;
}

/**
 * The way into a living memory and back, as one breath (Inside.ts shapes it; docs/entrances.md, "The
 * pace"). In: the body drifts from `from`, less than a third of the way by the time the room has all
 * become its place (`turned`), hardly more while they stand in it; at `takes` they are taken, the
 * picture's own light comes up, and from `opens` to `covers` it opens until it is all there is, the
 * body carried with it. Back, from `exit`: the body and the picture together, quickest in the first
 * half, over `home` seconds, and at rest before anything in the room begins to go.
 */
function wayInAndBack(t: { from: number; turned: number; takes: number; opens: number; covers: number; exit: number; home: number }): Pick<SheetSeed['tracks'], string> {
  return {
    'scene.approach': [[t.from, 0, 'linear'], [t.turned, 0.39, 'linear'], [t.takes, 0.44], [t.covers + 1, 1, 'hold'], [t.exit, 1, 'linear'], [t.exit + t.home, 0]],
    // (0.68 to 1 is the opening: Inside.ts.)
    'scene.immerse': [[0, 0, 'hold'], [t.takes, 0, 'linear'], [t.opens, 0.68, 'linear'], [t.covers, 1, 'hold'], [t.exit, 1, 'linear'], [t.exit + 0.85 * t.home, 0.68, 'linear'], [t.exit + t.home, 0]],
  };
}

/**
 * Cereal: 22 s from the first graphite to the withdrawal, then the light goes down.
 *
 *   0.6      the kitchen is heard before anything is drawn
 *   0.6–3.6  the light finds the bowls and the spoon, then the rest of the drawing (graphite)
 *   1.5–5.5  the colour follows the light
 *   5.5      the scene is formed: the radio comes on (a folk waltz, the artist's choice)
 *   7.3      two people eating; 10.5 a laugh at the table; 15.2 one of them eating on
 *   7.4, 8.8 (once its voices are kept) "That's my bowl." / "It's the clean one." (memory-voices.json)
 *   5.5–22   living: one arc of light. The sun's pane slides off the words and down toward the
 *            table; it lifts a little after the laugh, then the evening goes down
 *   21.2     a spoon put down: the meal ends, and 0.8 s later the light answers
 *   22–28    the light recedes, taking the colour; the drawing stands alone, then sinks
 *   24       the kitchen's sun is in the room (the bleed), overlapping the painted one
 *   28–32    what stays
 *
 * A visitor who stays isn't held on a frozen frame: at 22 it closes itself.
 */
const CEREAL_SECTIONS: Sections = { active: 5.5, exit: 22, residue: 28, end: 32 };

export const CEREAL: MemoryDef = {
  id: 'cereal',
  art: 'cereal',
  variants: ['first', 'later'],
  layers: ['curtain', 'table', 'things', 'pencil', 'sun'],
  sections: CEREAL_SECTIONS,
  markers: [
    { label: 'bed:kitchen', position: 0.6 },
    { label: 'music:radio', position: 5.5 },
    { label: 'sfx:eating', position: 7.3 },
    // Just past the minimum hold (10): a visitor who stays that long hears the people, and
    // the light lifts with them. With its voices (memory-voices.json: 7.4, 8.8), the laugh answers them.
    { label: 'sfx:laugh', position: 10.5 },
    { label: 'sfx:eating-later', position: 15.2 },
    // (The file has 0.6 s of quiet before the clink: heard at about 21.8, just before the light goes.)
    { label: 'sfx:spoon-down', position: 21.2 },
  ],
  seed: (variant) => {
    const later = variant === 'later';
    return {
      tracks: {
        'window.sketch': [[0.6, 0], [3.6, 1]],
        'window.reveal': [[1.5, 0], [5.5, 1]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        // The light: it finds the spoon first, opens over the table, then drifts with the sun.
        'light.x': [[0, -0.03], [5.5, 0.06], [22, -0.08]],
        'light.y': [[0, -0.13], [5.5, 0]],
        'light.radius': [[0, 0.15], [5.5, 0.5]],
        'light.soft': [[0, 0.14]],
        // Late sun (about the kitchen-light memory's colour), warmer as the evening goes down.
        'light.warmth': [[0, later ? 3600 : 4000], [22, later ? 3200 : 3500]],
        'light.intensity': later
          ? [[0, 0], [4, 0.45], [22, 0.35], [28, 0]]
          : [[0, 0], [4, 0.6], [10, 0.6], [11.5, 0.7], [22, 0.5], [28, 0]],
        'light.roomSpill': [[0, 1]],
        // The sun's pane slides off the words and down toward the table, as the sun does.
        'layer:sun.x': [[0, 0], [22, -0.09]],
        'layer:sun.y': [[0, 0], [22, -0.05]],
        'layer:sun.opacity': [[0, 0], [3.5, 1]],
        'layer:pencil.opacity': [[0, 0.9]],
        'layer:curtain.opacity': [[0, 1]],
        'layer:table.opacity': [[0, 1]],
        'layer:things.opacity': [[0, 1]],
        // The whole kitchen coloured in, out of the drawing (docs/entrances.md): its lines, then its
        // colours; at the laugh, over the lines; and the colours lifted off again, the lines last.
        'turn.in': [[3.0, 0, 'linear'], [7.0, 1]],
        'turn.beat': later ? [[0, 0]] : [[10.5, 0, 'linear'], [11.6, 1]],
        'turn.out': [[22, 0, 'linear'], [28, 1]],
      },
      markers: [
        { label: 'active', position: CEREAL_SECTIONS.active },
        { label: 'exit', position: CEREAL_SECTIONS.exit },
        { label: 'residue', position: CEREAL_SECTIONS.residue },
        { label: 'end', position: CEREAL_SECTIONS.end },
        // Years later the bowls are empty: no radio, nobody eating, only the spoon put down.
        ...CEREAL.markers.filter((m) => !(later && /^(music:radio|sfx:eating)/.test(m.label))),
      ],
    };
  },
  cues: (variant) => ({
    // A small, bright kitchen.
    room: [0.5, 3, 0.18],
    cues: {
      // Levels are for the files as recorded, set by the sound designer from an offline render of
      // this chain, the air under everything. The air is made in the engine (synthAir.ts): the
      // recorded room tone came back as rumble. The radio and the eating are the artist's choices
      // from the options on the audition sheet (14 Oct); the first radio and spoons were turned down.
      'bed:kitchen': { asset: 'synth:air', gainDb: variant === 'later' ? -4 : 0, place: { u: 0.3, v: 0, d: 1 }, fadeIn: 3, fadeOut: 5 },
      // Two people, two bowls (recorded quiet: mean −41 dB), then one of them eating on (−34).
      'sfx:eating': { asset: 'mem:eating', take: 1, gainDb: 10, place: { u: -0.05, v: -0.25, d: 0.5 }, caption: '[two people eating]' },
      'sfx:eating-later': { asset: 'mem:eating', take: 0, gainDb: -1, place: { u: 0.05, v: -0.25, d: 0.6 } },
      'sfx:laugh': { asset: 'mem:laugh', gainDb: -12, place: { u: 0.15, v: -0.1, d: 1.2 }, lowpass: 5000, caption: '[a laugh at the table]' },
      'sfx:spoon-down': { asset: 'mem:spoon-bowl', take: 0, gainDb: -12, place: { u: 0.1, v: -0.25, d: 0.5 }, caption: '[a spoon put down]' },
      // The kitchen radio on the windowsill: a small speaker (no bass, no air), half-heard. A folk
      // waltz, guitar and fiddle (mean −16 dB, as the first radio was).
      'music:radio': { asset: 'music/memory-radio-folk-c.mp3', gainDb: -15.5, place: { u: 0.42, v: 0.05, d: 0.8 }, highpass: 380, lowpass: 3400, fadeIn: 1.5, fadeOut: 4, caption: '[a radio, low]' },
    },
  }),
  sways: [],
  exit: 2.4,
  maxHold: 22,
  tail: 3,
  bleed: 'kitchen-light',
  bleedAt: 2,
  describe: (v) => v === 'later'
    ? 'A drawing forms in the wall under the words: the same kitchen table later on, both bowls empty, the cereal box on its side.'
    : 'A drawing forms in the wall under the words: a kitchen table in late sun, two bowls that do not match, a spoon, the cereal box left out.',
  hush: 0.5,
};

/**
 * The bedroom ("I was happiest when nobody needed anything from me"): the longest, about 26 s.
 *
 *   0.3      a bird outside, over bare plaster (sound leads)
 *   1.5–4    the light finds the window, then the bed (graphite)
 *   2.5–7    the colour follows the light
 *   8        someone downstairs starts playing (the first note through the floor is an event)
 *   7–24     living: the morning gets on. The sun's pane slides along the bed and reaches the
 *            pillow's dent (where someone slept) at about 22; at 10.4 the curtain lifts once, on
 *            its sound, and the window brightens with it
 *   26–35    the light recedes, taking the colour, the drawing alone, the piano rings out; the sheet
 *            is drawn off last, slowly
 *
 * At dusk (a revisit): no birds, no piano; the sun lies on the wall above the bed and goes down.
 */
const BEDROOM_SECTIONS: Sections = { active: 7, exit: 26, residue: 33, end: 37 };

export const BEDROOM: MemoryDef = {
  id: 'bedroom',
  art: 'bedroom',
  variants: ['morning', 'dusk'],
  layers: ['room', 'curtain', 'bed', 'pencil', 'sun'],
  sections: BEDROOM_SECTIONS,
  markers: [
    { label: 'sfx:bird-1', position: 0.3 },
    { label: 'bed:air', position: 1 },
    { label: 'music:piano', position: 8 },
    { label: 'sfx:curtain', position: 9.8 },
  ],
  seed: (variant) => {
    const dusk = variant === 'dusk';
    return {
      tracks: {
        'window.sketch': [[1.5, 0], [4, 1]],
        'window.reveal': [[2.5, 0], [7, 1]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        // The light finds the window first, then opens over the bed.
        'light.x': [[1.5, 0.26], [7, 0], [26, 0.04]],
        'light.y': [[1.5, 0], [7, -0.08]],
        'light.radius': [[1.5, 0.14], [7, 0.52]],
        'light.soft': [[0, 0.16]],
        // Morning: pale, nearly white, warming a little as it gets on. Dusk: a sunset.
        'light.warmth': dusk ? [[0, 3300], [26, 2400]] : [[0, 5000], [22, 5400]],
        'light.intensity': dusk
          ? [[0, 0], [5, 0.9], [26, 0.3], [32, 0]]
          : [[0, 0], [6, 1.0], [10.4, 1.05], [11.4, 1.3], [12.6, 1.1], [22, 1.4], [26, 1.3], [32, 0]],
        'light.roomSpill': [[0, 0]],
        // The sun's pane slides along the bed toward the pillow (dusk: up the wall, fading).
        'layer:sun.x': dusk ? [[0, 0], [26, 0.04]] : [[0, 0], [22, -0.15]],
        'layer:sun.y': dusk ? [[0, 0], [26, 0.03]] : [[0, 0], [22, 0.02]],
        'layer:sun.opacity': [[0, 0], [3, 1]],
        // The curtain: one lift, its top on the rod, on the sound of it.
        'layer:curtain.skew': dusk ? [[0, 0], [12, 0], [13.2, 0.02], [15, 0]] : [[0, 0], [10.4, 0], [11.4, 0.035], [12.6, 0.012], [14.5, 0]],
        'layer:pencil.opacity': [[0, 0.9]],
        'layer:room.opacity': [[0, 1]],
        'layer:curtain.opacity': [[0, 1]],
        'layer:bed.opacity': [[0, 1]],
        // Under the sheet: drawn up over the room, settled as the piano's first note comes through the
        // floor (8.0), once lifted as the curtain is, and drawn off.
        'turn.in': [[1.4, 0, 'linear'], [8.0, 1]],
        'turn.beat': dusk ? [[12, 0, 'linear'], [15.2, 1]] : [[10.4, 0, 'linear'], [13.4, 1]],
        // (Slowest while its edge crosses what they are looking at.)
        'turn.out': [[27, 0, 'linear'], [29.5, 0.31, 'linear'], [34.1, 0.72, 'linear'], [35.6, 1]],
      },
      markers: [
        { label: 'active', position: BEDROOM_SECTIONS.active },
        { label: 'exit', position: BEDROOM_SECTIONS.exit },
        { label: 'residue', position: BEDROOM_SECTIONS.residue },
        { label: 'end', position: BEDROOM_SECTIONS.end },
        ...(dusk ? [{ label: 'bed:air', position: 1 }, { label: 'sfx:curtain', position: 11.4 }] : BEDROOM.markers),
      ],
    };
  },
  cues: (variant) => ({
    // A small, soft, rather dead room (bedding, curtains).
    room: [0.3, 2, 0.12],
    // Levels set from the files as measured (mean: bird −23, curtain −36, piano −21).
    cues: {
      'bed:air': { asset: 'synth:air', take: 3, gainDb: variant === 'dusk' ? -6 : -2, place: { u: 0.3, v: 0, d: 1 }, fadeIn: 3, fadeOut: 9 },
      // A bird outside, beyond the window: distance made here, not in the recording.
      'sfx:bird-1': { asset: 'mem:bird', take: 0, gainDb: -10, place: { u: 0.3, v: 0.1, d: 4 }, lowpass: 6000, fadeIn: 0.04, caption: '[a bird outside]' },
      'sfx:curtain': { asset: 'mem:curtain-breeze', gainDb: 3, place: { u: 0.13, v: 0, d: 0.4 }, caption: '[the curtain stirs]' },
      // Someone downstairs, playing for themselves: below, muffled by the floor. The first note
      // is heard, not faded in.
      'music:piano': { asset: 'music/memory-bedroom.mp3', gainDb: -14, place: { u: -0.1, v: -1.3, d: 2 }, lowpass: 1000, fadeIn: 0.3, fadeOut: 8, caption: '[a piano, downstairs]' },
    },
  }),
  // The curtain at rest, barely breathing at its foot (none under reduced motion).
  sways: [{ key: 'sway:curtain.skew', amp: 0.004, period: 7, at: 7 }],
  exit: 2.6,
  maxHold: 26,
  tail: 4,
  hush: 0.5,
  describe: (v) => v === 'dusk'
    ? 'A drawing forms in the wall by the words: the small bedroom at dusk, the bed still unmade, the last light on the wall above it.'
    : 'A drawing forms in the wall by the words: a small bedroom in the morning, an unmade bed with the sun across it, a mug on the floor, a curtain at the window.',
};

/**
 * The door ("the door, slightly open"), opened from the room's own drawn door. About 20 s.
 *
 * Approach (the first meeting):
 *   0–6      the white room goes to evening, then to dark; the light finds the gap in the door (its two
 *            lines first), then the door, the floor, the blanket's edge
 *   6.8      after a moment of nothing, footsteps on the landing, coming nearer
 *   ≈11      they stop outside; their shadow comes into the light and stays there
 *   15.5     a floorboard, just outside: someone shifting their weight
 *   19.5–22  the light recedes while they are still there. Nobody comes in. The door never closes.
 *   22–23    the dark, a breath of it; then it lifts, to 27.3
 *
 * Passing (a return visit): someone walks along the landing; their shadow crosses the light.
 */
const DOOR_SECTIONS: Sections = { active: 6, exit: 19.5, residue: 25, end: 27.5 };

export const DOOR: MemoryDef = {
  id: 'door',
  art: 'door',
  variants: ['approach', 'passing'],
  layers: ['room', 'door', 'pencil', 'strip', 'shadow'],
  sections: DOOR_SECTIONS,
  markers: [
    { label: 'sfx:steps', position: 6.8 },
    { label: 'sfx:settle', position: 15.5 },
  ],
  seed: (variant) => {
    const passing = variant === 'passing';
    const exit = DOOR_SECTIONS.exit, goes = passing ? 17.5 : exit;
    return {
      tracks: {
        'window.sketch': [[0.6, 0], [3.6, 1]],
        'window.reveal': [[1.4, 0], [6, 1]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        // The light starts at the gap.
        'light.x': [[0, 0.13], [6, 0.1]],
        'light.y': [[0, 0.05], [6, -0.05]],
        'light.radius': [[0, 0.1], [6, 0.55]],
        'light.soft': [[0, 0.12]],
        // The landing's bulb: warm, and brighter than the evening room around it.
        'light.warmth': [[0, 2900]],
        'light.intensity': passing
          ? [[0, 0], [4, 1.6], [9.6, 1.6], [9.9, 1.25], [10.8, 1.6], [17.5, 1.5], [22, 0]]
          : [[0, 0], [4, 1.6], [exit, 1.5], [exit + 4.5, 0]],
        // The shadow: approach comes into the light and stays (it is still there as the light
        // goes); passing crosses it, left to right, with the steps.
        'layer:shadow.x': passing ? [[0, -0.3, 'linear'], [9.2, -0.3, 'linear'], [10.6, 0.32]] : [[0, -0.3], [10.3, -0.3], [11.6, 0], [15.5, 0.006], [16.1, 0]],
        'layer:shadow.opacity': passing ? [[0, 0], [9.1, 0], [9.3, 0.8], [10.6, 0.8], [10.8, 0]] : [[0, 0], [10.2, 0], [11.1, 0.75]],
        'layer:strip.opacity': [[0, 0], [3.2, 1]],
        'layer:pencil.opacity': [[0, 0.9]],
        'layer:room.opacity': [[0, 1]],
        'layer:door.opacity': [[0, 1]],
        // The room dark, and a door in it open a little: its light dims when they stop outside,
        // and stays dim (passing: it dims, and comes back). The light goes first; a breath; then the dark.
        'turn.in': [[1.0, 0, 'linear'], [6.0, 1]],
        'turn.beat': passing ? [[9.1, 0], [9.8, 1], [10.1, 1], [10.9, 0]] : [[10.2, 0], [11.3, 1]],
        'turn.out': [[goes, 0, 'linear'], [goes + 2.75, 0.5, 'hold'], [goes + 3.75, 0.5, 'linear'], [goes + 7.75, 1]],
      },
      markers: [
        { label: 'active', position: DOOR_SECTIONS.active },
        { label: 'exit', position: exit },
        { label: 'residue', position: DOOR_SECTIONS.residue },
        { label: 'end', position: DOOR_SECTIONS.end },
        // (The approach's last step lands at about 11.2, as the shadow arrives; passing, the
        // loudest steps fall either side of the gap, at the light's lowest.)
        { label: 'sfx:steps', position: passing ? 8.5 : 6.8 },
        { label: 'sfx:settle', position: passing ? 14.5 : 15.5 },
      ],
    };
  },
  cues: (variant) => {
    const passing = variant === 'passing';
    return {
      // A narrow landing beyond the door: hard, a little reflective.
      room: [0.9, 2.2, 0.22],
      // Levels from the files as measured (mean: steps −28/−35, floorboard −34). The artist kept
      // the weight-shift creak and turned down the house settling, so passing uses the creak too.
      cues: {
        // Approach: from the far end of the landing to just outside the door, stopping there.
        // Passing: along the landing behind the wall, left to right.
        'sfx:steps': passing
          ? { asset: 'mem:footsteps', take: 0, gainDb: -5, place: { u: -1.0, v: -0.3, d: 2 }, to: { u: 2.7, v: -0.3, d: 2 }, lowpass: 3000, cutOnInterrupt: true, caption: '[footsteps on the landing]' }
          : { asset: 'mem:footsteps', take: 0, gainDb: -3, place: { u: -0.6, v: -0.3, d: 10 }, to: { u: 0.15, v: -0.3, d: 0.5 }, lowpass: 1500, lowpassTo: 5000, cutOnInterrupt: true, caption: '[footsteps on the landing]' },
        'sfx:settle': passing
          ? { asset: 'mem:floorboard', take: 0, gainDb: -7, place: { u: -0.5, v: -0.3, d: 5 }, lowpass: 2500 }
          : { asset: 'mem:floorboard', take: 0, gainDb: -2, place: { u: 0.15, v: -0.3, d: 0.8 }, lowpass: 5000, caption: '[a floorboard, just outside]' },
      },
    };
  },
  sways: [],
  exit: 2,
  maxHold: 19.5,
  tail: 2,
  hush: 0.75,
  opensFrom: 'ghost-door',
  roomDim: 0.55,
  // (Its evening goes after the dark has: the two rise as one.)
  roomDimOut: 8,
  // (The light is the gap's, not the drawing's: what is round the door on its own wall stays evening.)
  spill: { light: 1.1, glow: 0.08 },
  describe: (v) => v === 'passing'
    ? 'The drawn door fills with evening: the landing light through the gap, and a shadow crossing it as someone passes.'
    : 'The drawn door fills with evening: the landing light through the gap; someone comes to the door and stops, their shadow in the light. Nobody comes in.',
};

/**
 * Five More Minutes (docs/reviews/2026-10-woodland.md): two people lying in a summer clearing.
 * Nothing happens. Then they are gone. Since 2026-10-24 the afternoon is a film: four selected
 * animated shots, precomposed into the painting's own frame (scripts/woodland-film/,
 * references/woodland/film/), played as Almost's is (src/memory/living/FilmScene.ts), on the
 * 48.25 s editorial timeline the artist approved (the old 53 s one less 1.75 s of the two-shot's
 * tail, 2.25 s of the second wide's head, and 1.5 s of the ghost text's return). The film is that
 * edit's, shot for shot; the way into it and back is slower since the artist's "more build up, room
 * to breath, and ease out" (2026-12-24: docs/entrances.md, "The pace"). 62 s and a cicada after:
 *
 *   0–6       1 the room remembers: a cicada beyond the wall (1.2); the pencil finds the clearing
 *             from the line outward from 2.0 (light lines first, the two of them last), the room's
 *             writing with it, while the visitor drifts toward the wall (their look
 *             their own; a look away holds it, a step held lets it go)
 *   6.5–10.5  2 the wood: the drawing whole, the colour comes, from between the two of them outward,
 *             dab by dab, over the wall and on round the room, the room's writing going to a trace
 *             just ahead of it; the day's other insects come up with it
 *   10.5–12.2 they stand in it. Nothing is asked of them; the light moves in the leaves
 *   12.2–17.9 3 crossing in: the picture's light comes up, and it opens out until it is all there is
 *             (13.4–17.9), carrying them on, square to it (someone looking elsewhere is taken if they
 *             turn to it by 17.5). As it opens, a piano, already playing (14.5): someone at an
 *             upright, for nobody, a plain tune going round in its own time (scripts/woodland-score/)
 *   15.5–21.0 the film begins in the opening: an ordinary afternoon, the wide, both resting, looking
 *             up; cicadas in the trees, a far bird
 *   21.0–31.25 4 cut: the two of them close. Both looking up. Her eyes go to him (25.3) and her
 *             head follows (26.2–27.5), privately; he stays looking at the sky. She stays there.
 *             (The cicada over them, and the two either side, are quiet through it; the tune comes
 *             home once before her look, and her look falls inside its long high note.)
 *   31.25–36.5 5 the wide again, cut while she is already looking at him and he at the sky (no
 *             second turn); the cicada over them again; a far bird; the tune going round again,
 *             toward home
 *   36.5      6 a hard cut, on one frame: the same clearing, the same view, at dusk, and nobody
 *             there. The piano stops on it, a note before home, with everything of the afternoon's
 *             (its insects); the evening's cicadas are already singing, far off in the trees (the
 *             artist's brief of 2026-10-19; no wind)
 *   36.5–45.0 the empty clearing at dusk, its own small movement; the evening cicadas; no music
 *   44.5–49.8 out (the film's last half second under it): carried back, its last frame gathering
 *             itself to the wall, the wood round them at dusk, empty; a breath in it
 *   51.0–56.3 the colour goes, from the far corners in; the empty clearing's pencil alone a while;
 *             the graphite sinks and the room's writing comes back with it (57.6–59.6)
 *   57.0      one evening cicada, far off, heard in the white room
 *
 * What they might have said, never said (no line is spoken, written or captioned):
 *   "We should probably go." / "Yeah." / … / "Five more minutes?" (not answered)
 *
 * The revisit (empty): the same clearing at dusk, nobody in it, and it stays in the wall.
 */
const WOODLAND_SECTIONS: Sections = { active: 6, exit: 44.5, residue: 57.2, end: 62 };
/**
 * The afternoon's film (scripts/woodland-film/assemble.py; references/woodland/film/film.json): when
 * it begins on the timeline (the opening wide, as the way in settles), its frames, and its shots
 * (memory s). Each shot runs at its own 24 fps, its whole selected length; nothing is looped,
 * reversed or retimed. Her glance is the close-up's own (measured on its frames: her eyes 4.3 s
 * in, her head 5.2–6.5 s, settled by 6.8 s).
 */
export const WOODLAND_FILM = {
  at: 15.5,
  fps: 24,
  frames: 708,
  shots: { opening: 15.5, close: 21.0, wideAgain: 31.25, dusk: 36.5, end: 45.0 },
  glance: { eyes: 25.3, head: 26.2, turned: 27.5, settled: 27.8 },
};
/** The cut: the people gone and the evening come, on the same frame (the film's frame 504). */
export const CUT = WOODLAND_FILM.shots.dusk;
/** The evening comes up over the afternoon's 40 ms cut, full on it (the two cross over the same
 *  40 ms, so nothing dips: a hole of 9.5 dB had opened with the wind gone), this far into its file
 *  (past an MP3's first moments). */
export const EVENING_AT = CUT - 0.04;
export const EVENING_OFFSET = 0.03;
/** Where the score's file begins: 1.3 s before the film (its first note, the turnaround of a go-round
 *  already under way, falls at 14.5, as the painting opens out: scripts/woodland-score/score.py). */
export const SCORE_FROM = WOODLAND_FILM.at - 1.3;
/**
 * The afternoon's shots as the room plays them (its film's): the cut to the two of them close, and
 * back to the wide. The sound reads its times from here (synthWoods.ts `TIMES`).
 */
export const SHOTS = { two: WOODLAND_FILM.shots.close, wideAgain: WOODLAND_FILM.shots.wideAgain };
/** The woodland's recorded sound against its insects (dB on the files as baked), set by measure:
 *  the piano about 4.5 LU under the place round it. (There is no wind: it read as a noise louder
 *  than anything in the clearing, and the breeze is light: the artist, 2026-10-20.) */
const SCORE_DB = -28.5;
const EVENING_DB = -32;
// (The revisit stays on the wall, still: a short hold, its stillness the answer.)
const EMPTY_SECTIONS: Sections = { active: 6, exit: 16, residue: 21, end: 24 };

export const WOODLAND: MemoryDef = {
  id: 'woodland',
  art: 'woodland',
  variants: ['afternoon', 'empty'],
  layers: ['scene', 'sketch', 'sketch-after', 'light', 'light-after'],
  sections: WOODLAND_SECTIONS,
  markers: [
    { label: 'music:cicadas', position: 0.05 },
    { label: 'music:woods', position: 0.05 },
    { label: 'music:score', position: SCORE_FROM },
    { label: 'sfx:bird-1', position: WOODLAND_FILM.at + 1.4 },
    // (One far bird, in the first wide. The second, in the second wide, is gone with its length: in
    // the film's 5.25 s it sang over the piano's last phrase and its call's end emptied the clearing
    // before the cut did: the sound designer, 2026-10-24.)
    { label: 'music:evening', position: EVENING_AT },
    { label: 'sfx:cicada-last', position: 57.0 },
  ],
  seed: (variant): SheetSeed => {
    if (variant === 'empty') {
      const S = EMPTY_SECTIONS;
      return {
        tracks: {
          'window.sketch': [[1.5, 0], [3.5, 1]],
          // (With the first dabs round it, not before: alone under the pencil it was a grey smudge.)
          'window.reveal': [[4.9, 0], [6.4, 1]],
          // (The room's writing under it goes as the colour comes and stays a trace until it goes:
          // over the empty clearing, the opening's unfinished line said what the absence meant.)
          'window.wash': [[0, 0, 'hold'], [6, 1]],
          'window.presence': [[0, 1]],
          'window.parallax': [[0, 0]],
          'light.x': [[0, -0.05]],
          // It finds where they lay first, then opens to the sky's gap and the tree (the same place).
          'light.y': [[0, -0.2], [6, -0.05]],
          'light.radius': [[0, 0.2], [6, 1.2]],
          'light.soft': [[0, 0.16]],
          'light.warmth': [[0, 2800], [16, 2300]],
          'light.intensity': [[0, 0], [4, 0.35], [16, 0.2], [21, 0]],
          'light.roomSpill': [[0, 0]],
          // The clearing at dusk, all round, for as long as its picture is there.
          'turn.in': [[1.5, 0, 'linear'], [4.2, 0.5, 'linear'], [8.2, 1]],
          'turn.out': [[S.exit, 0, 'linear'], [S.exit + 6.5, 1]],
          'layer:scene.opacity': [[0, 1]],
          'layer:sketch.opacity': [[0, 0.9]],
          'layer:sketch-after.opacity': [[0, 0]],
          'layer:light.opacity': [[0, 1]],
          // (Its own light is the dusk's already.)
          'layer:light-after.opacity': [[0, 0]],
        },
        markers: [
          { label: 'active', position: S.active },
          { label: 'exit', position: S.exit },
          { label: 'residue', position: S.residue },
          { label: 'end', position: S.end },
          { label: 'music:evening', position: 0.05 },
        ],
      };
    }
    const S = WOODLAND_SECTIONS;
    const F = WOODLAND_FILM;
    const filmSeconds = F.frames / F.fps;
    return {
      tracks: {
        // Shot 1, the room remembers: the pencil finds the clearing on the plaster stroke by
        // stroke (scripts/stroke-order.py), while the visitor drifts toward the wall (the lean,
        // their look their own); shot 2: once the drawing is whole the colour comes, out from the
        // two of them (the words lie over them) as a wash, the painting spreads, they are carried
        // in, and it opens out until it is all there is.
        // (The cicada first, beyond the wall (1.2 s); then the first stroke (2.0); the two of them
        // are found last, ~4.2–5.0: cinematic review. The colour waits for them. The two clocks are
        // scripts/stroke-order.py's too: tests/memory-defs.test.ts.)
        // (The way back: they stand in the empty clearing a moment; the colour goes, 51–56; the pencil
        // is alone a while, then sinks, 57.6–59.6. The room does the same: `turn.out`.)
        'window.sketch': [[2.0, 0], [6.0, 1], [57.6, 1], [59.6, 0]],
        // (The colour straight: as much of the painting takes it in each moment as in any other.)
        'window.reveal': [[6.5, 0, 'linear'], [10.5, 1], [51.0, 1], [56.2, 0]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        // The room's writing under the painting: going as the colour reaches it, then held a trace
        // until the pencil goes (src/world/living/wash.ts), so the empty clearing's pencil is
        // alone a while on the way back and the words come back to a white wall: the creative
        // director's and the skeptic's reviews, 2026-10-18.
        'window.wash': [[0, 0, 'hold'], [10.5, 1]],
        // The light finds the people first (painting metres from its centre). (Drawn in order, as the
        // film is, the pool reveals nothing: the order map does. If the film can't be had, the
        // memory is the wall's still, revealed by this pool: it opens over the whole painting as the
        // colour comes; held at 0.55 m it left a lit blot under the line for the whole memory: QA,
        // 2026-10-24.)
        'light.x': [[0, -0.05]],
        'light.y': [[0, -0.24]],
        'light.radius': [[1, 0.15], [6, 0.55], [10.5, 2.2]],
        'light.soft': [[0, 0.14]],
        // The afternoon's warmth, then (at the cut) the evening's.
        'light.warmth': [[0, 4300, 'hold'], [CUT, 2900]],
        // The painting's light (with its colour: before it, on bare plaster, it read as two pale
        // smears); low while inside; it goes last.
        'light.intensity': [[0, 0], [1.4, 0], [2.6, 0.5], [6, 0.45], [16.5, 0.3], [S.exit, 0.2], [S.exit + 5, 0.3], [56.2, 0]],
        'light.roomSpill': [[0, 0]],
        // The room grows into the clearing (docs/entrances.md): the pencil with the wall's (0.5: all
        // of it), then the paint with its colour. They stand in it (10.5–13.4) before the picture opens;
        // it is still there, at dusk, when they come back out, for a breath; it drains, and its pencil
        // goes with the wall's.
        'turn.in': [[2.0, 0, 'linear'], [5.5, 0.5, 'hold'], [6.5, 0.5, 'linear'], [10.5, 1]],
        'turn.out': [[51.0, 0, 'linear'], [59.6, 1]],
        'layer:scene.opacity': [[0, 1]],
        'layer:sketch.opacity': [[0, 0.9, 'hold'], [CUT, 0]],
        'layer:sketch-after.opacity': [[0, 0, 'hold'], [CUT, 1]],
        // The painting's light: the afternoon's dapple until the cut, then the dusk's own (the
        // afternoon's sun came back over the empty clearing as it went into the wall: the cinematic
        // director, 2026-10-24).
        'layer:light.opacity': [[0, 1, 'hold'], [CUT, 0]],
        'layer:light-after.opacity': [[0, 0, 'hold'], [CUT, 1]],
        // The way in, one move (shaped in Inside.ts): from the cicada, slowly, the body only; taken in
        // as they stand in the woods (12.2), the opening 13.4–17.9 with the film begun in it. Back:
        // steadily, the plaster re-forming as they are carried back.
        ...wayInAndBack({ from: 1.2, turned: 10.5, takes: 12.2, opens: 13.4, covers: 17.9, exit: S.exit, home: 5.3 }),
        // The film's own time: its first frame (the opening wide) through the way in, then as a
        // clock does, its four shots at their own speed, then its last frame (the empty clearing at
        // dusk) held as it goes back to the wall. One clock: never looped, never restarted.
        'scene.film': [[0, 0, 'hold'], [F.at, 0, 'linear'], [F.at + filmSeconds, filmSeconds, 'hold']],
        // The cut, for what reads it (the captions go light over the dusk): the afternoon until
        // it, the same place later from it. (The film cuts there itself, on its frame 504.)
        'scene.after': [[0, 0, 'hold'], [CUT, 1]],
      },
      markers: [
        { label: 'active', position: S.active },
        { label: 'exit', position: S.exit },
        { label: 'residue', position: S.residue },
        { label: 'end', position: S.end },
        ...WOODLAND.markers,
      ],
    };
  },
  cues: (variant): CueSheet => {
    // Outdoors: almost no room at all, a little air (for the birds; all that sounds at the cut is
    // dry: nothing of the afternoon rings on past it).
    const room: [number, number, number] = [0.4, 3, 0.06];
    if (variant === 'empty') {
      // The revisit: the empty clearing at dusk, on the wall: the evening's cicadas.
      return {
        room,
        cues: {
          'music:evening': { asset: 'music/woodland-evening-empty.mp3', gainDb: EVENING_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 4, caption: '[evening cicadas, far off]', captionAt: 1.5 },
        },
      };
    }
    // Levels measured against each other, not normalised (the files' own levels:
    // scripts/woodland-stems.ts, scripts/woodland-score/): stand-ins until the artist has listened
    // (`review: pending`). The afternoon ends on the cut, every sound of it (`until`), on the same
    // instant of the audio clock as the evening begins (its marker). The film is silent.
    return {
      room,
      cues: {
        // The cicada nearest them, in the tree over them, first heard from beyond the wall; a lull
        // while the two of them are close (her look); cut off by the cut, mid-phrase.
        'music:cicadas': { asset: 'synth:cicadas', gainDb: -20, place: { u: -0.3, v: 0.25, d: 1.5 }, dry: true, until: CUT, fadeOut: 3, caption: '[cicadas, beyond the wall]' },
        // The rest of the day's insects: two more cicadas, the chorus in the trees. Named once, as
        // the place (the piano a part of it), as the painting opens over them, and gone again before
        // the cut to the two of them; never with a note.
        'music:woods': { asset: 'synth:woods', gainDb: -14, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, until: CUT, fadeOut: 3, caption: '[cicadas in the trees; a piano]', captionAt: 15.85 },
        // A far bird in the trees at the clearing's edge, in the first wide (none while they are close).
        'sfx:bird-1': { asset: 'music/woodland-bird-1.mp3', gainDb: -12, place: { u: -0.4, v: 0.35, d: 14 }, lowpass: 5500, until: CUT },
        // The piano: centred, dry, coming into hearing with the clearing as the painting opens out,
        // keeping its distance from the place to the cut (its file: scripts/woodland-score/, made
        // for the 53 s timeline and joined for this one by scripts/woodland-score/retime.py).
        'music:score': { asset: 'music/woodland-score.mp3', gainDb: SCORE_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, until: CUT, fadeOut: 3 },
        // The evening: already singing, far off in the trees, nothing of it in front; full on the
        // cut (crossed with the afternoon's last 40 ms). Named a second and a half after the cut,
        // what is there first, the piano's absence a plain fact (a deaf visitor otherwise never
        // learns that the music ended: the reviews of 2026-10-19).
        'music:evening': { asset: 'music/woodland-evening.mp3', gainDb: EVENING_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, offset: EVENING_OFFSET, fadeIn: CUT - EVENING_AT, fadeOut: 12, caption: '[evening cicadas, far off; no piano]', captionAt: CUT + 1.5 - EVENING_AT },
        // One evening cicada, far off, heard from the white room (as through a window): the evening's own.
        'sfx:cicada-last': { asset: 'music/woodland-cicada-last.mp3', gainDb: -41, place: { u: 0.2, v: 0.3, d: 6 }, lowpass: 5000, caption: '[an evening cicada, far off]' },
      },
    };
  },
  sways: [],
  // An early leaving reverses the way in (about 1.5 s) and lets the rest go after.
  exit: 3,
  // (The revisit goes at its own exit, 16 s, as its evening does: held longer, it stood there in silence.)
  maxHold: 16,
  tail: 2,
  hush: 0.7,
  living: true,
  takesUntil: 17.5,
  lastMusic: 'afternoon',
  // (The artist's idea, the words ours as they asked: in the afternoon's voice, saying only what
  // they had; under "five more minutes". Written as the room's writing is back, done as the
  // aftermath begins: the skeptic, 2026-10-20.)
  coda: { variant: 'afternoon', at: 60.8, text: 'we had all afternoon' },
  describe: (v) => v === 'empty'
    ? 'A painting forms in the wall by the words: a clearing in a wood at dusk, a fallen log, a tree, the grass. Nobody is there.'
    : 'A drawing forms: two young people lying in a clearing.',
  // (Short, at least 3.5 s apart; only what is seen, in order, never what it means: interaction,
  // QA and creative reviews. The film shows the same shots inside and on the wall, so what they do
  // is told to everyone; how it opens is told as it is seen.)
  announce: (v) => v === 'empty' ? [] : [
    { at: WOODLAND_FILM.at + 0.5, text: 'It opens until it is all there is: a summer afternoon.', inside: true },
    { at: WOODLAND_FILM.at + 0.5, text: 'The painting comes alive on the wall: a summer afternoon.', wall: true },
    { at: WOODLAND_FILM.shots.close, text: 'Closer: the two of them side by side in the grass, looking up.' },
    { at: WOODLAND_FILM.glance.head + 0.5, text: 'Her eyes go to him, then her head. He keeps looking up.' },
    { at: CUT, text: 'The same clearing, at dusk. Nobody is there.' },
    { at: WOODLAND_SECTIONS.exit, text: 'The painting goes back into the wall.' },
  ],
};

/**
 * Almost (docs/almost.md): a felt stop-motion film. Two figures made of felt sit side by side at a
 * kitchen table under a hanging lamp, at night. He notices her sleeve is folded back at the cuff
 * and reaches to fold it down. His fingertip touches it, and she starts. He takes his hand back.
 * She lays her arm nearer him. His hands stay in his lap. Nothing is said. Photographed offline
 * from the puppets (scripts/almost/), played as a film (src/memory/living/FilmScene.ts).
 *
 *   0–5.5     the kitchen is heard first through the wall, the fridge and the clock (0.6). Pale wool
 *             fibres come through the plaster from the words outward, a cloud thinning unevenly
 *             toward its edges: the lamp first, the room, the two of them late, their hands last
 *             (scripts/almost/emergence.py)
 *   2.0–7.2   the room is put together round it, piece by piece, in its own light; a breath
 *   7.8–10.8  the lamp comes on: the room's light goes down, and the colour comes up through the wool
 *             over the whole picture together, a little unevenly, as a print in the developer; the
 *             fibres sink into it. They sit in the kitchen at night a moment
 *   11.9–17.4 they are carried in, square to it; it opens out until it is all there is
 *   15.3–43.6 the film, 28.3 s, begun as the opening settles (`scene.film`, its seconds; FILM_BEATS):
 *               0     together; one slow breath each
 *               2.5   he notices the fold at her cuff
 *               3.75  he reaches, a little at a time; a hesitation
 *               6.5   his fingertip on the fold; its corner rises under it
 *               6.83  she starts: a flinch on ones, her arm snatched back, a faint creak of her chair;
 *                     she lays it down again nearer her
 *               6.96  then his hand comes off the cloth, and stays in the air where her sleeve was;
 *                     back across the table into his lap
 *               12.3  she looks at him, the first time
 *               14.3  she lifts her arm, a hesitation in the air, and lays it down nearer him
 *               17.3  his hand stays in his lap: one slow breath, his head turns a little toward her
 *                     and back, and nothing follows
 *               20.3  her eyes go down to the table between them; they sit, the fridge and the clock
 *   42.5–47.8 out (the film's last second under it): carried back, the picture gathers itself to
 *             the wall; a breath in the kitchen
 *   49.3–52   the lamp goes down and the room's light comes back; the colour sinks into the wool all
 *             at once
 *   52–58.3   the paper comes down, strip by strip; the wool goes into the plaster
 *
 * The film has no sound of its own: its soundtrack is two cues on the memory's audio, the
 * kitchen's (the fridge, the clock: the room's two indifferent clocks) and the film's (the wool, the
 * wood, the chair), both laid by scripts/almost/sound.py.
 */
export const ALMOST_SECTIONS: Sections = { active: 6, exit: 42.5, residue: 55.5, end: 60.5 };
/** The film: where it begins on the timeline (in the opening: its first breath is seen), and its length (s). */
export const FILM_AT = 15.3;
export const FILM_SECONDS = 679 / 24;
/** Its story's moments (seconds into the film: scripts/almost/xsheet.py). */
export const FILM_BEATS = {
  notice: 60 / 24, reach: 90 / 24, touch: 156 / 24, startle: 164 / 24, lap: 255 / 24, look: 295 / 24, offer: 343 / 24, tooLate: 415 / 24, almost: 487 / 24,
};
/** Its two sounds' levels (scripts/almost/sound.py lays both at the film mix's own balance, so the
 *  same gain for each). Set by what is heard, A-weighted: the kitchen's file is -52 dBFS(A), so -61
 *  on the memory bus, by the woodland's dusk (-59.6). (By loudness a 120 Hz hum counts for more
 *  than it sounds: the sound designer's review.) Stand-ins until the artist has listened. */
const KITCHEN_DB = -9;
const FILM_DB = -9;

export const ALMOST: MemoryDef = {
  id: 'almost',
  art: 'almost',
  variants: ['film'],
  layers: ['scene', 'fibres'],
  sections: ALMOST_SECTIONS,
  markers: [
    { label: 'music:kitchen', position: 0.6 },
    { label: 'music:film', position: FILM_AT },
  ],
  seed: (): SheetSeed => {
    const S = ALMOST_SECTIONS;
    return {
      tracks: {
        // The wool through the plaster, then the colour through the wool (the two clocks are
        // scripts/almost/emergence.py's: tests/memory-defs.test.ts). Back, nothing runs in order:
        // the colour sinks into the wool all at once, then the wool into the plaster (the layers'
        // opacities, below). Run backwards, the two of them went first and left the lamp over an
        // empty table: the woodland's ending again (the skeptic's review, 2026-10-20).
        'window.sketch': [[1.5, 0], [5.5, 1]],
        'window.reveal': [[7.8, 0, 'linear'], [10.8, 1]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        // The room's writing under the picture goes to a trace as the colour reaches it, and comes
        // back with the plaster.
        'window.wash': [[0, 0, 'hold'], [10.0, 1]],
        'light.x': [[0, 0]],
        'light.y': [[0, 0]],
        'light.radius': [[0, 0.6]],
        'light.soft': [[0, 0.14]],
        'light.warmth': [[0, 2700]],
        'light.intensity': [[0, 0]],
        'light.roomSpill': [[0, 0]],
        // The room is the film's set, put together by hand (docs/entrances.md): all of it by 0.6, a
        // breath in the room's own light, then the lamp's. Going, the lamp's light first, slowly (to
        // 0.28), then its paper slides down strip by strip.
        'turn.in': [[2.0, 0, 'linear'], [7.2, 0.6, 'hold'], [7.8, 0.6, 'linear'], [10.8, 1]],
        'turn.out': [[S.exit + 6.8, 0, 'linear'], [S.exit + 15.8, 1]],
        'layer:scene.opacity': [[0, 1], [S.exit + 7, 1], [S.exit + 9.3, 0]],
        // The wool sinks as the colour comes (the film is felt, not a drawing over it), comes back
        // up as the colour goes, and goes into the plaster after it.
        'layer:fibres.opacity': [[0, 1], [9.8, 1], [11.4, 0], [S.exit + 7, 0], [S.exit + 9.3, 1], [S.exit + 11.5, 1], [S.exit + 15, 0]],
        // The way in, one move, as the woodland's (shaped in Inside.ts).
        ...wayInAndBack({ from: 1.0, turned: 10.8, takes: 11.9, opens: 13.0, covers: 17.4, exit: S.exit, home: 5.3 }),
        // The film's own time: its first frame until it opens out, then as a clock does, then its
        // last frame held.
        'scene.film': [[0, 0, 'hold'], [FILM_AT, 0, 'linear'], [FILM_AT + FILM_SECONDS, FILM_SECONDS, 'hold']],
      },
      markers: [
        { label: 'active', position: S.active },
        { label: 'exit', position: S.exit },
        { label: 'residue', position: S.residue },
        { label: 'end', position: S.end },
        ...ALMOST.markers,
      ],
    };
  },
  cues: (): CueSheet => ({
    // A small kitchen: its room is in the files (scripts/almost/sound.py), none added.
    room: [0.3, 2, 0.04],
    cues: {
      // The fridge and the clock, through the wall first (muffled in the file until the picture
      // opens), then the kitchen itself; they go on after the picture has gone, on the memory's own
      // release, until the room's hum (the same mains) takes over.
      'music:kitchen': { asset: 'music/almost-kitchen.mp3', gainDb: KITCHEN_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeIn: 2.5, fadeOut: 16, caption: '[a fridge humming; a clock ticking]', captionAt: 1.2 },
      // The wool, the wood and the chair, laid to the film's frames (it begins with the film).
      'music:film': { asset: 'music/almost-film.mp3', gainDb: FILM_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 2, caption: '[her chair creaks]', captionAt: FILM_BEATS.startle + 0.05 },
    },
  }),
  sways: [],
  exit: 3,
  maxHold: 20,
  tail: 2,
  hush: 0.7,
  drone: false,
  living: true,
  takesUntil: 17.5,
  describe: () => 'Wool, then colour, comes through the wall: a kitchen at night.',
  // (Only what is seen, in order, at least 3.5 s apart, never what it means; each short enough to
  // be read before the next: tests/film-scene.test.ts.)
  announce: () => [
    { at: FILM_AT + 0.5, text: 'Two felt figures sit side by side.', inside: true },
    { at: FILM_AT + 0.5, text: 'On the wall, two felt figures sit together.', wall: true },
    { at: FILM_AT + FILM_BEATS.reach + 0.3, text: 'His hand reaches toward her folded cuff.' },
    { at: FILM_AT + FILM_BEATS.startle + 0.75, text: 'He touches it; she draws her arm back.' },
    { at: FILM_AT + FILM_BEATS.lap + 0.5, text: 'His hand hangs, then returns to his lap.' },
    { at: FILM_AT + FILM_BEATS.offer + 0.4, text: 'She looks at him, lays her arm nearer.' },
    { at: FILM_AT + FILM_BEATS.tooLate + 0.95, text: 'His hand stays in his lap.' },
    { at: FILM_AT + FILM_BEATS.almost + 1.5, text: 'Her eyes go down to the table between them. They sit.' },
    { at: ALMOST_SECTIONS.exit, text: 'The picture goes back into the wall.' },
  ],
};

/**
 * Things I Should Have Said (docs/things.md): a charcoal and pencil film on one sheet (v2, the
 * artist's review of 2026-10-22). A young man says goodbye to his mother at the door of her flat:
 * she waves, small; he lifts the bag she packed, turns his back and goes; the door swings shut on its
 * closer. Then the drawing tries the moment again, in graphite where what happened is charcoal: he
 * is drawn in the doorway as he left, turns back toward her, his hand begins to rise; it is taken
 * back. Then her: a lean after him, her hand rising toward the doorway; taken back. Then they are
 * both taken, and what is left is the doorway with their two hands' impressions. Drawn offline on a
 * simulated sheet (scripts/things/), played as a film (src/memory/living/FilmScene.ts).
 *
 *   0-7.5     the wall draws the goodbye itself, as the film did: the doorway's construction in hard
 *             pencil, then each of them, tone and then lines, in the film's own order (the pencil
 *             by `window.sketch` over the order map's R, the tone by `window.reveal` over its G:
 *             scripts/things/emergence.py); the room's writing stays under the pencil until the
 *             tone reaches it
 *   7.8-9     the page, all round them, the goodbye finished on it; nothing moves
 *   8.7-13.9   carried in, square to it
 *   12.5-55.25 the film, 42.75 s (`scene.film`, its seconds; THINGS_BEATS): the goodbye; his walk
 *             out; the door and the latch; a silence; his almost, found, turning back, his hand
 *             rising, held, taken back; a breath; hers; both of them taken; the empty doorway, six
 *             seconds still
 *   54-59.3   out (the film's last second and a quarter under it), its edge soft (a sheet rubbed,
 *             not torn); the page again, a breath
 *   58.6-72.3 six strokes of the eraser over the room, a pause before the last; on the wall the
 *             drawing goes to a trace of itself, then into the plaster
 *
 * The film has no sound of its own: its sound is two cues made from the same list of marks
 * (scripts/things/soundscape.py, Mix B, the artist's choice): the wall's goodbye drawing itself, close; then,
 * carried in, the flat (its air, his coat, the bag, his steps, the door on its closer, the latch),
 * which withdraws as the eraser lifts the door; the pencil; the rubber taking each almost back, hers
 * heavier; two soft piano notes while his hand is held, the first alone while hers is; the people
 * taken, each erasure quieter; then the room's own hushed air, the second note not played again.
 */
export const THINGS_SECTIONS: Sections = { active: 7.5, exit: 54.0, residue: 68.0, end: 72.5 };
/** The film: where it begins on the timeline (as the opening settles), and its length (s). */
export const THINGS_AT = 12.5;
export const THINGS_SECONDS = 1026 / 24;
/** Its story's moments (seconds into the film: scripts/things/story.py, less the 6 s the wall draws;
 * tests/film-scene.test.ts holds them to what emergence.py read off the sheet). */
export const THINGS_BEATS = {
  going: 2.0, gone: 5.1, latch: 7.6, lift: 11.2, found: 12.3, turnsBack: 14.5, hand: 16.383, held: 18.495, takenBack: 20.395,
  hers: 24.895, reach: 26.195, hersHeld: 27.508, hersTaken: 28.907, erased: 32.657, him: 34.258, empty: 35.758,
};
/** Its sound's level (soundscape.py places its layers from Memory II's figures' loudness: the same gain). */
const THINGS_DB = -9;

export const THINGS: MemoryDef = {
  id: 'things',
  art: 'things',
  variants: ['film'],
  layers: ['scene', 'lines'],
  sections: THINGS_SECTIONS,
  // (The wall's sound with the wall's drawing, its `window.sketch`; the film's with the film.)
  markers: [{ label: 'music:wall', position: 1.5 }, { label: 'music:film', position: THINGS_AT }],
  seed: (): SheetSeed => {
    const S = THINGS_SECTIONS;
    return {
      tracks: {
        // The pencil, then the tone, both on the draw-on's own 6 s (scripts/things/emergence.py's
        // clocks: tests/memory-defs.test.ts).
        'window.sketch': [[1.5, 0, 'linear'], [7.5, 1]],
        'window.reveal': [[1.5, 0, 'linear'], [7.5, 1]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        // Earlier marks remain beneath: the room's writing stays under the pencil, and goes only
        // a little way as the tone comes (the artist's brief, the emergence; held to a trace, it
        // was lost for the film's whole length: the creative director).
        'window.wash': [[0, 0, 'hold'], [7.5, 0.35]],
        'light.x': [[0, 0]],
        'light.y': [[0, 0]],
        'light.radius': [[0, 0.6]],
        'light.soft': [[0, 0.14]],
        'light.warmth': [[0, 2700]],
        'light.intensity': [[0, 0]],
        'light.roomSpill': [[0, 0]],
        // The room is the page (docs/entrances.md): the paper a little before the pencil, ruled as the
        // wall draws. At the end six strokes of the eraser (each 1 of 6.4), and a pause before the last.
        'turn.in': [[0.8, 0, 'linear'], [7.8, 1]],
        // (The first two are behind them: sooner over, or it is a stillness with nothing in it.)
        'turn.out': [[S.exit + 4.6, 0, 'linear'], [S.exit + 7.2, 2 / 6.4, 'linear'], [S.exit + 14.3, 5 / 6.4, 'hold'], [S.exit + 15.2, 5 / 6.4, 'linear'], [S.exit + 18.3, 1]],
        // Back on the wall, the drawing goes to a trace of itself, then into the plaster.
        // (At 0.14 it was gone to the eye a second after the words came back: the cinematic director.)
        'layer:scene.opacity': [[0, 1], [S.exit + 7, 1], [S.exit + 14.5, 0.4], [S.end - 1.5, 0.28], [S.end, 0]],
        // The wall's own pencil sinks into the film's (the same lines) once it is all there.
        'layer:lines.opacity': [[0, 1], [8.0, 1], [9.0, 0]],
        ...wayInAndBack({ from: 1.0, turned: 7.8, takes: 8.7, opens: 9.8, covers: 13.9, exit: S.exit, home: 5.3 }),
        // The film's own time: its first frame (the goodbye finished) until it is entered, then as
        // a clock does, then its last frame held.
        'scene.film': [[0, 0, 'hold'], [THINGS_AT, 0, 'linear'], [THINGS_AT + THINGS_SECONDS, THINGS_SECONDS, 'hold']],
      },
      markers: [
        { label: 'active', position: S.active },
        { label: 'exit', position: S.exit },
        { label: 'residue', position: S.residue },
        { label: 'end', position: S.end },
        ...THINGS.markers,
      ],
    };
  },
  cues: (): CueSheet => ({
    // (Its room is the white room: the file has none of its own.)
    room: [0.3, 2, 0.04],
    cues: {
      // The wall drawing the goodbye, at the film's own gain: as a point 2 m in the wall it came out
      // 10 dB under it, barely over the room's hush (QA); stopped with the picture if the visitor goes.
      'music:wall': { asset: 'music/things-wall.mp3', gainDb: THINGS_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 0.8, caption: '[pencil, then charcoal, on the wall]', captionAt: 0.3 },
      'music:film': { asset: 'music/things-film.mp3', gainDb: THINGS_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 2, caption: '[an eraser on paper]', captionAt: THINGS_BEATS.lift + 0.3,
        // (one caption at a time: each held until the next, long enough to read (0.4 s a word, at
        // least 1.2 s: tests/film-scene.test.ts; the notes in the holds are shorter than the 2.5 s
        // every caption had before them); the pencil
        // when it is first heard, not when its faint construction begins; every taking back named:
        // QA, 2026-10-22)
        captions: [
          { at: 1.2, text: '[a quiet flat; a coat, a bag lifted]' },
          { at: THINGS_BEATS.gone, text: '[footsteps going; a door swings shut]' },
          { at: THINGS_BEATS.latch, text: '[a door latch clicks]' },
          { at: THINGS_BEATS.turnsBack + 0.05, text: '[a pencil on paper]' },
          { at: THINGS_BEATS.held, text: '[two soft piano notes]' },
          { at: THINGS_BEATS.takenBack, text: '[an eraser, rubbing it out]' },
          { at: THINGS_BEATS.hers, text: '[a pencil on paper]' },
          { at: THINGS_BEATS.hersHeld, text: '[one piano note]' },
          { at: THINGS_BEATS.hersTaken, text: '[an eraser, rubbing it out]' },
          { at: THINGS_BEATS.erased, text: '[an eraser, softer]' },
        ] },
    },
  }),
  sways: [],
  exit: 3,
  maxHold: 20,
  tail: 2,
  hush: 0.7,
  drone: false,
  // (White paper on a white wall: little for the room to take, and going it leaves nothing lit.)
  spill: { light: 0.7, give: 0.15 },
  living: true,
  takesUntil: 18,
  describe: () => 'A charcoal drawing comes onto the wall: a goodbye.',
  // (Only what is seen, in order, at least 3.5 s apart, never what it means.)
  announce: () => [
    { at: THINGS_AT + 0.3, text: 'A young man with a bag says goodbye to an older woman.', inside: true },
    { at: THINGS_AT + 0.3, text: 'On the wall, a young man says goodbye to an older woman.', wall: true },
    { at: THINGS_AT + THINGS_BEATS.gone, text: 'He turns his back and goes. The door swings shut.' },
    { at: THINGS_AT + THINGS_BEATS.lift, text: 'An eraser lifts the door. In pencil, he is in the doorway.' },
    { at: THINGS_AT + THINGS_BEATS.hand, text: 'He turns back toward her. His hand begins to rise.' },
    { at: THINGS_AT + THINGS_BEATS.takenBack + 0.3, text: 'The eraser takes it back.' },
    { at: THINGS_AT + THINGS_BEATS.hers + 0.5, text: 'In pencil, she leans after him, her hand reaching toward the doorway.' },
    { at: THINGS_AT + THINGS_BEATS.erased, text: 'Her reach is taken back. Then she is erased.' },
    { at: THINGS_AT + THINGS_BEATS.empty + 1.0, text: 'The doorway is empty; faint marks where their hands nearly met.' },
    { at: THINGS_SECTIONS.exit, text: 'The drawing goes back into the wall.' },
  ],
};
/**
 * Memory VII, The Shape of Someone (docs/shadows.md): a shadow-puppet film, rendered offline
 * (scripts/memory-vii/render.py --room). Two people stand apart in a dim room; a warm light drifts
 * across the wall behind them, and their shadows, free of them, come closer, hesitate, meet and
 * hold each other, and part, a thread of shade between their hands for a moment. The people never
 * move nearer. It opens from "You understood me once, completely, for about a minute."
 *
 * The room's own shadows reveal it (the artist's brief, 2026-11-09):
 *   0.3-5     the chair's shadow, the room's one cast shadow, crosses the floor, climbs the skirting
 *             and stands on the wall round the line, enlarged: the room's key has come down behind
 *             the chair, low (`room.shadow`, src/world/Lighting.ts); the room's light goes down
 *   1-7       shade gathers out from it over a 3.2 x 1.8 m patch of the wall, the corners last (the
 *             order map's G by `window.reveal`, scripts/memory-vii/order.py), darkening all together
 *             as dusk does (`layer:scene.opacity`), over the film's first frame: the same plaster in
 *             a dim room
 *   5.5       the film begins on the wall: its warm light comes up in the gathered shade, and the
 *             chair's lamp gives way to it (`room.lamp`); her shadow is there
 *   8.6-12.8  carried in, as their shadows begin to come closer
 *   30.5-35.1 out as its light goes (the film's last second under it); the chair's lamp comes back
 *             as the film's light goes, its shadow alone on the wall again
 *   35.5-40.8 the shade goes back the way it came, draining into the chair's shadow (held a breath
 *             round it), and the room's light comes back
 *   40.8-44.9 last, the chair's shadow slides down the wall and home under the chair
 *
 * Its sound: a low room tone from the start (sound before the image), then the film's own mix (the
 * approved takes: scripts/memory-vii/room-sound.sh).
 */
export const SHADOWS_SECTIONS: Sections = { active: 7.0, exit: 30.5, residue: 38.5, end: 45.0 };
/** The film: where it begins on the timeline (on the wall, in the gathered shade), and its length (s). */
export const SHADOWS_AT = 5.5;
export const SHADOWS_SECONDS = 624 / 24;
/** Its moments (seconds into the film: scripts/memory-vii/render.py's keys). */
export const SHADOWS_BEATS = { light: 2.6, approach: 5.0, reach: 7.3, bows: 8.4, meet: 12.6, hold: 14.1, part: 17.0, thread: 18.6, dark: 23.6 };
/** Its sound's level (the film's mix is 8 dB louder than Almost's: the two sit together). */
const SHADOWS_DB = -17;

export const SHADOWS: MemoryDef = {
  id: 'shadows',
  art: 'shadows',
  variants: ['film'],
  layers: ['scene'],
  sections: SHADOWS_SECTIONS,
  markers: [{ label: 'music:wall', position: 0.3 }, { label: 'music:film', position: SHADOWS_AT }],
  seed: (): SheetSeed => {
    const S = SHADOWS_SECTIONS;
    return {
      tracks: {
        // The shade's reach, on order.py's clocks (tests/memory-defs.test.ts): no pencil, so the two are one.
        'window.sketch': [[1.0, 0, 'linear'], [4.0, 1]],
        // Out from the chair's shadow; going, back into it (order.py), held a breath round it.
        'window.reveal': [[1.0, 0, 'linear'], [4.0, 1], [S.exit + 5.0, 1, 'linear'], [S.exit + 6.4, 0.45], [S.exit + 7.8, 0.45, 'linear'], [S.exit + 10.3, 0]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        'window.wash': [[0, 0, 'hold'], [4.0, 0.35]],
        'light.x': [[0, 0]],
        'light.y': [[0, 0]],
        'light.radius': [[0, 0.6]],
        'light.soft': [[0, 0.14]],
        'light.warmth': [[0, 2700]],
        'light.intensity': [[0, 0]],
        'light.roomSpill': [[0, 0]],
        // The two of them stand in the room (docs/entrances.md); gone before the chair's shadow goes home.
        'turn.in': [[3.0, 0, 'linear'], [7.0, 1]],
        'turn.out': [[S.exit + 5.1, 0, 'linear'], [S.exit + 10.4, 1]],
        // Its darkness comes all together, as dusk does (a front of full shade read as damp: the
        // reviews of 2026-11-09), and lifts so as it goes back into the chair's shadow.
        'layer:scene.opacity': [[0.8, 0], [7.0, 1], [S.exit + 5.0, 1], [S.exit + 6.4, 0.7], [S.exit + 7.8, 0.7], [S.exit + 10.3, 0]],
        // The chair's shadow onto the wall, and home again last; its lamp gives way to the film's light.
        // (Evenly up the wall and down it: on one ease, all of the climb went in a second.)
        'room.shadow': [[0.3, 0, 'linear'], [0.9, 0.1, 'linear'], [2.0, 0.48, 'linear'], [4.2, 0.9, 'linear'], [4.7, 0.97, 'linear'], [5.2, 1],
          [S.exit + 10.3, 1, 'linear'], [S.exit + 10.7, 0.97, 'linear'], [S.exit + 11.2, 0.9, 'linear'], [S.exit + 13.3, 0.48, 'linear'], [S.exit + 14, 0.1, 'linear'], [S.exit + 14.4, 0]],
        'room.lamp': [[0, 1], [SHADOWS_AT, 1], [SHADOWS_AT + 3, 0.15], [SHADOWS_AT + SHADOWS_BEATS.dark - 0.5, 0.15], [S.exit + 0.5, 1]],
        // (Back sooner than the others: its light has gone out, and the chair's comes back over it.)
        ...wayInAndBack({ from: 1.0, turned: 7.0, takes: 8.6, opens: 9.7, covers: 12.8, exit: S.exit, home: 4.6 }),
        // Its first frame (the dim wall) while the shade gathers, then as a clock does, then its last.
        'scene.film': [[0, 0, 'hold'], [SHADOWS_AT, 0, 'linear'], [SHADOWS_AT + SHADOWS_SECONDS, SHADOWS_SECONDS, 'hold']],
      },
      markers: [
        { label: 'active', position: S.active },
        { label: 'exit', position: S.exit },
        { label: 'residue', position: S.residue },
        { label: 'end', position: S.end },
        ...SHADOWS.markers,
      ],
    };
  },
  cues: (): CueSheet => ({
    room: [0.3, 2, 0.04],
    cues: {
      'music:wall': { asset: 'music/shadows-wall.mp3', gainDb: SHADOWS_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 1.5, caption: '[a low hum; the room goes quiet]', captionAt: 0.8 },
      'music:film': { asset: 'music/shadows-film.mp3', gainDb: SHADOWS_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 2, caption: '[glass, ringing faintly]', captionAt: 2.2,
        captions: [
          { at: 5.6, text: '[a low cello note]' },
          { at: 12.9, text: '[a cello, held low; one piano note]' },
          { at: 18.7, text: '[a breath]' },
          { at: 19.9, text: '[glass, ringing faintly]' },
        ] },
    },
  }),
  sways: [],
  exit: 3,
  maxHold: 20,
  tail: 2,
  hush: 0.7,
  drone: false,
  roomDim: 0.6,
  // (Its lamp is the room's own key: it lights the room already.)
  spill: { light: 0, give: 0 },
  roomDimOut: 10,
  living: true,
  takesUntil: 14,
  describe: () => "The chair's shadow climbs the wall, and shade gathers round it.",
  // (Only what is seen, in order, at least 3.5 s apart, never what it means.)
  announce: () => [
    { at: SHADOWS_AT + SHADOWS_BEATS.bows, text: "Two people's shadows, apart. His reaches; hers bows away." },
    { at: SHADOWS_AT + SHADOWS_BEATS.meet, text: 'Their shadows meet, foreheads together.' },
    { at: SHADOWS_AT + SHADOWS_BEATS.hold + 2, text: 'The shadows hold each other; the people stay apart.', inside: true },
    { at: SHADOWS_AT + SHADOWS_BEATS.hold + 2, text: 'The shadows hold each other.', wall: true },
    { at: SHADOWS_AT + SHADOWS_BEATS.thread + 1.1, text: 'They let go; a thread of shade between them breaks.' },
    { at: SHADOWS_AT + SHADOWS_BEATS.dark + 0.2, text: 'The light goes out.' },
    { at: SHADOWS_SECTIONS.exit + 4, text: "The chair's shadow stands on the wall again." },
    { at: SHADOWS_SECTIONS.exit + 9, text: "The shade goes back into the wall, and the chair's shadow slides home." },
  ],
};
/**
 * The Drive Home (docs/drive-home.md): two grown brothers drive home at night after a difficult
 * gathering; the passenger looks out of his window and rubs his hands, the driver, without looking,
 * turns the heater vent toward him, and later the passenger turns it partway back. Neither says
 * anything. Traced from public-domain film (scripts/the-drive-home/), the room's cut from its second
 * shot (film.py room: its own second 0 is the film's 6.0, here at 6.0, so from there the memory's
 * seconds are the film's). It opens from "Are you angry with me?" (the room's own recording of that
 * line is "a small, afraid voice from the back seat": the line was already a car).
 *
 * Everything is on the wall the visitor faces (looking away while it forms ends it: App.ts):
 *   0-3       the room goes down to dusk, a cool night in its light (`room.night`); the patch of
 *             wall round the line darkens all together (`layer:scene.opacity`, the order map's G)
 *   2.0-9     three streetlights pass across the whole wall, right to left, slow at its edges and
 *             quick in its middle (`room.street`, src/world/StreetLight.ts): where each crosses the
 *             patch it finds faces in the dark, and leaves a little more of them found
 *             (`window.found`, the order map's B: the faces first); the first, the slowest, passes in silence
 *   6.0       the film begins in what they have found: the two of them side by side
 *   7.4-9     the third streetlight crosses the plaster and goes on inside the picture as the film's
 *             own (its lamp at 7.8)
 *   9.9-14    carried in, on the cut to the passenger looking out of his window; its lamp finds them there
 *   44-49.3   carried out as the car goes on into the dark
 *   49.6-56.6 the town's lights thin out, the tail lamps fade into the plaster, the car goes
 *   47.9-57.5 the indicator's relay goes on after the picture, heard, never drawn, while the night
 *             lifts; then it stops, as when a turn is made
 *   57.5      the room's light comes back to the visitor first, before the chair (`room.lean`,
 *             Lighting.leanTo: its own release, the half minute after the memory has ended)
 */
export const DRIVE_SECTIONS: Sections = { active: 6.0, exit: 44.0, residue: 54.5, end: 58.5 };
/** The film: where it begins on the timeline (in the found faces), and its length (s: the room cut). */
export const DRIVE_AT = 6.0;
export const DRIVE_SECONDS = 1094 / 24;
/** Its moments (the film's own seconds: scripts/the-drive-home/film.py, mix.sh). */
export const DRIVE_BEATS = { lamp: 7.8, window: 10.9, lamp2: 13.6, hands: 17.0, vent: 28.1, ventBack: 36.25, indicator: 38.9, town: 40.8, away: 44.0 };
/** The three streetlights across the wall (memory s): each [start, end]. */
export const DRIVE_PASSES: [number, number][] = [[2.0, 4.1], [4.6, 6.1], [7.4, 9.0]];
/** Its sound's level (the film's mix as the artist heard it). */
const DRIVE_DB = -17;

export const DRIVE: MemoryDef = {
  id: 'drive',
  art: 'drive',
  variants: ['film'],
  layers: ['scene'],
  sections: DRIVE_SECTIONS,
  markers: [{ label: 'music:wall', position: 4.4 }, { label: 'music:film', position: DRIVE_AT }, { label: 'music:relay', position: 47.9 }],
  seed: (): SheetSeed => {
    const S = DRIVE_SECTIONS;
    const P = DRIVE_PASSES;
    return {
      tracks: {
        // The dusk's reach, on order.py's clocks (tests/memory-defs.test.ts): no pencil, so the two are one.
        'window.sketch': [[0.6, 0, 'linear'], [3.0, 1]],
        'window.reveal': [[0.6, 0, 'linear'], [3.0, 1]],
        // Going, the dark draws in from its edges to where the tail lamps are.
        'window.drawn': [[S.exit + 1, 0, 'linear'], [S.exit + 3, 0.38, 'linear'], [S.residue, 0.85]],
        // What the passing light leaves found (the order map's B): a little more as each crosses.
        'window.found': [[0, 0, 'hold'], [P[0][0] + 0.6, 0, 'linear'], [P[0][1], 0.3, 'hold'], [P[1][0] + 0.6, 0.3, 'linear'], [P[1][1], 0.62, 'hold'], [P[2][0] + 0.6, 0.62, 'linear'], [P[2][1], 1]],
        // Not yet found, the picture is the dark of a car at night.
        'window.dark': [[0, 0.25]],
        'window.presence': [[0, 1]],
        'window.parallax': [[0, 0]],
        'window.wash': [[0, 0, 'hold'], [3.0, 0.35]],
        'light.x': [[0, 0]],
        'light.y': [[0, 0]],
        'light.radius': [[0, 0.6]],
        'light.soft': [[0, 0.14]],
        'light.warmth': [[0, 2700]],
        'light.intensity': [[0, 0]],
        'light.roomSpill': [[0, 0]],
        // Dark all together, as dusk is; going, the tail lamps go into the plaster with it.
        'layer:scene.opacity': [[0.6, 0], [3.0, 1], [S.exit + 6, 1], [S.residue, 0]],
        // The streetlights: each whole number is one gone by (src/world/StreetLight.ts).
        'room.street': [[0, 0, 'hold'], [P[0][0], 0, 'linear'], [P[0][1], 1, 'hold'], [P[1][0], 1, 'linear'], [P[1][1], 2, 'hold'], [P[2][0], 2, 'linear'], [P[2][1], 3, 'hold']],
        // The room's night (its light a cool moon-blue), lifting under the relay.
        'room.night': [[0, 0], [3.0, 1], [S.residue - 0.5, 1], [57.5, 0]],
        // As the relay stops, the room's light comes to the visitor first (App takes it from here).
        'room.lean': [[0, 0, 'hold'], [57.4, 0, 'linear'], [57.6, 1]],
        // The inside of the car (docs/entrances.md): a third more of it left by each streetlight as it
        // crosses; its windows' lights thin out, and it goes, with the night, after the tail lamps.
        'turn.in': [[DRIVE_PASSES[0][0], 0, 'linear'], [DRIVE_PASSES[0][1], 1 / 3, 'hold'], [DRIVE_PASSES[1][0], 1 / 3, 'linear'], [DRIVE_PASSES[1][1], 2 / 3, 'hold'], [DRIVE_PASSES[2][0], 2 / 3, 'linear'], [DRIVE_PASSES[2][1], 1]],
        'turn.out': [[S.exit + 5.6, 0, 'linear'], [S.exit + 12.6, 1]],
        // (It opens on the film's own cut, not just before it, and settles as the film's lamp goes over.)
        ...wayInAndBack({ from: 1.0, turned: 9.0, takes: 9.9, opens: DRIVE_BEATS.window, covers: 14.0, exit: S.exit, home: 5.3 }),
        // Its first frame (the two of them, in the dark) while the faces are found, then as a clock does.
        'scene.film': [[0, 0, 'hold'], [DRIVE_AT, 0, 'linear'], [DRIVE_AT + DRIVE_SECONDS, DRIVE_SECONDS, 'hold']],
      },
      markers: [
        { label: 'active', position: S.active },
        { label: 'exit', position: S.exit },
        { label: 'residue', position: S.residue },
        { label: 'end', position: S.end },
        ...DRIVE.markers,
      ],
    };
  },
  cues: (): CueSheet => ({
    room: [0.3, 2, 0.04],
    cues: {
      'music:wall': { asset: 'music/drive-wall.mp3', gainDb: DRIVE_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 1, caption: '[tyres on a wet road]', captionAt: 0.3 },
      // (Its own end is under the tail lamps, 7.6 s after it is let go: played out, not faded.)
      'music:film': { asset: 'music/drive-film.mp3', gainDb: DRIVE_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 4, caption: '[an engine, low; the hiss of tyres]', captionAt: 0.5,
        captions: [
          { at: DRIVE_BEATS.hands - DRIVE_AT, text: '[hands rubbed together]' },
          { at: DRIVE_BEATS.vent - DRIVE_AT, text: '[the vent clicks round; warm air]' },
          { at: DRIVE_BEATS.ventBack - DRIVE_AT, text: '[the vent clicks]' },
          { at: DRIVE_BEATS.indicator - DRIVE_AT, text: '[the indicator ticking]' },
        ] },
      'music:relay': { asset: 'music/drive-relay.mp3', gainDb: DRIVE_DB, place: { u: 0, v: 0, d: 2 }, wide: true, dry: true, fadeOut: 0.3, inWithdrawal: true, caption: '[the indicator ticking, then stopping]', captionAt: 4 },
    },
  }),
  sways: [],
  exit: 3,
  maxHold: 44,
  tail: 2,
  hush: 0.7,
  drone: false,
  roomDim: 0.5,
  // (A night: it takes the light round it. What it gives is the streetlights'.)
  spill: { light: 0.5, glow: 0, night: 0.38 },
  roomDimOut: 13.5,
  living: true,
  takesUntil: 14,
  // (Said as the film begins, so it holds what is there, true under reduced motion too, where no
  // streetlight crosses, and names the two the later lines call the driver and the passenger. Short
  // enough to be said before the first of those, 5.5 s after it: QA, 2026-11-09.)
  describe: () => 'Two men in a car at night, driver and passenger. Neither looks over.',
  // (Only what is seen, in order, at least 3.5 s apart, never what it means.)
  announce: () => [
    { at: DRIVE_BEATS.window + 0.6, text: 'The passenger looks out of his window.' },
    { at: DRIVE_BEATS.hands, text: 'He rubs his hands together for warmth.' },
    { at: DRIVE_BEATS.vent, text: 'Without looking over, the driver turns the heater vent toward him.' },
    { at: DRIVE_BEATS.ventBack, text: 'The passenger turns it partway back, toward the driver.' },
    { at: DRIVE_BEATS.indicator + 1.0, text: 'The indicator ticks. Town lights pass over them.' },
    { at: DRIVE_BEATS.away + 0.6, text: 'The car goes on into the dark.' },
    { at: DRIVE_SECTIONS.residue - 2, text: 'Its red tail lamps fade into the wall.' },
  ],
};
export const MEMORIES: Record<string, MemoryDef> = { cereal: CEREAL, bedroom: BEDROOM, door: DOOR, woodland: WOODLAND, almost: ALMOST, things: THINGS, shadows: SHADOWS, drive: DRIVE };

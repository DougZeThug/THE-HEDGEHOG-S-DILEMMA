import type { Schema } from './timeline';

/**
 * What a memory's timeline can key (defs.ts), and nothing else: every prop has a
 * defined meaning in the renderer (src/world/MemoryWindow.ts) or the room. Undefined knobs
 * become effects, so there are none.
 *
 * window  where the memory sits round its line, how far the light has revealed the graphite and
 *         the colour, how present it is, how much depth it shows, what stays after it.
 * light   the memory's own light: its pool (where it falls, how big, how soft), its colour
 *         temperature and strength, and how much of it spills into the room (the bleed).
 * layer:* each painted layer's strength, its small offset, and its depth in the plaster.
 */
export const WINDOW: Schema[string] = {
  // Its size relative to the line it forms round (1: about as wide as the words), and a nudge
  // from where it sits (its top just above the words), in metres.
  scale: [1, 0.5, 1.5],
  offsetX: [0, -0.6, 0.6],
  offsetY: [0, -0.6, 0.6],
  sketch: [0, 0, 1],
  reveal: [0, 0, 1],
  /** How far its dark has drawn in again (The Drive Home, going). */
  drawn: [0, 0, 1],
  presence: [1, 0, 1],
  parallax: [1, 0, 1],
  // The room's writing under the painting held washed (with the pencil: src/world/living/wash.ts).
  wash: [0, 0, 1],
  // What passing light has left found of a living painting drawn in order (its order map's B: The
  // Drive Home's faces first), and the flat dark of what isn't found yet, as a share of the
  // plaster (1: none: as painted).
  found: [0, 0, 1],
  dark: [1, 0, 1],
};

export const LIGHT: Schema[string] = {
  x: [0, -0.6, 0.6],
  y: [0, -0.5, 0.5],
  radius: [0.45, 0.05, 1.2],
  soft: [0.12, 0.01, 0.5],
  warmth: [3000, 1800, 9000],
  intensity: [0, 0, 2],
  roomSpill: [0, 0, 1],
};

export const LAYER: Schema[string] = {
  opacity: [1, 0, 1],
  x: [0, -0.3, 0.3],
  y: [0, -0.3, 0.3],
  // How far a hanging layer's foot swings (its top stays on its rod), metres.
  skew: [0, -0.06, 0.06],
  depth: [0, 0, 0.06],
};

/**
 * A living memory's scene (src/memory/living/):
 *   approach the way in as one move, 0..1 (key it straight: it is shaped in Inside.ts): until
 *            they are taken in only their body drifts toward the wall, their look their own
 *   immerse  0 on the wall, 1 entered: the picture spreads over the plaster, the visitor is
 *            carried to it, and it becomes all there is
 *   after    0 the afternoon, 1 the same place later (a cut: held keys; its captions go light)
 *   film     a film's own time (s): the frame it shows (src/memory/living/FilmScene.ts; keyed
 *            straight at one second a second while it plays)
 */
export const SCENE: Schema[string] = {
  immerse: [0, 0, 1],
  after: [0, 0, 1],
  approach: [0, 0, 1],
  film: [0, 0, 60],
};

/**
 * The room round a living memory (Memory VII, docs/shadows.md; src/world/Lighting.ts):
 *   shadow  the chair's shadow: 0 as the room's light throws it, 1 thrown onto the memory's wall
 *           by a low light behind the chair (the room's key, brought down there)
 *   lamp    how strong that low light is (0..1): it gives way while the memory's own light plays
 *   street  passing streetlights across the memory's wall (The Drive Home, src/world/StreetLight.ts):
 *           each whole number one gone by, right to left; between two, one crossing
 *   night   the room's light a cool night (0..1)
 *   lean    the room's light comes to the visitor first as it returns (crossing 1/2 starts it:
 *           Lighting.leanTo keeps its own time from there)
 */
export const ROOM: Schema[string] = {
  shadow: [0, 0, 1],
  lamp: [1, 0, 1],
  street: [0, 0, 3],
  night: [0, 0, 1],
  lean: [0, 0, 1],
};

/**
 * The room turned into the memory's place (docs/entrances.md; src/world/living/RoomTurn.ts):
 *   in    how far it has turned (0..1), on its own clock: all there before the picture opens
 *   out   how far it has turned back (0..1)
 *   beat  what in it answers a sound (0..1): the curtain's billow, someone stopping outside
 */
export const TURN: Schema[string] = {
  in: [0, 0, 1],
  out: [0, 0, 1],
  beat: [0, 0, 1],
};

/** A memory's objects, given its layers' names (back to front), and the scene if it lives. */
export function memorySchema(layers: string[], living = false): Schema {
  const s: Schema = { window: WINDOW, light: LIGHT, turn: TURN };
  for (const l of layers) s[`layer:${l}`] = LAYER;
  if (living) {
    s.scene = SCENE;
    s.room = ROOM;
  }
  return s;
}

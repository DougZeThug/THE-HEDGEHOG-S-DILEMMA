/**
 * What a memory's sounds are. Timing lives on the authored timeline (markers such as
 * `sfx:spoon`, `bed:kitchen`, `music:kitchen`, which the artist moves in Studio); the cue sheet
 * says what each marker sounds like and where it is. A marker with no entry is silent.
 *
 * Every file is played as recorded (no loudness normalising): each entry carries its authored
 * level, measured offline. Distance and place come from the engine (panner, lowpass, the
 * memory's own small room), never from the recording, so files are generated close and dry.
 */
export interface Place {
  /** Across the window, −0.5 (left) … 0.5 (right). */
  u: number;
  /** Up the window, −0.5 … 0.5. */
  v: number;
  /** Metres behind the wall's surface: inside the memory, never in the white room. */
  d: number;
}

/**
 * A place in the white room rather than in a painting (a vignette has no window): fixed when the
 * vignette begins, from where the visitor is and which way they face (src/App.ts `spot`).
 * - `chair`: the chair, at the height of someone sitting on it
 * - `left`/`right`: beside the visitor, a little ahead (two people, the space between them)
 * - `close`: just beside the visitor's head (a phone held to the ear)
 * - `self`: a step in front of the visitor, straight ahead (the one remembering: their own voice, centred)
 * - `beyond`: past the wall where the memory's line is (another room)
 * - `door`: the room's door
 * - `anchor`: the line itself, on its wall
 */
export type Spot = 'chair' | 'left' | 'right' | 'close' | 'self' | 'beyond' | 'door' | 'anchor';
export interface SpotPlace {
  at: Spot;
  /** Metres: how far from the visitor (left/right/close) or beyond the wall. */
  d?: number;
  /** Height, metres (default: about where a head is). */
  h?: number;
}
export type AnyPlace = Place | SpotPlace;
export const isSpot = (p: AnyPlace): p is SpotPlace => 'at' in p;

/** What every sound of a memory has. */
interface CueBase {
  /** A manifest key (`mem:spoon-bowl`, `vf-laugh-next-room`) or a music file (`music/memory-kitchen.mp3`). */
  asset: string;
  /** Which take of the key (default: chosen by the memory's seed). */
  take?: number | undefined;
  /** Authored level, dB, applied to the file as recorded. */
  gainDb: number;
  place: AnyPlace;
  /** Moving while it plays (footsteps): place at its end, reached over the clip. */
  to?: AnyPlace;
  /** Lowpass, Hz (a muffle through a wall, distance); `lowpassTo` sweeps it over the clip. */
  lowpass?: number | undefined;
  lowpassTo?: number;
  /** Highpass, Hz: a small speaker (the kitchen radio) has no bass. */
  highpass?: number | undefined;
  fadeIn?: number;
  /**
   * Cut at this point of the memory's own timeline (seconds), over 40 ms ending exactly there,
   * however and whenever it was started (on time, part-way in after a stall, again after a
   * pause): the afternoon's sounds at the woodland's cut to dusk, on the same instant of the audio
   * clock as the evening's begin (cues whose markers stand there).
   */
  until?: number;
  /** Dry: no room around it (a voice on a phone, held to the ear). */
  dry?: boolean | undefined;
}

/** A sound named for visitors who can't hear it. */
interface Captioned {
  /** What a caption says while it sounds. */
  caption?: string | undefined;
  /**
   * Seconds into it that its caption is shown (default: as it begins): a sound named once it is
   * part of the place rather than as it begins, or a moment after a cut rather than on it.
   */
  captionAt?: number;
  /** More moments in it named for those who can't hear them (seconds into it): a film's latch. */
  captions?: { at: number; text: string }[];
}

/** A one-shot (`sfx:`): rings on when the memory lets go, unless `cutOnInterrupt`. */
export interface SfxCue extends CueBase, Captioned {
  /** Cut (0.3 s) when the memory is interrupted, rather than ringing on: footsteps, not a clink. */
  cutOnInterrupt?: boolean;
  /** Stop this many seconds into the file. */
  stopAfter?: number | undefined;
}

/** The place's air (`bed:`): loops until the memory lets go. */
export interface BedCue extends CueBase, Captioned {
  /** How long it takes to leave once the memory lets go. */
  fadeOut?: number;
}

/** On the timeline (`music:`): a seek or a resume restarts it at the right offset. */
export interface MusicCue extends CueBase, Captioned {
  fadeOut?: number;
  /**
   * Part of the memory's authored going, so it begins even after the memory has let go
   * naturally (The Drive Home's relay, after its picture has gone); never after an interruption.
   */
  inWithdrawal?: boolean;
  /** Start this far into the file. */
  offset?: number;
  /** The place's air, wide (a stereo bed that keeps its stereo), not a point in it. */
  wide?: boolean;
  stopAfter?: number | undefined;
}

/** Words (`voice:`), captioned as speech for as long as they sound. */
export interface VoiceCue extends CueBase {
  /** The words spoken, and which side the speaker is on, so two people can be told apart in the captions. */
  text?: string;
  side?: 'left' | 'right' | undefined;
  /** Stop this many seconds into the file (a sentence cut off). */
  stopAfter?: number | undefined;
}

/** A memory's sounds by marker label: the label's prefix says what kind of sound it is. */
export interface Cues {
  [label: string]: Cue;
  [label: `sfx:${string}`]: SfxCue;
  [label: `bed:${string}`]: BedCue;
  [label: `music:${string}`]: MusicCue;
  [label: `voice:${string}`]: VoiceCue;
}
export type Cue = SfxCue | BedCue | MusicCue | VoiceCue;

/** A label's cue, with its kind. */
export type Sound = { kind: 'sfx'; cue: SfxCue } | { kind: 'bed'; cue: BedCue } | { kind: 'music'; cue: MusicCue } | { kind: 'voice'; cue: VoiceCue };
export type CueKind = Sound['kind'];

export interface CueSheet {
  /** The memory's own small room: [seconds, decay, wet]. Never the white room's reverb. */
  room: [number, number, number];
  cues: Cues;
}

export function cueKind(label: string): CueKind | null {
  const k = label.slice(0, label.indexOf(':'));
  return k === 'sfx' || k === 'bed' || k === 'music' || k === 'voice' ? k : null;
}

/** The sound a marker label stands for, or null (a label with no cue is silent). */
export function soundOf(cues: Cues, label: string): Sound | null {
  const kind = cueKind(label);
  const cue: Cue | undefined = cues[label];
  return kind && cue ? ({ kind, cue } as Sound) : null;
}

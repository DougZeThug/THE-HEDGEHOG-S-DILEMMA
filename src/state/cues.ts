import type { Hand, Size, Surface } from '../content/types';
import type { SfxKind, VoiceKind } from '../audio/Voices';
import type { Mood } from '../audio/Music';

export type { VoiceKind };

/**
 * Cues are the only way the composer talks to the world and the sound.
 * They are plain data: inspectable, testable, and safe to produce from any source.
 */
export type VoicePosition =
  | { kind: 'chair' }
  | { kind: 'behind' }
  | { kind: 'nowhere' }
  /** Through a wall; `behind`: from behind where this phrase is written on it. */
  | { kind: 'beyond'; surface: Surface; behind?: string }
  | { kind: 'surface'; phraseId: string }
  /** Starts far away in a corner and drifts towards the chair while it plays. */
  | { kind: 'approach' };

export type Cue =
  | { type: 'reveal'; phraseId: string; mode: 'emerge' | 'still'; seconds: number }
  | { type: 'hide'; phraseId: string; seconds: number }
  /** Writing already on the wall is written again in front of the visitor (it fades out at once and comes back). */
  /** `key`: the writing to write again, when it is not the phrase in its own place (a line written alone for a memory). */
  | { type: 'redraw'; phraseId: string; key?: string; seconds: number }
  | {
      type: 'write';
      key: string;
      text: string;
      hand: Hand;
      size: Size;
      /** Written beside this phrase (on its surface), or on `surface` if absent. */
      beside?: string;
      surface?: Surface;
      /** Written beneath this drawing (a memory's line under the drawing it opens from). */
      under?: string;
      /** For the floor: write near this point (chair-relative metres). */
      nearPoint?: { x: number; z: number };
      /** The phrase these words come from: looking at them is meeting that phrase again. */
      source?: string;
      purpose: 'annotation' | 'recall' | 'recontext' | 'contribution';
      /** Phrase that gets a faint line struck through it. */
      strike?: string | undefined;
      ttl: number;
      /** Found, not written: it appears as if it had always been there (a vignette's echo). */
      found?: boolean;
    }
  | { type: 'link'; a: string; b: string; ttl: number }
  | {
      type: 'voice';
      kind: VoiceKind;
      text: string | null;
      caption: string;
      position: VoicePosition;
      gain: number;
      assetId?: string | undefined;
      phraseId?: string | undefined;
      /** Handle so a later cue can cut this sound off. */
      tag?: string;
      /** For humming: the exact tune (semitones above the base), so it can recur elsewhere. */
      melody?: number[];
      /** Always synthesise (never substitute a recording), e.g. when the tune must be known. */
      synth?: boolean;
      /** The recorded performance chosen for this moment (an id from src/content/dialogue.json). */
      performance?: string;
      /** Recorded files for this phrase, best first for this moment. */
      performances?: string[];
      /** Seconds the room holds its breath before the voice starts (a hush that belongs to the voice, so it never happens without it). */
      lead?: number;
      /** The words write themselves onto their place on the wall as they are heard. */
      write?: boolean;
      /** The line was left unfinished on the wall: the hand finishes it as the words are heard. */
      finish?: boolean;
    }
  | {
      type: 'music';
      mood: Mood;
      notes: number;
      truncate: boolean;
      /** Play exactly these MIDI notes instead of composing. */
      melody?: number[];
      /** Stop after this many notes of the melody. */
      stopAt?: number | undefined;
    }
  /**
   * The room goes quiet. With `dim`, its light also goes back to the chair alone for the first
   * `dimSeconds` (the room's own light, the sky and the fixture down to `dim`), as at the start of the visit.
   */
  | {
      type: 'silence';
      depth: number;
      seconds: number;
      dim?: number;
      dimSeconds?: number;
      /** How quickly the sound falls away (a time constant, seconds; 1.4 if absent). */
      fall?: number;
      /** How quickly it comes back at the end (a time constant, seconds). */
      rise?: number;
    }
  /**
   * The room recoils from someone coming back to the chair (docs/reviews/2026-11-core-loop.md): its
   * sound taken away at once and given back soon, its own light pulled back toward the chair for a
   * moment (the dim's grammar, small and fast), the chair's glow with it. With `chair`, only the
   * chair's glow goes: the room stays as it is. `amount` 0–1.
   */
  | { type: 'flinch'; amount: number; chair?: boolean | undefined }
  /** A held silence ends early (the visitor moved away): the room's sound and light come back. */
  | { type: 'lift'; seconds: number }
  | { type: 'chairNudge'; dx: number; dz: number; dyaw: number }
  /** Turn the chair a fraction of the way toward a point (chair-relative metres). */
  | { type: 'chairTurn'; x: number; z: number; amount: number }

  /** A small household sound: a door closing somewhere, a cup set down, the chair creaking. */
  | { type: 'sound'; kind: SfxKind; position: VoicePosition; gain: number }
  /** Cut off a tagged sound, with a short fade. */
  | { type: 'stopVoice'; tag: string; fade: number }
  /** A faint warmth left at a place on the floor (chair-relative metres), fading over `seconds`. */
  | { type: 'glow'; x: number; z: number; amount: number; seconds: number }
  /**
   * Write a phrase in the air between the chair and the visitor, `toward` metres from the
   * chair, `aside` metres to the visitor's left, at `height` above the floor, facing them.
   * It goes as they come near.
   */
  | { type: 'air'; phraseId: string; toward: number; aside: number; height: number }
  /**
   * A memory intruding on the room as light: late-afternoon window light falls across the wall
   * where a line is written, rises over `attack` seconds, holds, and leaves over `release`.
   */
  | { type: 'memory'; phraseId: string; attack: number; hold: number; release: number }
  /** A living memory opens round its line (src/memory; the App plays it and reports its end). */
  | { type: 'memory-scene'; id: string; phraseId: string; variant: string; minHold: number; maxHold: number; voices?: string | undefined }
  /** A vignette (src/content/vignettes.ts): its score plays in the App, on the memory clock. */
  | { type: 'vignette'; id: string; phraseId: string; variant: string }
  /** A drawing drawn on the wall, stroke by stroke (src/content/drawings.ts). */
  | { type: 'draw'; id: string }
  /** Rub out a piece of writing except for one word. */
  | { type: 'erode'; key: string; keep: string }
  /** The visitor has left through the room itself (they stood at the door and it let them go). */
  | { type: 'leave' };

export interface TimedCue {
  t: number;
  cue: Cue;
  rule: string;
}

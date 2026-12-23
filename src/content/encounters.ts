import type { Hand, Phase, VoiceStyle } from './types';
import type { Motif } from '../state/Memory';

/**
 * Encounters.
 *
 * Meaning accumulates through repeated context, not additional content. A phrase met a
 * second or third time is the same sentence; what surrounds it is not. Each arc lists, for
 * the 1st, 2nd, 3rd… meeting with a phrase, what (often nothing) happens around it.
 * A meeting with no listed beat is simply the phrase, alone.
 */

export type Gesture =
  | { kind: 'voice'; style: VoiceStyle; from: 'behind' | 'chair' | 'surface' | 'beyond' | 'nowhere'; gain?: number }
  /** Write the text of another phrase beside this one (usually an annotation-tier line). */
  | { kind: 'annotate'; id: string; hand?: Hand; strike?: boolean }
  | { kind: 'reveal'; id: string; link?: boolean }
  | { kind: 'sound'; sound: 'door' | 'chair-creak' | 'cup'; gain?: number }
  | { kind: 'silence'; depth: number; seconds: number };

export interface EncounterBeat {
  /** [] means: deliberately nothing. */
  gestures: Gesture[];
  /** Seconds after the meeting begins. */
  delay?: number;
  when?: { phase?: Phase[]; motif?: Motif };
}

/** Per encounter (index 0 = first meeting), a list of variants; the first whose `when` holds is used. */
export type Arc = EncounterBeat[][];

const alone: EncounterBeat[] = [{ gestures: [] }];

export const ARCS: Record<string, Arc> = {
  // The visitor's own example: alone; then said from behind, with an answer written beside it;
  // then nothing new — only a door, somewhere else, closing.
  stay: [
    alone,
    [{ gestures: [{ kind: 'voice', style: 'tender', from: 'behind', gain: 0.55 }, { kind: 'annotate', id: 'didnt-know-how', hand: 'pencil' }], delay: 2 }],
    [{ gestures: [{ kind: 'sound', sound: 'door', gain: 0.5 }], delay: 3 }],
  ],
  closer: [
    alone,
    [{ gestures: [{ kind: 'silence', depth: 0.5, seconds: 6 }], delay: 2 }],
    [{ gestures: [{ kind: 'annotate', id: 'come-back-dont', hand: 'faint' }], when: { motif: 'hesitation' } }, { gestures: [] }],
  ],
  'alone-ok': [
    alone,
    alone,
    [{ gestures: [{ kind: 'voice', style: 'tender', from: 'nowhere', gain: 0.45 }], when: { phase: ['transform'] } }, { gestures: [{ kind: 'sound', sound: 'cup', gain: 0.45 }], delay: 2 }],
    [{ gestures: [{ kind: 'annotate', id: 'raining-anyway', hand: 'faint' }] }],
  ],
  laugh: [
    alone,
    [{ gestures: [{ kind: 'silence', depth: 0.5, seconds: 6 }], delay: 0.5 }],
    [{ gestures: [{ kind: 'annotate', id: 'two-cups', hand: 'cyan' }], delay: 2 }],
  ],
  'happy-then': [
    alone,
    [{ gestures: [{ kind: 'voice', style: 'tender', from: 'surface', gain: 0.45 }], delay: 2 }],
    // (No third beat: "Nobody tells you how ordinary it feels." beside this line glossed the charger,
    // which now opens from it. The two still meet late, on the west wall: rc-happy-ordinary.)
  ],
  'why-understand': [
    alone,
    [{ gestures: [{ kind: 'annotate', id: 'didnt-explain', hand: 'pencil' }], delay: 2 }],
    [{ gestures: [{ kind: 'voice', style: 'flat', from: 'surface', gain: 0.5 }], delay: 1 }],
  ],
  'need-no-one': [
    alone,
    alone,
    [{ gestures: [{ kind: 'annotate', id: 'this-bit', hand: 'faint' }], delay: 2 }],
  ],
  'good-day': [
    alone,
    [{ gestures: [{ kind: 'sound', sound: 'cup', gain: 0.4 }], delay: 3 }],
  ],
  'not-going': [
    alone,
    [{ gestures: [{ kind: 'voice', style: 'tender', from: 'chair', gain: 0.5 }], delay: 2 }],
    [{ gestures: [{ kind: 'silence', depth: 0.6, seconds: 8 }], delay: 1 }],
  ],
  'afraid-leave': [
    alone,
    [{ gestures: [{ kind: 'annotate', id: 'maybe-wanted', hand: 'pencil' }], delay: 2 }],
    [{ gestures: [{ kind: 'sound', sound: 'door', gain: 0.4 }], delay: 4 }],
  ],
  'remember-me': [
    alone,
    [{ gestures: [{ kind: 'voice', style: 'child', from: 'beyond', gain: 0.4 }], delay: 3 }],
  ],
  'im-fine': [
    alone,
    alone,
    [{ gestures: [{ kind: 'sound', sound: 'cup', gain: 0.35 }], delay: 2 }],
  ],
  'look-at-me': [
    alone,
    [{ gestures: [{ kind: 'voice', style: 'whisper', from: 'surface', gain: 0.4 }], delay: 1 }],
  ],
  'used-to-fit': [
    alone,
    [{ gestures: [{ kind: 'sound', sound: 'chair-creak', gain: 0.45 }], delay: 2 }],
  ],
  'still-here': [
    alone,
    [{ gestures: [{ kind: 'voice', style: 'tender', from: 'nowhere', gain: 0.4 }], delay: 2 }],
  ],
};

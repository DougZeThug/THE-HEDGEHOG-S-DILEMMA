import type { Phase } from '../content/types';
import type { Cue } from './cues';

/**
 * Pacing — the room's sense of rhythm.
 *
 * The scheduler stops events piling up; this decides whether a quiet stretch is a choice or
 * a stall. It tells apart:
 *
 *  - recovery: just after something strong (a voice, music, a situation's turn). Quiet here
 *    is intended, and nothing intense should follow it.
 *  - quiet: nothing for a while, but within what feels deliberate for this point in the
 *    visit and for how actively the visitor is engaging.
 *  - stalled: the visitor is doing things and the room has been silent past that limit —
 *    unproductive waiting. Something should answer what they are doing.
 *
 * It also notices repetition (the same kind of thing twice in a row), so the room can
 * answer with something different rather than more of the same.
 */

export type Rhythm = 'arrival' | 'recovery' | 'quiet' | 'stalled';

export type DevKind = 'voice' | 'sound' | 'music' | 'text' | 'light' | 'chair' | 'silence';

/** Seconds of quiet that still feel chosen, by phase (for a visitor who is engaging). Later, silence is allowed to last. */
const QUIET: Record<Phase, number> = { arrival: 10, familiar: 18, contradiction: 26, transform: 36 };
/** Seconds of held quiet after something intense: longest after a voice. */
const RECOVERY = { voice: 20, other: 12 };

const KIND: Record<Cue['type'], DevKind | null> = {
  voice: 'voice', vignette: 'voice', sound: 'sound', music: 'music', silence: 'silence',
  reveal: 'text', redraw: 'text', write: 'text', link: 'text', erode: 'text', air: 'text', draw: 'text',
  glow: 'light', memory: 'light', 'memory-scene': 'light',
  chairTurn: 'chair', chairNudge: 'chair',
  hide: null, flinch: null, lift: null, stopVoice: null, leave: null,
};

export function devKind(cue: Cue): DevKind | null {
  return cue.type === 'voice' && !cue.text ? 'sound' : KIND[cue.type];
}

export class Pacing {
  private readonly devs: { t: number; kind: DevKind }[] = [];
  private lastDev = 0;
  private recoverUntil = -Infinity;
  /** The part of it owed to voices, music and situations (not to a silence). */
  private recoverOther = -Infinity;
  /** A deliberate held silence: nothing is to interrupt it. */
  private holdUntil = -Infinity;

  note(t: number, cue: Cue, rule: string) {
    const kind = devKind(cue);
    if (!kind) return;
    this.devs.push({ t, kind });
    if (this.devs.length > 200) this.devs.shift();
    // A dip in the room tone does not end a stall — unless it is the room deliberately not speaking.
    if (kind !== 'silence' || rule === 'withhold' || rule === 'held-silence') this.lastDev = t;
    if (kind === 'voice' || kind === 'music' || (kind !== 'silence' && rule.startsWith('sit:'))) {
      this.recoverOther = Math.max(this.recoverOther, t + (kind === 'voice' ? RECOVERY.voice : RECOVERY.other));
      this.recoverUntil = Math.max(this.recoverUntil, this.recoverOther);
    }
    if (cue.type !== 'silence') return;
    // A deep silence, or the room deliberately not speaking, is held: nothing breaks into it.
    if (cue.depth >= 0.7 || rule === 'withhold') this.holdUntil = Math.max(this.holdUntil, t + cue.seconds);
    // And a moment for the room's tone to come back from a deep one before music or a voice of its own.
    if (cue.depth >= 0.7) this.recoverUntil = Math.max(this.recoverUntil, t + cue.seconds + 6);
  }

  /**
   * A held silence let go early (the visitor moved away): it ends now, and its exhale follows
   * from now (not from its planned end); what a voice or music is still owed stays.
   */
  release(t: number) {
    this.holdUntil = Math.min(this.holdUntil, t);
    this.recoverUntil = Math.max(this.recoverOther, t + 6);
  }

  /** How long quiet may last before it reads as waiting. Active visitors are answered sooner. */
  quietLimit(phase: Phase, activity: number): number {
    if (activity > 0.25) return QUIET[phase] * 0.75;
    return QUIET[phase] * (activity > 0.1 ? 0.9 : 1.15);
  }

  rhythm(now: number, phase: Phase, activity: number): Rhythm {
    if (now < 6) return 'arrival';
    if (!this.intenseFree(now)) return 'recovery';
    // Waiting only exists for someone who is doing something. A visitor who has done
    // nothing for half a minute is not kept waiting: they are in the quiet (and stillness
    // has its own answers).
    return activity > 0 && now - this.lastDev > this.quietLimit(phase, activity) ? 'stalled' : 'quiet';
  }

  /** Enough is happening (five things in the last minute, dips in the room tone aside): the room's own life should hold back. */
  crowded(now: number): boolean {
    let n = 0;
    for (let i = this.devs.length - 1; i >= 0 && now - this.devs[i].t < 60; i--) if (this.devs[i].kind !== 'silence') n++;
    return n >= 5;
  }

  /** Something intense may begin now (not in the middle of recovering from the last). */
  intenseFree(now: number): boolean {
    return now >= this.recoverUntil && now >= this.holdUntil;
  }

  /** Hold the room for `seconds` (after something that must be left alone to land). */
  holdFor(now: number, seconds: number) {
    this.holdUntil = Math.max(this.holdUntil, now + seconds);
  }

  get heldUntil() {
    return this.holdUntil;
  }

  /** Inside a held silence: nothing new should appear or sound. */
  holding(now: number): boolean {
    return now < this.holdUntil;
  }

  /** The same kind of thing has just happened: prefer something else. */
  repeats(kind: DevKind, now: number, within = 20): boolean {
    if (kind === 'silence') return false;
    for (let i = this.devs.length - 1; i >= 0 && now - this.devs[i].t < within; i--) if (this.devs[i].kind === kind) return true;
    return false;
  }

  sinceDev(now: number): number {
    return now - this.lastDev;
  }
}

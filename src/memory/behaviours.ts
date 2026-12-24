import type { Values } from './types';

/**
 * A memory's procedural envelopes, as functions of its own time (read by compose.ts), so seeking
 * anywhere gives the same values:
 *   emerge                 0 → 1   the memory's entrance (a soft fade so no start ever pops)
 *   dissolve               0 → 1   the mask receding (a natural close)
 *   exit                   1 → 0   a graceful early exit (the visitor turned away)
 *   back                   0 → 1   the room turning back after it, more slowly
 *   sway:<layer>.<x|y|skew> ±amp   secondary motion: a curtain breathing
 */
export interface Sway {
  /** Envelope key, e.g. `sway:curtain.x`. */
  key: string;
  /** Amplitude (the layer's units: metres, radians). */
  amp: number;
  /** Seconds for one full breath. */
  period: number;
  /** When it starts (local seconds). */
  at: number;
  /** A phase offset (0..1 of a period), so two sways never breathe together. */
  phase?: number;
}

/** A sine ease in and out over 0..1, held outside it. */
const sine = (x: number) => {
  if (x <= 0) return 0;
  return x >= 1 ? 1 : (1 - Math.cos(Math.PI * x)) / 2;
};

/** A gentle, endless breath from stillness: a first half-breath out from rest at `start`, then to and fro. */
function swayAt(s: Sway, t: number): number {
  const half = s.period / 2;
  const start = s.at + (s.phase ?? 0) * s.period;
  if (t < start) return 0;
  if (t < start + half) return s.amp * sine((t - start) / half);
  const tau = t - start - half;
  const k = Math.floor(tau / half);
  const x = sine((tau - k * half) / half);
  return k % 2 === 0 ? s.amp * (1 - 2 * x) : s.amp * (2 * x - 1);
}

/** The life of a memory at local time `t`: its entrance and its living motion. */
export function lifeEnv(t: number, o: { reduced: boolean; entrance: number; sways: Sway[] }): Values {
  const seconds = o.reduced ? Math.max(2, o.entrance * 1.6) : o.entrance;
  const env: Values = { emerge: seconds > 0 ? sine(t / seconds) : 1 };
  for (const s of o.sways) env[s.key] = o.reduced || s.amp === 0 ? 0 : swayAt(s, t);
  return env;
}

/** How a memory leaves: the mask receding (natural), or a quicker graceful exit (interrupted), over `seconds`. */
export interface Leave {
  mode: 'natural' | 'interrupt';
  seconds: number;
  /** Interrupted: until the whole of it is over (its sound's tail too). The room it had turned takes all of that to turn back. */
  all?: number;
}

/** Leaving, `since` seconds after the release. */
export function leaveEnv(since: number, l: Leave): Values {
  const x = sine(since / l.seconds);
  return l.mode === 'natural' ? { dissolve: x, exit: 1 } : { dissolve: 0.6 * x, exit: 1 - x, back: sine((since / (l.all ?? l.seconds) - 0.1) / 0.85) };
}

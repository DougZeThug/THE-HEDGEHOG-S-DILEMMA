/*
 * The pencil's sound, tied to the hand: a recording of graphite on plaster runs underneath, and is
 * only heard while the pencil is on the wall.
 */

/** A word as the hand writes it: when it starts and ends (s, on whatever clock), and where (world). */
export interface HandStroke {
  start: number;
  end: number;
  from: [number, number, number];
  to: [number, number, number];
}

/**
 * The recording that suits it: the first is the steadiest of the three (the others rest inside a
 * word, and the hand is seen not to), and from here (s) its few rests fall where the hand's do.
 */
export const STEADY = { take: 0, from: 0.54 };

/** A hand going from one word straight to the next doesn't leave the wall for long enough to be heard (s). */
const LIFT = 0.25;
/** How quickly the pencil is heard to touch, to lift, and to stop (s). */
const TOUCH = 0.01, RISE = 0.05, STOP = 0.06;

/** When the pencil is on the wall: the words run together, but for the gaps long enough to be a lift. */
export function penDown(strokes: readonly HandStroke[]): [number, number][] {
  const out: [number, number][] = [];
  for (const { start, end } of strokes) {
    const last = out.at(-1);
    if (last && start - last[1] <= LIFT) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

/** Open `gain` while the pencil is on the wall (`clock`: what the strokes' times need adding to be the audio clock's). */
export function gate(gain: AudioParam, strokes: readonly HandStroke[], clock: number, now: number) {
  const downs = penDown(strokes);
  gain.setValueAtTime(0, now);
  for (const [i, [a, b]] of downs.entries()) {
    const on = Math.max(now, a + clock), off = b + clock;
    if (off <= on + TOUCH) continue;
    gain.setValueAtTime(0, on);
    gain.linearRampToValueAtTime(1, on + TOUCH);
    gain.setValueAtTime(1, off);
    gain.linearRampToValueAtTime(0, off + (i === downs.length - 1 ? STOP : RISE));
  }
}

/** Carry `panner` along the words with the hand. */
export function follow(panner: PannerNode, strokes: readonly HandStroke[], clock: number, now: number) {
  const axes = [panner.positionX, panner.positionY, panner.positionZ];
  let free = now;
  for (const s of strokes) {
    const on = Math.max(free, s.start + clock), off = s.end + clock;
    if (off <= on) continue;
    for (const [i, p] of axes.entries()) {
      p.setValueAtTime(s.from[i], on);
      p.linearRampToValueAtTime(s.to[i], off);
    }
    free = off;
  }
}

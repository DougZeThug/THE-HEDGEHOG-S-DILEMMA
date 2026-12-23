/** How a memory is being watched: judged each frame from where the visitor is and looks. */
export interface Watching {
  /** Its picture isn't in front of them now. */
  away: boolean;
  /** Seconds they have been leaving it, and watching it. */
  awayFor: number;
  watched: number;
  /** The nearest they have been to its picture since the room turned (m). */
  nearest: number;
}

export interface Look {
  /** The angle between where they look and the picture's middle, and half the picture's own (rad). */
  angle: number;
  half: number;
  /** How far they are from its middle (m). */
  dist: number;
  /** How far the room is the memory's own place (0..1: docs/entrances.md). */
  turned: number;
}

const MARGIN = (10 * Math.PI) / 180;
/** Out of a turned room by walking off: this far from its picture, and this much farther than they were (m). */
const FAR = 4.5;
const WALKED = 1;

/**
 * Whether a look or a step lets the memory go. While the room is itself, looking away from the
 * picture does. Once the room has turned into the memory's place the memory is all round them:
 * looking anywhere is watching it, and only walking off, their back to it, is leaving.
 */
export function letsGo(w: Watching, look: Look, dt: number, o: { early: boolean; touch: boolean }): 'look-away' | 'walk-away' | null {
  w.away = look.angle > look.half + MARGIN;
  const round = look.turned > 0.5;
  w.nearest = round ? Math.min(w.nearest, look.dist) : Infinity;
  const leaving = w.away && (!round || (look.dist > FAR && look.dist > w.nearest + WALKED));
  w.awayFor = leaving ? w.awayFor + dt : 0;
  if (!leaving) w.watched += dt;
  const patience = o.touch ? 3 : 2;
  if (w.awayFor > (o.early ? 6 : patience)) return round ? 'walk-away' : 'look-away';
  return !o.early && leaving && !round && look.dist > FAR ? 'walk-away' : null;
}

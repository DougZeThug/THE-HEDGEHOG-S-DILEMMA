import type { Turn } from './head';
import { ALMOST_TURN } from './almost';
import { BEDROOM_TURN } from './bedroom';
import { CEREAL_TURN } from './cereal';
import { DOOR_TURN } from './door';
import { DRIVE_TURN } from './drive';
import { SHADOWS_TURN } from './shadows';
import { THINGS_TURN } from './things';
import { WOODLAND_TURN } from './woodland';

/** What the room becomes for each memory (docs/entrances.md), by the memory's id. */
export const TURNS: Record<string, Turn> = {
  almost: ALMOST_TURN,
  bedroom: BEDROOM_TURN,
  cereal: CEREAL_TURN,
  door: DOOR_TURN,
  drive: DRIVE_TURN,
  shadows: SHADOWS_TURN,
  things: THINGS_TURN,
  woodland: WOODLAND_TURN,
};

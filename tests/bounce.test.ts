import { describe, it, expect } from 'vitest';
import { bake, SIZE } from '../scripts/bounce-lib';
import { BOUNCE, BOUNCE_MEAN, BOUNCE_SIZE, BOUNCE_TOP, CHAIR_BOUNCE } from '../src/world/bounceMap';

const { faces, bytes, top, mean, chair } = bake();
const at = (face: number, s: number, t: number, light: 0 | 1) => faces[face][Math.floor(t * SIZE) * SIZE + Math.floor(s * SIZE)][light];
const [FLOOR, CEILING, NORTH, SOUTH, WEST, EAST] = [0, 1, 2, 3, 4, 5];

describe('the light bounced round the room', () => {
  it('the map the room is lit by is the one worked out for it as it is now (if not: npx vite-node scripts/bounce.ts)', () => {
    expect(BOUNCE_SIZE).toBe(SIZE);
    const shipped = Uint8Array.from(atob(BOUNCE), (c) => c.charCodeAt(0));
    expect(shipped).toHaveLength(bytes.length);
    // (A step of rounding apart is the same light.)
    expect(Math.max(...shipped.map((b, i) => Math.abs(b - bytes[i])))).toBeLessThanOrEqual(1);
    for (const s of [0, 1] as const) {
      expect(BOUNCE_TOP[s]).toBeCloseTo(top[s], 5);
      expect(BOUNCE_MEAN[s]).toBeCloseTo(mean[s], 5);
    }
    for (const [h, sides] of chair.entries()) for (const [i, e] of sides.entries()) expect(CHAIR_BOUNCE[h][i][1]).toBeCloseTo(e[1], 4);
  });

  it('light comes off what is lit: more low on a wall over the pool, more on the ceiling than from it, and less in every corner', () => {
    // The key falls on the floor in the middle of the room, a little north of it.
    expect(at(NORTH, 0.5, 0.3, 0)).toBeGreaterThan(at(SOUTH, 0.5, 0.3, 0));
    expect(at(CEILING, 0.5, 0.5, 0)).toBeGreaterThan(at(FLOOR, 0.5, 0.5, 0));
    for (const wall of [NORTH, SOUTH, WEST, EAST]) expect(at(wall, 0.02, 0.5, 0)).toBeLessThan(at(wall, 0.5, 0.5, 0));
  });

  it('from under the chair comes the light off the floor, more than from over it', () => {
    const [, , up, down] = chair[0];
    expect(down[0]).toBeGreaterThan(up[0]);
  });
});

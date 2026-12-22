/**
 * Works out the room's bounced light and writes it to src/world/bounceMap.ts:
 *
 *   npx vite-node scripts/bounce.ts
 *
 * Run it again if the room's size, the skylight, the key's aim or cone, or what the surfaces give
 * back changes (tests/bounce.test.ts says when).
 */
import { writeFileSync } from 'node:fs';
import { AREA_REST } from '../src/world/Lighting';
import { bake, FACES, HEIGHTS, SIZE } from './bounce-lib';

const { faces, top, bytes, chair, mean } = bake();
writeFileSync('src/world/bounceMap.ts', `/** The room's bounced light (made by scripts/bounce.ts: change that, not this). */
/** Each surface (floor, ceiling, north, south, west, east) ${SIZE} by ${SIZE}, from the key and from the panel, 1 of each; bytes of \`BOUNCE_TOP\`. */
export const BOUNCE_SIZE = ${SIZE};
export const BOUNCE_TOP = [${top.join(', ')}] as const;
export const BOUNCE_MEAN = [${mean.join(', ')}] as const;
/** And at the chair, at two heights (m), from +x, -x, +y, -y, +z, -z. */
export const CHAIR_HEIGHTS = [${HEIGHTS.join(', ')}] as const;
export const CHAIR_BOUNCE = ${JSON.stringify(chair)} as const;
export const BOUNCE =
'${Buffer.from(bytes).toString('base64')}';
`);
const pick = (f: number, s: number, t: number) => faces[f][Math.floor(t * SIZE) * SIZE + Math.floor(s * SIZE)];
const total = (e: readonly number[]) => (e[0] * 49 + e[1] * AREA_REST).toFixed(3);
for (const [i, f] of FACES.entries()) console.log(f.name.padEnd(8), 'middle', total(pick(i, 0.5, 0.5)), 'top', total(pick(i, 0.5, 0.95)), 'foot', total(pick(i, 0.5, 0.03)), 'corner', total(pick(i, 0.02, 0.95)), total(pick(i, 0.02, 0.5)));
console.log('chair', chair.map((c) => c.map((e) => total(e)).join(' ')).join(' | '));

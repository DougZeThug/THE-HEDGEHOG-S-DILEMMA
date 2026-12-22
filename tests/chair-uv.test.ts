import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { timber } from '../src/world/timber';
import { openEdges } from './mesh';

describe('the chair\'s timbers', () => {
  const w = 0.03, len = 0.4;
  const g = timber({ a: new THREE.Vector3(0, 0, 0), b: new THREE.Vector3(0, len, 0), width: w, crown: true, grain: { u: 0.3, v: 0.1 } });
  const { position: pos, normal: nor, uv, wear } = g.attributes;

  // The wood wraps round each bar at the rate it runs along it: no smear across a face, no cut in one.
  it('carry the wood round them evenly, its seam on an arris', () => {
    const idx = g.index;
    if (!idx) throw new Error('indexed');
    let sweep = 0;
    for (let i = 0; i < idx.count; i += 3) {
      const ids = [0, 1, 2].map((k) => idx.getX(i + k));
      if (ids.some((n) => pos.getY(n) > len - 1e-6)) continue; // the end grain
      const span = (get: (n: number) => number) => Math.max(...ids.map(get)) - Math.min(...ids.map(get));
      const across = Math.hypot(span((n) => pos.getX(n)), span((n) => pos.getZ(n)));
      if (across > 0.01) sweep = Math.max(sweep, span((n) => uv.getY(n)) / (across * 2.2));
    }
    expect(sweep).toBeGreaterThan(0.9);
    expect(sweep).toBeLessThan(1.1);
  });

  it('have vertices along them for wear to be somewhere, and wear it unevenly', () => {
    const heights = new Set(Array.from({ length: pos.count }, (_, i) => pos.getY(i).toFixed(3)));
    expect(heights.size).toBeGreaterThan(15);
    const worn = Array.from({ length: wear.count }, (_, i) => wear.getX(i)).filter((v) => v > 0.05);
    expect(Math.max(...worn) - Math.min(...worn)).toBeGreaterThan(0.2);
  });

  it('face outward, and close at the end that is seen', () => {
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0.01 && y < len - 0.01) expect(nor.getX(i) * pos.getX(i) + nor.getZ(i) * pos.getZ(i)).toBeGreaterThan(0);
      if (y > len + 0.006) expect(nor.getY(i)).toBeGreaterThan(0.95);
    }
    // Open only where it stands on the floor.
    const foot = Array.from({ length: pos.count }, (_, i) => pos.getY(i)).filter((y) => y < 1e-6).length;
    expect(openEdges(g)).toBe(foot - 1);
  });
});

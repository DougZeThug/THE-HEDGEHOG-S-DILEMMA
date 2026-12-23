import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { inTheRoom, type Part } from '../src/world/surfaceLight';
import { reliefHeights } from '../src/world/relief';
import { keepHueInShadow } from '../src/world/Post';

/** The shaders of one of the room's materials, as three would be given them. */
function patched(part: Part) {
  const mat = inTheRoom(new THREE.MeshStandardMaterial(), part);
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
  mat.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
  return { ...shader, key: mat.customProgramCacheKey() };
}

describe('how the room’s surfaces take its light', () => {
  it('every kind of surface is lit by the bounced light; only the floor takes the chair’s shade, only plaster has relief', () => {
    const wall = patched({ relief: true }), floor = patched({ floor: true, relief: true }), chair = patched({ chair: { seat: 0.44 } });
    for (const s of [wall, floor, chair]) {
      expect(s.fragmentShader).toMatch(/irradiance[^;]*roomBounce\(/);
      expect(s.vertexShader).toContain('vRoom = ');
    }
    expect(floor.fragmentShader).toContain('chairShade.g');
    expect(wall.fragmentShader).not.toContain('chairShade');
    expect(wall.fragmentShader).toContain('roomGrain()');
    expect(chair.fragmentShader).not.toContain('roomGrain');
    // The key's pool has no lamp's edge on any of them.
    for (const s of [wall, floor, chair]) expect(s.fragmentShader).toContain('uSpread.y )');
    expect(new Set([wall.key, floor.key, chair.key]).size).toBe(3);
  });

  it('the chair’s colour and grain are read inside its faces (no specks along its edges)', () => {
    const { vertexShader, fragmentShader } = patched({ chair: { seat: 0.44 } });
    for (const s of [vertexShader, fragmentShader]) expect(s).toMatch(/centroid varying vec3 vColor/);
    expect(patched({}).fragmentShader).not.toContain('centroid');
  });

  it('the plaster’s tile joins itself with no seam, level overall, and holds nothing finer than a phone can show', () => {
    const { slope, height } = reliefHeights();
    const n = Math.sqrt(height.length);
    const mean = height.reduce((a, b) => a + b, 0) / height.length;
    expect(mean).toBeCloseTo(0, 3);
    const step = (f: (i: number) => [number, number]) => {
      let s = 0;
      for (let i = 0; i < n; i++) {
        const [a, b] = f(i);
        s += Math.abs(height[a] - height[b]);
      }
      return s / n;
    };
    const across = step((i) => [i * n, i * n + n - 1]), inside = step((i) => [i * n + 200, i * n + 201]);
    expect(across).toBeLessThan(inside * 1.5);
    // Slopes in their usual size.
    expect(Math.sqrt(slope.reduce((a, b) => a + b * b, 0) / slope.length)).toBeCloseTo(1, 2);
  });

  it('three’s tone curve still has the toe that is taken off the light', () => {
    const own = new OutputPass().material.fragmentShader;
    expect(keepHueInShadow(own)).toContain('color *= max( lum - offset');
    expect(keepHueInShadow(own)).not.toContain('color -= offset;');
  });
});

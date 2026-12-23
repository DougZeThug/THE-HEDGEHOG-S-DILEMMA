import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ChairShade } from '../src/world/ChairShade';

/** As much of a renderer as the shade needs, counting what it draws. */
function fakeRenderer() {
  const r = { drawn: 0, getRenderTarget: () => null, setRenderTarget() {}, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 0, setClearColor() {}, clear() {}, render: () => void r.drawn++ };
  return r;
}

describe('the chair’s shade on the floor', () => {
  it('is drawn when the light over it or the chair moves, and not otherwise', () => {
    const r = fakeRenderer(), gl = r as unknown as THREE.WebGLRenderer;
    const shade = new ChairShade([new THREE.Matrix4()], 'low'), chair = new THREE.Group();
    const key = new THREE.Vector3(0.1, 3, -0.4);
    const frame = (wide = 0.4, away = false) => {
      shade.update(gl, key, wide, away, chair);
      const n = r.drawn;
      r.drawn = 0;
      return n;
    };
    expect(frame()).toBe(1);
    expect(frame()).toBe(0);
    // (Too little to be seen; but it adds up.)
    key.x += 0.003;
    expect(frame()).toBe(0);
    key.x += 0.003;
    expect(frame()).toBe(1);
    expect(frame(0.42)).toBe(1);
    chair.rotation.y = 0.1;
    expect(frame(0.42)).toBe(1);
    // A memory has the light: what it does with it is nothing to this shade, until it gives it back.
    key.set(2, 0.4, 1);
    expect(frame(0.42, true)).toBe(0);
    chair.position.x = 0.2;
    expect(frame(0.42, true)).toBe(1);
    key.set(0.1, 3, -0.4);
    expect(frame(0.42)).toBe(1);
    shade.invalidate();
    expect(frame(0.42)).toBe(1);
    expect(frame(0.42)).toBe(0);
  });
});

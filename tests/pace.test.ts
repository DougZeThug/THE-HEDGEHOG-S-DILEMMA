import { describe, it, expect } from 'vitest';
import { Pace } from '../src/core/pace';

describe('frames that come too slowly', () => {
  /** Whether `seconds` of frames `ms` apart are found too slow, and after how long. */
  const after = (ms: number, seconds: number, p = new Pace()) => {
    for (let t = 0; t < seconds; t += ms / 1000) if (p.tooSlow(ms / 1000)) return t;
    return null;
  };

  it('20 a second is, within two seconds; 60 is not, nor a phone that draws 30 to save its battery', () => {
    expect(after(50, 5)).toBeLessThan(2);
    expect(after(1000 / 60, 20)).toBeNull();
    expect(after(1000 / 30, 20)).toBeNull();
  });

  it('one long frame among them is not', () => {
    const p = new Pace();
    for (let i = 0; i < 20; i++) {
      expect(p.tooSlow(0.1)).toBe(false);
      expect(after(1000 / 60, 1, p)).toBeNull();
    }
  });
});

import { describe, it, expect } from 'vitest';
import { follow, gate, penDown, type HandStroke } from '../src/audio/pencil';
import { FakeParam } from './fakeAudio';

const word = (start: number, end: number, x0: number, x1: number): HandStroke => ({ start, end, from: [x0, 1.6, -3.2], to: [x1, 1.6, -3.2] });
/** Two words run together, a pause, and a third. */
const LINE = [word(10, 10.6, -1, -0.5), word(10.7, 11.2, -0.4, 0), word(12, 12.5, 0.1, 0.5)];
const param = (p: FakeParam) => p as unknown as AudioParam;

describe('the pencil', () => {
  it('stays on the wall from one word straight to the next, and lifts for a pause', () => {
    expect(penDown(LINE)).toEqual([[10, 11.2], [12, 12.5]]);
    // (Dots and bars are added after a word: its time can run past the next one's.)
    expect(penDown([word(0, 2, 0, 1), word(1, 1.5, 1, 2)])).toEqual([[0, 2]]);
  });

  it('is heard only while the hand writes, and not after it stops', () => {
    const g = new FakeParam();
    // The page's clock at 10 is the audio clock's 3.
    gate(param(g), LINE, -7, 2.9);
    const at = (t: number) => g.valueAt(t - 7, 0);
    expect(at(9.95)).toBe(0);
    expect(at(10.02)).toBe(1);
    expect(at(10.65)).toBe(1);
    expect(at(11.19)).toBe(1);
    expect(at(11.3)).toBe(0);
    expect(at(11.9)).toBe(0);
    expect(at(12.3)).toBe(1);
    expect(at(12.57)).toBe(0);
  });

  it('starting late, it joins the hand where it is', () => {
    const g = new FakeParam();
    gate(param(g), LINE, -7, 4.8);
    expect(g.valueAt(4.9, 0)).toBe(0);
    expect(g.valueAt(5.2, 0)).toBe(1);
  });

  it('moves along the words with the hand, never back', () => {
    const p = { positionX: new FakeParam(), positionY: new FakeParam(), positionZ: new FakeParam() };
    follow(p as unknown as PannerNode, LINE, -7, 2.9);
    const x = Array.from({ length: 30 }, (_, i) => p.positionX.valueAt(3 + i * 0.1, -1));
    for (let i = 1; i < x.length; i++) expect(x[i]).toBeGreaterThanOrEqual(x[i - 1]);
    expect(p.positionX.valueAt(3.3, -1)).toBeCloseTo(-0.75, 5);
    expect(x.at(-1)).toBeCloseTo(0.5, 5);
    expect(p.positionZ.valueAt(4, 0)).toBe(-3.2);
  });
});

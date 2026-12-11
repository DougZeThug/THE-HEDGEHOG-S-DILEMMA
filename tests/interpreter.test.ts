import { describe, it, expect } from 'vitest';
import { interpret, tokenize } from '../src/interpret/interpret';

describe('interpret', () => {
  it('a question mark is not part of the last word', () => {
    expect(tokenize('are you lonely?')).toEqual(['are', 'you', 'lonely']);
    const q = interpret('are you lonely?');
    expect(q.dims.isolation ?? 0).toBeCloseTo(interpret('are you lonely.').dims.isolation ?? 0, 5);
    expect(q.dims.isolation ?? 0).toBeGreaterThan(0.2);
  });
  it('reads tense and longing, not just valence', () => {
    const it1 = interpret('I miss who I used to be.');
    expect(it1.dims.nostalgia ?? 0).toBeGreaterThan(0.4);
    expect(it1.dims.self ?? 0).toBeGreaterThan(0);
    expect(it1.gestures).toContain('distantRecollection');
    expect(it1.related.length).toBeGreaterThan(0);
  });
  it('negation makes a feeling ambivalent rather than inverting it', () => {
    const a = interpret("I'm not lonely");
    expect(a.dims.isolation ?? 0).toBeGreaterThan(0.2);
    expect(a.dims.contradiction ?? 0).toBeGreaterThan(0.2);
  });
  it('happy words are material, not a cue for a tune', () => {
    const a = interpret('we laughed all summer');
    expect(a.gestures).toContain('temperatureShift');
    expect(a.related.some((id) => ['summer', 'laugh', 'laugh-breathe', 'good-day', 'happy-then'].includes(id))).toBe(true);
  });
  it('treats unknown words as ordinary objects with memory', () => {
    const a = interpret('blue bicycle');
    expect(a.dims.nostalgia ?? 0).toBeGreaterThan(0);
  });
  it('questions become uncertainty and rearrangement', () => {
    const a = interpret('why did you go?');
    expect(a.dims.uncertainty ?? 0).toBeGreaterThan(0);
    expect(a.gestures).toContain('rearrange');
  });
});

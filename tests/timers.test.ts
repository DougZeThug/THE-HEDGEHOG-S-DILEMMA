import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import type { VignetteHost } from '../src/memory/VignettePlayer';
import { flashHint } from '../src/ui/hint';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("what a vignette does to the room reaches the run that asked for it, not the same vignette played again", () => {
  const dims: unknown[] = [];
  const app = Object.assign(Object.create(App.prototype), {
    audioHost: () => ({}),
    voices: {},
    prefs: { intensity: 'full' },
    lighting: { dimToChair: (...a: unknown[]) => dims.push(a) },
  });
  const first = {}, again = {};
  const host: VignetteHost = app.vignetteHost(() => app.vignette?.player === first);
  app.vignette = { id: 'x', player: first };
  host.effect({ kind: 'dim', to: 0.3, seconds: 2 }, 0.3);
  vi.advanceTimersByTime(400);
  expect(dims).toHaveLength(1);
  host.effect({ kind: 'dim', to: 0.3, seconds: 2 }, 0.3);
  app.vignette = { id: 'x', player: again };
  vi.advanceTimersByTime(400);
  expect(dims).toHaveLength(1);
});

describe('a hint', () => {
  it('put in the place of another stays its own time', () => {
    const on = new Set<string>();
    const el = { textContent: '', classList: { add: (c: string) => on.add(c), remove: (c: string) => on.delete(c) } } as unknown as HTMLElement;
    flashHint(el, 'one', 1000);
    vi.advanceTimersByTime(800);
    flashHint(el, 'two', 1000);
    vi.advanceTimersByTime(500);
    expect([...on]).toEqual(['on']);
    vi.advanceTimersByTime(600);
    expect([...on]).toEqual([]);
  });
});

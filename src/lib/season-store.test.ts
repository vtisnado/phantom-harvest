import { afterEach, describe, expect, it } from 'vitest';
import { store, surge } from './season-store';

afterEach(() => {
  store.year = 2026;
  store.surgeUntil = 0;
});

describe('season store', () => {
  it('defaults to the 2026 season', () => {
    expect(store.year).toBe(2026);
    expect(store.season.year).toBe(2026);
    expect(store.season.risk.score).toBe(60);
  });

  it('marks fixture data as sample', () => {
    expect(store.isSample).toBe(true);
  });

  it('exposes history, actions and the updated label from the fixture', () => {
    expect(store.history.years.at(-1)).toBe(2026);
    expect(store.actions).toHaveLength(4);
    expect(store.updatedLabel).toBe('Jul 15, 2026 · 6:00 AM');
  });

  it('exposes the sources in file order', () => {
    expect(store.sources.map((x) => x.id)).toEqual(['weather', 'market', 'news']);
    expect(store.sources.every((x) => x.status === 'retrieved')).toBe(true);
  });

  it('throws for an unknown year instead of falling back', () => {
    store.year = 1999;
    expect(() => store.season).toThrow('1999');
  });

  it('surges for the given duration', () => {
    const before = performance.now();
    surge(900);
    expect(store.surgeUntil).toBeGreaterThanOrEqual(before + 900);
    expect(store.surgeUntil).toBeLessThan(before + 1500);
  });
});

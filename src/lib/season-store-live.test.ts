import { afterEach, describe, expect, it } from 'vitest';
import { store } from './season-store';

afterEach(() => {
  store.year = 2026;
});

describe('data source', () => {
  it('runs on the sample fixtures because the tests force PUBLIC_DATA_SOURCE=fixture', () => {
    expect(import.meta.env.PUBLIC_DATA_SOURCE).toBe('fixture');
    expect(store.isSample).toBe(true);
  });

  it('gives the file-level history when the selected season has none', () => {
    store.year = 2012;
    expect(store.season.history).toBeUndefined();
    expect(store.history.years).toHaveLength(15);
    expect(store.history).toBe(store.history);
  });

  it('exposes the reading date of the current season', () => {
    expect(store.currentAsOf).toBe('Jul 15, 2026');
    store.year = 2016;
    expect(store.currentAsOf).toBe('Jul 15, 2026');
  });
});

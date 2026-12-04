import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { timestampText } from './replay';
import { averageExcluding, chipFor, formatValue, type ScopeKind, type Series } from './scope';
import { selectYear, store, surge } from './season-store';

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

describe('time machine state', () => {
  it('takes the current year from the season tagged "now"', () => {
    expect(store.currentYear).toBe(2026);
    expect(store.isReplaying).toBe(false);
  });

  it('lists one stop per season in year order, with the owner events', () => {
    expect(store.seasonStops.map((s) => `${s.year} ${s.event} ${s.tone}`)).toEqual([
      '2012 Drought bad',
      '2016 Record good',
      '2019 Too wet warn',
      '2020 Derecho bad',
      '2026 Now now',
    ]);
  });

  it('selectYear changes the year, bumps the token once and surges for 1.2 s', () => {
    const token = store.replayToken;
    const before = performance.now();
    selectYear(2012);
    expect(store.year).toBe(2012);
    expect(store.isReplaying).toBe(true);
    expect(store.replayToken).toBe(token + 1);
    expect(store.surgeUntil).toBeGreaterThanOrEqual(before + 1200);
    expect(store.surgeUntil).toBeLessThan(before + 1800);
  });

  it('ignores the year that is already selected', () => {
    selectYear(2019);
    const token = store.replayToken;
    store.surgeUntil = 0;
    selectYear(2019);
    expect(store.replayToken).toBe(token);
    expect(store.surgeUntil).toBe(0);
  });

  it('throws for an unknown year and changes nothing', () => {
    const token = store.replayToken;
    expect(() => selectYear(1999)).toThrow('1999');
    expect(store.year).toBe(2026);
    expect(store.replayToken).toBe(token);
  });

  it('shows the 2012 season values when selected', () => {
    selectYear(2012);
    expect(store.season.risk.score).toBe(92);
    expect(store.season.risk.zone).toBe('high');
    expect(store.season.specimenHealth).toBe(0.2);
    expect(timestampText(store.isReplaying, store.updatedLabel, store.season.asOf)).toBe('Replaying Jul 15, 2012');
  });

  // Everything the page derives from the store for the selected year.
  const snapshot = () => {
    const idx = store.history.years.indexOf(store.year);
    const chips = (['rain', 'price', 'yield'] as ScopeKind[]).map((k) => {
      const series = store.history[k] as Series;
      const avg = averageExcluding(series, idx);
      return [chipFor(k, series[idx], avg).text, avg === null ? null : formatValue(k, avg)];
    });
    return JSON.stringify({
      year: store.year,
      replaying: store.isReplaying,
      season: store.season,
      timestamp: timestampText(store.isReplaying, store.updatedLabel, store.season.asOf),
      chips,
    });
  };

  it('returns every derived value to its first-load value after any sequence that ends on 2026 (property)', () => {
    const first = snapshot();
    const years = store.seasonStops.map((s) => s.year);
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...years), { maxLength: 25 }), (seq) => {
        for (const y of seq) selectYear(y);
        selectYear(store.currentYear);
        return snapshot() === first;
      }),
    );
  });

  it('shows "Updated ..." exactly when the year is the current year (property)', () => {
    const years = store.seasonStops.map((s) => s.year);
    fc.assert(
      fc.property(fc.constantFrom(...years), (y) => {
        selectYear(y);
        const text = timestampText(store.isReplaying, store.updatedLabel, store.season.asOf);
        return text.startsWith('Updated ') === (store.year === store.currentYear);
      }),
    );
  });
});

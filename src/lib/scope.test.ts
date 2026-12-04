import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/seasons.sample.json';
import {
  altText,
  averageExcluding,
  axisLabels,
  barHeights,
  baselineHeight,
  chipFor,
  formatValue,
  percentVsAverage,
  tooltipText,
  type ScopeKind,
  type Series,
} from './scope';

// The full range, including tiny positive values such as 5e-324 (this caught a bar-height bug).
const num = fc.double({ min: 0, max: 1000, noNaN: true });
const entry = fc.option(num, { nil: null });
const series = fc.array(entry, { minLength: 1, maxLength: 40 });
const seriesAndIndex = series.chain((s) => fc.tuple(fc.constant(s), fc.integer({ min: 0, max: s.length - 1 })));
const kinds = fc.constantFrom<ScopeKind>('rain', 'price', 'yield');

describe('averageExcluding (properties)', () => {
  it('never uses the selected year: changing it does not change the average', () => {
    fc.assert(
      fc.property(seriesAndIndex, entry, ([s, idx], replacement) => {
        const changed = s.slice();
        changed[idx] = replacement;
        const a = averageExcluding(s, idx);
        const b = averageExcluding(changed, idx);
        return a === b;
      }),
    );
  });

  it('never uses a null year: equals the mean of the other non-null values', () => {
    fc.assert(
      fc.property(seriesAndIndex, ([s, idx]) => {
        const others = s.filter((v, i) => i !== idx && v !== null) as number[];
        const avg = averageExcluding(s, idx);
        if (others.length === 0) return avg === null;
        const mean = others.reduce((a, b) => a + b, 0) / others.length;
        return mean === 0 ? avg === null : avg !== null && Math.abs(avg - mean) < 1e-9;
      }),
    );
  });

  it('adding null years never changes the average', () => {
    fc.assert(
      fc.property(seriesAndIndex, fc.integer({ min: 1, max: 5 }), ([s, idx], extra) => {
        const padded: Series = [...s, ...Array(extra).fill(null)];
        return averageExcluding(padded, idx) === averageExcluding(s, idx);
      }),
    );
  });
});

describe('percentVsAverage', () => {
  it('rounds with Math.round and never returns -0', () => {
    expect(percentVsAverage(6.7, 8.857142857142858)).toBe(-24);
    expect(Object.is(percentVsAverage(99.6, 100), 0)).toBe(true);
    expect(percentVsAverage(null, 5)).toBeNull();
    expect(percentVsAverage(5, null)).toBeNull();
    expect(percentVsAverage(5, 0)).toBeNull();
  });
});

describe('axisLabels (properties)', () => {
  it('always shows the selected year, for any length and index', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 80 }).chain((n) => fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n - 1 }))), ([n, idx]) => {
        const years = Array.from({ length: n }, (_, i) => 1990 + i);
        const labels = axisLabels(years, idx);
        const selected = labels.filter((l) => l.selected);
        return labels.length === n && selected.length === 1 && labels[idx].visible && labels[idx].selected;
      }),
    );
  });

  it('hides every other year and uses two digits', () => {
    const labels = axisLabels([2012, 2013, 2014, 2015, 2016], 4);
    expect(labels.map((l) => l.label)).toEqual(['12', '13', '14', '15', '16']);
    expect(labels.map((l) => l.visible)).toEqual([true, false, true, false, true]);
    expect(axisLabels([2012, 2013, 2014], 1)[1].visible).toBe(true);
  });
});

describe('barHeights (properties)', () => {
  it('stays between 0% and 100% for any series, including nulls', () => {
    fc.assert(
      fc.property(series, (s) => barHeights(s).every((h) => h >= 0 && h <= 100 && Number.isFinite(h))),
    );
  });

  it('gives null years no height and keeps the tallest bar below 100%', () => {
    fc.assert(
      fc.property(series, (s) => {
        const h = barHeights(s);
        const nullsEmpty = s.every((v, i) => v !== null || h[i] === 0);
        const max = Math.max(...h);
        return nullsEmpty && max < 100;
      }),
    );
  });

  it('keeps the headroom for the smallest positive number (5e-324)', () => {
    expect(barHeights([5e-324])[0]).toBeLessThan(100);
    expect(baselineHeight(5e-324, [5e-324])).toBeLessThan(100);
  });

  it('draws the baseline on the same scale', () => {
    const values: Series = [10, 20, 40, null];
    const h = barHeights(values);
    expect(baselineHeight(20, values)).toBeCloseTo(h[1], 10);
    expect(baselineHeight(null, values)).toBeNull();
    expect(baselineHeight(5, [null, null])).toBeNull();
  });
});

describe('chipFor', () => {
  it('says "Right on average" exactly when the rounded percent is 0', () => {
    fc.assert(
      fc.property(kinds, num, fc.double({ min: 0.001, max: 1000, noNaN: true }), (kind, value, avg) => {
        const pct = percentVsAverage(value, avg);
        return (chipFor(kind, value, avg).text === 'Right on average') === (pct === 0);
      }),
    );
  });

  it('colors price and yield red below average, rainfall red beyond 15%', () => {
    expect(chipFor('price', 95, 100)).toEqual({ text: '5% below average', tone: 'bad' });
    expect(chipFor('price', 105, 100)).toEqual({ text: '5% above average', tone: 'good' });
    expect(chipFor('yield', 100, 100)).toEqual({ text: 'Right on average', tone: 'good' });
    expect(chipFor('rain', 90, 100).tone).toBe('good');
    expect(chipFor('rain', 85, 100).tone).toBe('good'); // exactly 15 is not above 15
    expect(chipFor('rain', 84, 100).tone).toBe('bad');
    expect(chipFor('rain', 120, 100).tone).toBe('bad');
  });

  it('handles a missing selected value and a missing average', () => {
    expect(chipFor('yield', null, 190)).toEqual({ text: 'Not published', tone: 'faint' });
    expect(chipFor('yield', null, null)).toEqual({ text: 'Not published', tone: 'faint' });
    expect(chipFor('rain', 6.7, null)).toEqual({ text: 'No average yet', tone: 'faint' });
  });
});

describe('formats', () => {
  it('formats values per kind', () => {
    expect(formatValue('rain', 6.7)).toBe('6.7');
    expect(formatValue('price', 4.15)).toBe('$4.15');
    expect(formatValue('yield', 188)).toBe('188');
  });

  it('builds tooltips', () => {
    expect(tooltipText('rain', 2026, 6.7, true)).toBe('2026 (selected) · 6.7 in');
    expect(tooltipText('price', 2026, 4.15, true)).toBe('2026 (selected) · $4.15 /bu');
    expect(tooltipText('yield', 2021, null, false)).toBe('2021 · not published');
    expect(tooltipText('yield', 2025, 204, false)).toBe('2025 · 204 bu/ac');
  });

  it('builds text alternatives', () => {
    expect(altText('rain', 2026, 6.7, 8.857)).toBe('Rainfall 2026: 6.7 in, average 8.9 in');
    expect(altText('yield', 2021, null, 190)).toBe('Yield 2021: not published, average 190 bu/ac');
    expect(altText('price', 2026, 4.15, null)).toBe('Corn price 2026: $4.15 /bu');
  });
});

describe('2026 values from the sample fixture', () => {
  const h = fixture.history as { years: number[]; rain: Series; price: Series; yield: Series };
  const idx = h.years.indexOf(2026);

  it('gives the chips and baselines the owner expects', () => {
    const rows: [ScopeKind, Series, string, string][] = [
      ['rain', h.rain, '24% below average', 'avg 8.9'],
      ['price', h.price, '7% below average', 'avg $4.47'],
      ['yield', h.yield, '1% below average', 'avg 190'],
    ];
    for (const [kind, s, chip, label] of rows) {
      const avg = averageExcluding(s, idx);
      expect(chipFor(kind, s[idx], avg).text).toBe(chip);
      expect(`avg ${formatValue(kind, avg as number)}`).toBe(label);
    }
  });

  it('leaves 2021 yield out of the average and draws it as an empty bar', () => {
    const i2021 = h.years.indexOf(2021);
    expect(h.yield[i2021]).toBeNull();
    expect(barHeights(h.yield)[i2021]).toBe(0);
    expect(tooltipText('yield', 2021, h.yield[i2021], false)).toBe('2021 · not published');
  });
});

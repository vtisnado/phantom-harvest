import { describe, expect, it } from 'vitest';
import { compare, computeBaseline } from './baseline';

const pts = (vals: (number | null)[]) =>
  vals.map((value, i) => ({ year: 2016 + i, value }));

describe('computeBaseline', () => {
  it('averages prior years and ignores the current (last) year', () => {
    const b = computeBaseline(pts([10, 20, 30, 999]));
    expect(b).toEqual({ value: 20, yearsUsed: 3 });
  });

  it('excludes null years from the mean and the count', () => {
    const b = computeBaseline(pts([10, null, 30, 5]));
    expect(b).toEqual({ value: 20, yearsUsed: 2 });
  });

  it('returns null when there are no prior values', () => {
    expect(computeBaseline(pts([5]))).toEqual({ value: null, yearsUsed: 0 });
    expect(computeBaseline(pts([null, null, 5])).value).toBeNull();
  });
});

describe('compare', () => {
  const base = { value: 100, yearsUsed: 10 };

  it('says "About normal" at exactly +/-5%', () => {
    expect(compare(105, base).direction).toBe('normal');
    expect(compare(95, base).label).toBe('About normal');
  });

  it('reports percent above or below with the year count', () => {
    expect(compare(73, base).label).toBe('27% below the 10-year average');
    expect(compare(120, base).label).toBe('20% above the 10-year average');
  });

  it('does not guess when data is missing', () => {
    expect(compare(null, base).direction).toBe('unknown');
    expect(compare(10, { value: null, yearsUsed: 0 }).pct).toBeNull();
  });
});

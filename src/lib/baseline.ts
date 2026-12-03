import type { SeriesPoint } from '../data/types';

export const NORMAL_BAND_PCT = 5;

export interface Baseline {
  /** Mean of prior-year non-null values, or null if there are none. */
  value: number | null;
  /** How many prior years contributed. */
  yearsUsed: number;
}

/** Prior years only: every point except the last (the current year). */
export function computeBaseline(points: SeriesPoint[]): Baseline {
  const prior = points
    .slice(0, -1)
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (prior.length === 0) return { value: null, yearsUsed: 0 };
  const sum = prior.reduce((a, b) => a + b, 0);
  return { value: sum / prior.length, yearsUsed: prior.length };
}

export interface Comparison {
  /** Signed percent difference from the baseline, or null if not computable. */
  pct: number | null;
  direction: 'above' | 'below' | 'normal' | 'unknown';
  label: string;
}

export function compare(current: number | null, baseline: Baseline): Comparison {
  if (current === null || baseline.value === null || baseline.value === 0) {
    return {
      pct: null,
      direction: 'unknown',
      label: 'Not enough data to compare with past years',
    };
  }
  const pct = ((current - baseline.value) / baseline.value) * 100;
  if (Math.abs(pct) <= NORMAL_BAND_PCT) {
    return { pct, direction: 'normal', label: 'About normal' };
  }
  const rounded = Math.round(Math.abs(pct));
  const direction = pct > 0 ? 'above' : 'below';
  return {
    pct,
    direction,
    label: `${rounded}% ${direction} the ${baseline.yearsUsed}-year average`,
  };
}

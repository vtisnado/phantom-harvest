/** Pure logic for the history oscilloscopes. No Vue, no DOM. */

export type ScopeKind = 'rain' | 'price' | 'yield';
export type Series = (number | null)[];

export interface ScopeSpec {
  title: string;
  unit: string;
  decimals: number;
  prefix: string;
}

export const SCOPE_SPECS: Record<ScopeKind, ScopeSpec> = {
  rain: { title: 'Rainfall', unit: 'in', decimals: 1, prefix: '' },
  price: { title: 'Corn price', unit: '/bu', decimals: 2, prefix: '$' },
  yield: { title: 'Yield', unit: 'bu/ac', decimals: 0, prefix: '' },
};

/** Headroom above the tallest bar. */
export const HEADROOM = 1.08;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const isNum = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** Largest non-null value, or null when there is none. */
export function maxOf(values: Series): number | null {
  const nums = values.filter(isNum);
  return nums.length ? Math.max(...nums) : null;
}

/**
 * Mean of every entry except `index` that has a value. The selected year and
 * null years never count. Null when no other year has a value, or when the
 * mean is 0 (a percent cannot be computed from it).
 */
export function averageExcluding(values: Series, index: number): number | null {
  const others = values.filter((v, i) => i !== index && isNum(v)) as number[];
  if (others.length === 0) return null;
  const mean = others.reduce((a, b) => a + b, 0) / others.length;
  return mean === 0 ? null : mean;
}

/** Rounded percent difference from the average, using Math.round. Never -0. */
export function percentVsAverage(value: number | null, avg: number | null): number | null {
  if (value === null || avg === null || avg === 0) return null;
  return Math.round(((value - avg) / avg) * 100) + 0;
}

export type ChipTone = 'good' | 'bad' | 'faint';
export interface Chip {
  text: string;
  tone: ChipTone;
}

/** A missing yield is "Not published" (NASS releases it in the new year). Other missing values are "Not available". */
export const missingWord = (kind: ScopeKind): string => (kind === 'yield' ? 'not published' : 'not available');

export function chipFor(kind: ScopeKind, value: number | null, avg: number | null): Chip {
  if (value === null) return { text: kind === 'yield' ? 'Not published' : 'Not available', tone: 'faint' };
  const pct = percentVsAverage(value, avg);
  if (pct === null) return { text: 'No average yet', tone: 'faint' };

  const text = pct === 0 ? 'Right on average' : pct < 0 ? `${-pct}% below average` : `${pct}% above average`;
  const bad = kind === 'rain' ? Math.abs(pct) > 15 : pct < 0;
  return { text, tone: bad ? 'bad' : 'good' };
}

/**
 * Bar heights in percent: (value / max) / 1.08 * 100, so the tallest bar stays
 * below 100%. Null years are 0. Dividing by the maximum first keeps the headroom
 * even for a tiny maximum: max * 1.08 rounds back to max when max is 5e-324.
 */
export function barHeights(values: Series): number[] {
  const max = maxOf(values);
  return values.map((v) => {
    if (!isNum(v) || max === null || max <= 0) return 0;
    return clamp((v / max / HEADROOM) * 100, 0, 100);
  });
}

/** Baseline height on the same scale as the bars. Null when there is no average. */
export function baselineHeight(avg: number | null, values: Series): number | null {
  const max = maxOf(values);
  if (avg === null || max === null || max <= 0) return null;
  return clamp((avg / max / HEADROOM) * 100, 0, 100);
}

export interface AxisLabel {
  label: string;
  visible: boolean;
  selected: boolean;
}

/** Two-digit years, every other one hidden. The selected year is always visible. */
export function axisLabels(years: number[], selectedIndex: number): AxisLabel[] {
  return years.map((y, i) => ({
    label: String(y).slice(-2),
    visible: i % 2 === 0 || i === selectedIndex,
    selected: i === selectedIndex,
  }));
}

export function formatValue(kind: ScopeKind, v: number): string {
  const s = SCOPE_SPECS[kind];
  return `${s.prefix}${v.toFixed(s.decimals)}`;
}

/** Tooltip text, for example "2026 (selected) · 6.7 in" or "2021 · not published". */
export function tooltipText(kind: ScopeKind, year: number, value: number | null, selected: boolean): string {
  const tag = selected ? ' (selected)' : '';
  if (value === null) return `${year}${tag} · ${missingWord(kind)}`;
  return `${year}${tag} · ${formatValue(kind, value)} ${SCOPE_SPECS[kind].unit}`;
}

/** Text alternative for a screen, for example "Rainfall 2026: 6.7 in, average 8.9 in". */
export function altText(kind: ScopeKind, year: number, value: number | null, avg: number | null): string {
  const s = SCOPE_SPECS[kind];
  const head = `${s.title} ${year}: ${value === null ? missingWord(kind) : `${formatValue(kind, value)} ${s.unit}`}`;
  return avg === null ? head : `${head}, average ${formatValue(kind, avg)} ${s.unit}`;
}

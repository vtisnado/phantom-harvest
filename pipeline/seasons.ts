// The seasons shown in the report, and the dates each one is read on.
// The labels are editorial. The dates and windows are rules.
import { addDays, iso, monthShort, parts, withYear, type Iso } from './dates';

export interface SeasonSpec {
  year: number;
  /** The reading date. Weather and news are read up to the day before it. */
  asOf: Iso;
  event: string;
  tone: 'bad' | 'good' | 'warn' | 'now';
  label: string;
}

/** Past seasons the time machine replays. */
export const FIXED_SEASONS: readonly SeasonSpec[] = [
  { year: 2012, asOf: '2012-07-15', event: 'Drought', tone: 'bad', label: 'the 2012 drought' },
  { year: 2016, asOf: '2016-07-15', event: 'Record', tone: 'good', label: '2016, a record-yield season' },
  { year: 2019, asOf: '2019-07-15', event: 'Late start', tone: 'warn', label: '2019, a late-planted season' },
  { year: 2020, asOf: '2020-08-14', event: 'Derecho', tone: 'bad', label: 'the August 2020 derecho' },
];

/** First year of the history charts. */
export const HISTORY_START = 2012;

/** Rain and water balance are summed from this day (month, day) every year. */
export const WINDOW_START = { month: 6, day: 1 } as const;

/** A new season starts on Jun 15. Before that, the latest season is last year's. */
export function currentSeasonYear(runDate: Iso): number {
  const p = parts(runDate);
  return p.m > 6 || (p.m === 6 && p.d >= 15) ? p.y : p.y - 1;
}

/** The current season is read on Sep 30, or on the last day the weather archive has, if that is earlier. */
export function currentAsOf(year: number, lastArchiveDay: Iso): Iso {
  const end = iso(year, 9, 30);
  return lastArchiveDay < end ? lastArchiveDay : end;
}

/** All seasons in year order, with the current one last. */
export function buildSeasons(runDate: Iso, lastArchiveDay: Iso): SeasonSpec[] {
  const year = currentSeasonYear(runDate);
  if (FIXED_SEASONS.some((s) => s.year === year)) {
    throw new Error(`The current season (${year}) collides with a fixed season. Update pipeline/seasons.ts.`);
  }
  const now: SeasonSpec = { year, asOf: currentAsOf(year, lastArchiveDay), event: 'Now', tone: 'now', label: 'now' };
  return [...FIXED_SEASONS, now].sort((a, b) => a.year - b.year);
}

/** 2012 up to and including the current season year. */
export function historyYears(currentYear: number): number[] {
  const out: number[] = [];
  for (let y = HISTORY_START; y <= currentYear; y++) out.push(y);
  return out;
}

/** The weather window for `year`, on the same calendar dates as the season: Jun 1 to the day before asOf. */
export function rainWindow(asOf: Iso, year: number): [Iso, Iso] {
  return [iso(year, WINDOW_START.month, WINDOW_START.day), withYear(addDays(asOf, -1), year)];
}

/** The price month is the month before the reading date (Jul 15 gives June). */
export function priceMonth(asOf: Iso): number {
  const m = parts(asOf).m;
  return m === 1 ? 12 : m - 1;
}

/** The last day of a growing season: Sep 30. */
export function seasonEnd(year: number): Iso {
  return iso(year, 9, 30);
}

/** A season is closed once the run date is after its last day. */
export function isClosed(runDate: Iso, year: number): boolean {
  return runDate > seasonEnd(year);
}

/**
 * The date an action is due: 3 days after the reading date, or after the run date when that is later,
 * so a due date is never in the past.
 */
export function dueIso(asOf: Iso, runDate: Iso): Iso {
  return addDays(runDate > asOf ? runDate : asOf, 3);
}

/** "Oct 3", for action due tags. */
export function dueDate(asOf: Iso, runDate: Iso = asOf): string {
  const p = parts(dueIso(asOf, runDate));
  return `${monthShort(p.m)} ${p.d}`;
}

import { describe, expect, it } from 'vitest';
import {
  buildSeasons,
  currentAsOf,
  currentSeasonYear,
  dueDate,
  FIXED_SEASONS,
  historyYears,
  priceMonth,
  rainWindow,
} from './seasons';

describe('current season year', () => {
  it('is last year before Jun 15', () => {
    expect(currentSeasonYear('2027-02-10')).toBe(2026);
    expect(currentSeasonYear('2027-06-14')).toBe(2026);
  });
  it('is this year from Jun 15', () => {
    expect(currentSeasonYear('2027-06-15')).toBe(2027);
    expect(currentSeasonYear('2027-07-20')).toBe(2027);
    expect(currentSeasonYear('2026-12-03')).toBe(2026);
  });
});

describe('current reading date', () => {
  it('is the last archive day in July', () => {
    expect(currentAsOf(2027, '2027-07-18')).toBe('2027-07-18');
  });
  it('is Sep 30 once the archive passes it, including in December', () => {
    expect(currentAsOf(2026, '2026-12-03')).toBe('2026-09-30');
    expect(currentAsOf(2026, '2026-09-30')).toBe('2026-09-30');
  });
  it('is still the season year on a date before Jun 15 (last year, Sep 30)', () => {
    expect(currentAsOf(currentSeasonYear('2027-05-01'), '2027-05-01')).toBe('2026-09-30');
  });
});

describe('season list', () => {
  it('has the four fixed seasons and the current one, in year order', () => {
    const s = buildSeasons('2026-12-03', '2026-12-03');
    expect(s.map((x) => x.year)).toEqual([2012, 2016, 2019, 2020, 2026]);
    expect(s.map((x) => x.asOf)).toEqual(['2012-07-15', '2016-07-15', '2019-07-15', '2020-08-14', '2026-09-30']);
    expect(s.at(-1)).toMatchObject({ event: 'Now', tone: 'now', label: 'now' });
  });
  it('keeps exactly one now season in July', () => {
    const s = buildSeasons('2027-07-20', '2027-07-19');
    expect(s.filter((x) => x.tone === 'now')).toHaveLength(1);
    expect(s.at(-1)!.asOf).toBe('2027-07-19');
  });
  it('throws if the current year collides with a fixed season', () => {
    expect(() => buildSeasons('2020-07-01', '2020-06-30')).toThrow(/collides/);
  });
  it('fixed seasons match the editorial list', () => {
    expect(FIXED_SEASONS.map((s) => [s.year, s.event, s.tone])).toEqual([
      [2012, 'Drought', 'bad'],
      [2016, 'Record', 'good'],
      [2019, 'Late start', 'warn'],
      [2020, 'Derecho', 'bad'],
    ]);
  });
});

describe('history years', () => {
  it('runs from 2012 to the current season year', () => {
    expect(historyYears(2026)).toHaveLength(15);
    expect(historyYears(2026)[0]).toBe(2012);
    expect(historyYears(2026).at(-1)).toBe(2026);
  });
});

describe('windows and months', () => {
  it('rain window is Jun 1 to the day before the reading date, in any year', () => {
    expect(rainWindow('2012-07-15', 2012)).toEqual(['2012-06-01', '2012-07-14']);
    expect(rainWindow('2012-07-15', 2019)).toEqual(['2019-06-01', '2019-07-14']);
    expect(rainWindow('2020-08-14', 2026)).toEqual(['2026-06-01', '2026-08-13']);
    expect(rainWindow('2026-09-30', 2012)).toEqual(['2012-06-01', '2012-09-29']);
  });
  it('price month is the month before the reading date', () => {
    expect(priceMonth('2012-07-15')).toBe(6);
    expect(priceMonth('2020-08-14')).toBe(7);
    expect(priceMonth('2026-09-30')).toBe(8);
  });
  it('due tag is three days after the reading date', () => {
    expect(dueDate('2026-09-30')).toBe('Oct 3');
    expect(dueDate('2027-07-19')).toBe('Jul 22');
  });
});

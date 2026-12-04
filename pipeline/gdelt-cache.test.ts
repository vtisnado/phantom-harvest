import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEWS_QUERY } from './gdelt';
import { cacheText, cachedSeason, cachedWindow, emptyCache, parseCache, DEFAULT_CACHE_PATH } from './gdelt-cache';

describe('gdelt history cache file', () => {
  const committed = parseCache(JSON.parse(readFileSync(DEFAULT_CACHE_PATH, 'utf8')));

  it('holds the seeded 2019 and 2020 readings for the current query', () => {
    expect(cachedSeason(committed, NEWS_QUERY, 2019, '2019-07-15')).toMatchObject({ count: 135, median: 86, retrieved: '2026-12-03' });
    expect(cachedSeason(committed, NEWS_QUERY, 2019, '2019-07-15')!.links).toHaveLength(3);
    expect(cachedSeason(committed, NEWS_QUERY, 2020, '2020-08-14')).toMatchObject({ count: 1014, median: 105, retrieved: '2026-12-03' });
  });

  it('ignores entries for another query or another reading date', () => {
    expect(cachedSeason(committed, 'other query', 2019, '2019-07-15')).toBeUndefined();
    expect(cachedSeason(committed, NEWS_QUERY, 2019, '2019-07-16')).toBeUndefined();
    const c = emptyCache();
    c.windows['2017-09-16|2017-09-29'] = { query: 'old', from: '2017-09-16', to: '2017-09-29', count: 4, leftOutDays: 0, retrieved: '2026-12-03' };
    expect(cachedWindow(c, NEWS_QUERY, '2017-09-16', '2017-09-29')).toBeUndefined();
  });

  it('rejects a malformed file instead of dropping it', () => {
    expect(() => parseCache({})).toThrow(/seasons and windows/);
    const bad = JSON.parse(cacheText(committed));
    bad.seasons['2019'].median = 0;
    expect(() => parseCache(bad)).toThrow(/season 2019/);
    const badLink = JSON.parse(cacheText(committed));
    badLink.seasons['2019'].links = [{ title: 'x', url: 'javascript:alert(1)' }];
    expect(() => parseCache(badLink)).toThrow(/season 2019/);
  });

  it('writes stable text', () => {
    expect(cacheText(parseCache(JSON.parse(cacheText(committed))))).toBe(cacheText(committed));
  });
});

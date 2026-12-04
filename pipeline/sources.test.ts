import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { addDays, chicagoParts, eachDay, withYear } from './dates';
import { parseWeather, sumWindow, weatherUrl } from './open-meteo';
import {
  NASS_REASON_TEXT,
  nassDisplayUrl,
  parseNassRows,
  parseNassValue,
  priceParams,
  priceReading,
  yieldReading,
  fetchPrices,
  type NassResult,
} from './nass';
import {
  GdeltSession,
  median,
  missingDays,
  newsReading,
  newsWindow,
  parseArticles,
  parseVolume,
  windowCount,
} from './gdelt';
import { HttpClient, type HttpDeps } from './http';

describe('dates', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2020-03-01', -1)).toBe('2020-02-29');
  });
  it('lists every day', () => {
    expect(eachDay('2026-06-01', '2026-06-03')).toEqual(['2026-06-01', '2026-06-02', '2026-06-03']);
  });
  it('moves a date to another year', () => {
    expect(withYear('2026-07-15', 2012)).toBe('2012-07-15');
  });
  it('formats the Chicago run time', () => {
    // 2026-12-03 12:00 UTC is 6:00 AM in Chicago (CST)
    expect(chicagoParts(new Date('2026-12-03T12:00:00Z'))).toEqual({ date: '2026-12-03', label: 'Dec 3, 2026 · 6:00 AM' });
    // 2026-07-04 03:30 UTC is still July 3 in Chicago (CDT)
    expect(chicagoParts(new Date('2026-07-04T03:30:00Z')).date).toBe('2026-07-03');
  });
});

function weatherBody(days: number, lastNull = 0, unit = 'inch'): string {
  const time = eachDay('2026-06-01', addDays('2026-06-01', days - 1));
  const rain = time.map((_, i) => (i >= days - lastNull ? null : 0.1));
  const et = time.map(() => 0.2);
  return JSON.stringify({
    latitude: 42.07,
    longitude: -93.41,
    daily_units: { time: 'iso8601', precipitation_sum: unit, et0_fao_evapotranspiration: 'inch' },
    daily: { time, precipitation_sum: rain, et0_fao_evapotranspiration: et },
  });
}

describe('open-meteo', () => {
  it('builds the documented request', () => {
    const u = new URL(weatherUrl('2012-01-01', '2026-12-03'));
    expect(u.host).toBe('archive-api.open-meteo.com');
    expect(u.searchParams.get('precipitation_unit')).toBe('inch');
    expect(u.searchParams.get('timezone')).toBe('America/Chicago');
    expect(u.searchParams.get('daily')).toBe('precipitation_sum,et0_fao_evapotranspiration');
  });

  it('reads the grid point and the last day with data', () => {
    const w = parseWeather(weatherBody(10, 2));
    expect(w.grid).toEqual({ latitude: 42.07, longitude: -93.41 });
    expect(w.lastDay).toBe('2026-06-08');
  });

  it('fails when the unit is not inch', () => {
    expect(() => parseWeather(weatherBody(5, 0, 'mm'))).toThrow(/expected inch/);
  });

  it('fails on malformed data', () => {
    expect(() => parseWeather('{}')).toThrow();
    expect(() => parseWeather('nope')).toThrow(/not JSON/);
  });

  it('sums a window and rounds to 2 decimals', () => {
    const w = parseWeather(weatherBody(10));
    expect(sumWindow(w, 'rain', '2026-06-01', '2026-06-03')).toBe(0.3);
    expect(sumWindow(w, 'et', '2026-06-01', '2026-06-10')).toBe(2);
  });

  it('gives null for a window past the last day, never a partial sum', () => {
    const w = parseWeather(weatherBody(10, 3));
    expect(sumWindow(w, 'rain', '2026-06-01', '2026-06-07')).toBe(0.7);
    expect(sumWindow(w, 'rain', '2026-06-01', '2026-06-08')).toBeNull();
    expect(sumWindow(w, 'rain', '2026-05-30', '2026-06-03')).toBeNull();
  });
});

describe('nass value parser', () => {
  it('maps every suppression code to null', () => {
    for (const code of ['(D)', '(Z)', '(NA)', '(X)', '', '  ', '(d)']) expect(parseNassValue(code)).toBeNull();
  });
  it('keeps numbers with separators', () => {
    expect(parseNassValue('1,234.5')).toBe(1234.5);
    expect(parseNassValue('4.19')).toBe(4.19);
    expect(parseNassValue('204')).toBe(204);
    expect(parseNassValue(' 12,345,678 ')).toBe(12345678);
  });
  it('never returns NaN, for any input', () => {
    fc.assert(
      fc.property(fc.anything(), (x) => {
        const v = parseNassValue(x);
        expect(v === null || Number.isFinite(v)).toBe(true);
      }),
    );
    fc.assert(
      fc.property(fc.string(), (s) => {
        const v = parseNassValue(s);
        expect(v === null || Number.isFinite(v)).toBe(true);
      }),
    );
  });
  it('round-trips any number written with thousands separators', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 9_999_999 }), (n) => {
        expect(parseNassValue(n.toLocaleString('en-US'))).toBe(n);
      }),
    );
  });
});

describe('nass rows and readings', () => {
  const rows = parseNassRows(
    JSON.stringify({
      data: [
        { year: 2026, reference_period_desc: 'AUG', Value: '4.44' },
        { year: 2020, reference_period_desc: 'JUL', Value: '(D)' },
        { year: 2025, reference_period_desc: 'YEAR', Value: '204' },
      ],
    }),
  );
  const ok: NassResult = { ok: true, rows };

  it('gives a value, a suppressed reason, and a not-published reason', () => {
    expect(priceReading(ok, 2026, 8)).toEqual({ value: 4.44, reason: null });
    expect(priceReading(ok, 2020, 7)).toEqual({ value: null, reason: 'suppressed' });
    expect(priceReading(ok, 2026, 11)).toEqual({ value: null, reason: 'not-published' });
    expect(yieldReading(ok, 2025)).toEqual({ value: 204, reason: null });
    expect(yieldReading(ok, 2026)).toEqual({ value: null, reason: 'not-published' });
  });

  it('carries the failure reason', () => {
    const bad: NassResult = { ok: false, reason: 'unreachable', detail: 'x' };
    expect(priceReading(bad, 2026, 8).reason).toBe('unreachable');
    expect(Object.keys(NASS_REASON_TEXT)).toContain('not-published');
  });

  it('rejects a reply without a data list', () => {
    expect(() => parseNassRows('{"error":["bad request - invalid query"]}')).toThrow();
  });

  it('does not call the network without a key', async () => {
    let calls = 0;
    const deps: HttpDeps = { now: () => 0, sleep: async () => {}, fetch: async () => { calls++; return new Response('{}'); } };
    const res = await fetchPrices(new HttpClient(deps), 2012, 2026, '');
    expect(res).toMatchObject({ ok: false, reason: 'no-key' });
    expect(calls).toBe(0);
  });

  it('shows the query without the key', () => {
    const shown = nassDisplayUrl(priceParams(2012));
    expect(shown).toContain('key=REDACTED');
    expect(shown).toContain('PRICE+RECEIVED');
  });
});

function volume(from: string, to: string, value: (d: string) => number) {
  return {
    timeline: [{ series: 'Article Count', data: eachDay(from, to).map((d) => ({ date: `${d.replaceAll('-', '')}T000000Z`, value: value(d) })) }],
  };
}

describe('gdelt', () => {
  it('parses daily volume and sums windows', () => {
    const days = parseVolume(volume('2020-08-01', '2020-08-14', () => 2));
    expect(windowCount(days, '2020-08-01', '2020-08-14')).toBe(28);
    expect(windowCount(days, '2020-07-31', '2020-08-14')).toBeNull();
  });

  it('fails on repeated days', () => {
    const j = volume('2020-08-01', '2020-08-02', () => 1);
    j.timeline[0].data.push(j.timeline[0].data[0]);
    expect(() => parseVolume(j)).toThrow(/one value per day/);
  });

  it('uses the 14 days before the reading date', () => {
    expect(newsWindow('2026-07-15')).toEqual(['2026-07-01', '2026-07-14']);
  });

  it('computes the count and the median of the other years', () => {
    // 10 per day in every year, except 30 per day in 2020
    const days = parseVolume(volume('2017-01-01', '2026-12-31', (d) => (d.startsWith('2020') ? 30 : 10)));
    const r = newsReading(days, '2020-08-14', 2026, ['2017-01-01', '2026-12-31'])!;
    expect(r.count).toBe(14 * 30);
    expect(r.median).toBe(140);
    expect(r.yearsUsed).toBe(9);
  });

  it('skips years that are not fully covered', () => {
    const days = parseVolume(volume('2024-01-01', '2026-07-10', () => 5));
    const range = ['2024-01-01', '2026-07-10'] as const;
    const r = newsReading(days, '2026-07-15', 2026, range);
    expect(r).toBeNull(); // this season's own window runs past the data
    const r2 = newsReading(days, '2025-07-15', 2026, range)!;
    expect(r2.yearsUsed).toBe(1); // only 2024; 2026 stops on Jul 10
  });

  it('counts days GDELT left out as zero, lists the season\'s own, and counts the others', () => {
    // 10 per day, but 2020-08-05 (own window) and 2018-08-05 (another year) are left out
    const j = volume('2017-01-01', '2020-12-31', () => 10);
    j.timeline[0].data = j.timeline[0].data.filter((p) => p.date !== '20200805T000000Z' && p.date !== '20180805T000000Z');
    const days = parseVolume(j);
    const r = newsReading(days, '2020-08-14', 2020, ['2017-01-01', '2020-12-31'])!;
    expect(r.count).toBe(13 * 10);
    expect(r.gapDays).toEqual(['2020-08-05']);
    expect(r.otherGapDays).toBe(1);
    expect(r.median).toBe(140); // 2018: 13 days of 10, the other years 14 days of 10: median stays 140
    expect(missingDays(days, '2020-07-31', '2020-08-13')).toEqual(['2020-08-05']);
  });
  it('takes the median of an even count as the middle pair mean', () => {
    expect(median([1, 3])).toBe(2);
    expect(median([])).toBeNull();
    expect(median([5, 1, 9])).toBe(5);
  });

  it('keeps unique titles and valid links only', () => {
    const list = parseArticles({
      articles: [
        { title: 'Corn hit by hail', url: 'https://a.test/1', domain: 'a.test' },
        { title: 'corn hit by hail', url: 'https://b.test/1', domain: 'b.test' },
        { title: 'Other', url: 'javascript:alert(1)', domain: 'x' },
        { title: 'Third', url: 'https://c.test/3', domain: 'c.test' },
      ],
    });
    expect(list.map((a) => a.title)).toEqual(['Corn hit by hail', 'Third']);
    expect(parseArticles({})).toEqual([]);
  });

  it('falls back to HTTP after a TLS failure and remembers it', async () => {
    const seen: string[] = [];
    let t = 0;
    const deps: HttpDeps = {
      now: () => t,
      sleep: async (ms) => { t += ms; },
      fetch: async (url) => {
        seen.push(url.slice(0, 5));
        t += 10;
        if (url.startsWith('https')) throw Object.assign(new Error('fetch failed'), { cause: { code: 'ERR_SSL_WRONG_VERSION_NUMBER' } });
        return new Response('{"ok":1}');
      },
    };
    const session = new GdeltSession(new HttpClient(deps));
    await session.getJson({ query: 'x' });
    await session.getJson({ query: 'y' });
    expect(seen).toEqual(['https', 'http:', 'http:']);
    expect(session.scheme).toBe('http');
  });
});

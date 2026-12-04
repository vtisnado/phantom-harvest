// Tests on recorded real responses (pipeline/__fixtures__). No network.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HttpClient, THROTTLE_PREFIX, type HttpDeps } from './http';
import { parseWeather, sumWindow } from './open-meteo';
import { parseNassRows, priceReading, yieldReading } from './nass';
import { newsReading, parseArticles, parseVolume, fetchArticles, GdeltSession } from './gdelt';

interface Recorded {
  url: string;
  status: number;
  body: string;
}
const dir = new URL('./__fixtures__/', import.meta.url);
const load = (name: string): Recorded => JSON.parse(readFileSync(new URL(`${name}.json`, dir), 'utf8'));

describe('recorded responses', () => {
  it('Open-Meteo: summer 2020 parses, in inches, on the 42.07 / -93.41 grid point', () => {
    const w = parseWeather(load('open-meteo-2020-summer').body);
    expect(w.grid.latitude).toBeCloseTo(42.07, 1);
    expect(w.grid.longitude).toBeCloseTo(-93.41, 1);
    expect(w.lastDay).toBe('2020-08-31');
    const june = sumWindow(w, 'rain', '2020-06-01', '2020-06-30');
    expect(june).not.toBeNull();
    expect(june!).toBeGreaterThan(0);
    expect(sumWindow(w, 'rain', '2020-06-01', '2020-09-01')).toBeNull();
  });

  it('NASS: price rows carry values and the 2020 July price is 3.14', () => {
    const rows = parseNassRows(load('nass-price-2019-2020').body);
    expect(rows.length).toBeGreaterThan(20);
    const result = { ok: true as const, rows };
    expect(priceReading(result, 2020, 7)).toEqual({ value: 3.14, reason: null });
    expect(priceReading(result, 2026, 7)).toEqual({ value: 4.26, reason: null });
    expect(priceReading(result, 2026, 11)).toEqual({ value: null, reason: 'not-published' });
  });

  it('NASS: Story County yield for 2012 and 2020, and 2026 not published', () => {
    const result = { ok: true as const, rows: parseNassRows(load('nass-yield-2012-2026').body) };
    expect(yieldReading(result, 2012).value).toBe(157.6);
    expect(yieldReading(result, 2020).value).toBe(148.4);
    expect(yieldReading(result, 2026)).toEqual({ value: null, reason: 'not-published' });
  });

  it('NASS: no key gives 401', () => {
    const r = load('nass-no-key');
    expect(r.status).toBe(401);
    expect(r.body).toContain('unauthorized');
  });

  it('GDELT: daily volume shows the derecho jump', () => {
    const days = parseVolume(JSON.parse(load('gdelt-volume-2020-summer').body));
    expect(days.get('2020-08-11')).toBeGreaterThan(200);
    // No other year in this fixture, so there is a count but no usual level.
    expect(newsReading(days, '2020-08-14', 2020, ['2020-07-01', '2020-08-14'])).toMatchObject({ median: null, yearsUsed: 0, gapDays: [] });
  });

  it('GDELT: artlist returns up to 250 unique-titled articles', async () => {
    const rec = load('gdelt-artlist-2020-derecho');
    const list = parseArticles(JSON.parse(rec.body));
    expect(list.length).toBeGreaterThan(50);
    expect(new Set(list.map((a) => a.title.toLowerCase())).size).toBe(list.length);

    const deps: HttpDeps = { now: () => 0, sleep: async () => {}, fetch: async () => new Response(rec.body) };
    const res = await fetchArticles(new GdeltSession(new HttpClient(deps, {})), 'q', '2020-07-31', '2020-08-14');
    expect(res.links).toHaveLength(3);
    expect(new Set(res.links.map((l) => new URL(l.url).hostname)).size).toBe(3);
    expect(res.capped).toBe(true);
  });

  it('GDELT: the throttle text and the pre-2017 refusal are recognised', () => {
    expect(load('gdelt-throttled').body.startsWith(THROTTLE_PREFIX)).toBe(true);
    expect(load('gdelt-before-2017').body.trim()).toBe('Invalid query start date.');
  });

  it('no fixture holds a key value', () => {
    for (const f of readdirSync(dir)) {
      const text = readFileSync(new URL(f, dir), 'utf8');
      for (const m of text.matchAll(/key=([^&"\s]*)/g)) expect(m[1]).toBe('REDACTED');
    }
  });
});

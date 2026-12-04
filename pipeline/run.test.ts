import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parseReportFile, parseSourcesFile } from '../src/lib/parse-report';
import { addDays, eachDay } from './dates';
import { HttpClient, THROTTLE_PREFIX, type HttpDeps } from './http';
import { runPipeline } from './run';
import { LIVE_FILES, prepare, writeLive, type Outputs } from './write';

const FAKE_KEY = 'FAKEKEY-abc123XYZ789';
const RUN = new Date('2026-12-03T12:00:00Z');

interface Modes {
  weather: 'ok' | 'fail' | 'badunit';
  nass: 'ok' | 'fail' | 'suppressed';
  volume: 'ok' | 'fail';
  artlist: 'ok' | 'fail';
  /** Days GDELT leaves out of the volume series in the current window: none, or one day (Sep 20, 2026). */
  gap?: 'none' | 'zero' | 'article';
}
const ALL_OK: Modes = { weather: 'ok', nass: 'ok', volume: 'ok', artlist: 'ok' };

function weatherReply(modes: Modes, url: URL): Response {
  if (modes.weather === 'fail') return new Response('down', { status: 503 });
  const time = eachDay('2012-01-01', url.searchParams.get('end_date')!);
  const rain = time.map((_, i) => ((i * 7) % 13) / 20);
  return new Response(
    JSON.stringify({
      latitude: 42.07,
      longitude: -93.41,
      daily_units: { precipitation_sum: modes.weather === 'badunit' ? 'mm' : 'inch', et0_fao_evapotranspiration: 'inch' },
      daily: { time, precipitation_sum: rain, et0_fao_evapotranspiration: time.map(() => 0.15) },
    }),
  );
}

function nassReply(modes: Modes, url: URL): Response {
  if (modes.nass === 'fail') return new Response('{"error":["unauthorized"]}', { status: 401 });
  const price = url.searchParams.get('freq_desc') === 'MONTHLY';
  const rows: unknown[] = [];
  for (let y = 2012; y <= 2026; y++) {
    if (price) {
      for (const m of ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT']) {
        rows.push({ year: y, reference_period_desc: m, Value: modes.nass === 'suppressed' ? '(D)' : String(3 + (y % 5) / 2) });
      }
    } else if (y < 2026) {
      rows.push({ year: y, reference_period_desc: 'YEAR', Value: modes.nass === 'suppressed' ? '(NA)' : '1,200'.replace('1,200', String(150 + y - 2000)) });
    }
  }
  return new Response(JSON.stringify({ data: rows }));
}

function gdeltReply(modes: Modes, url: URL): Response {
  const mode = url.searchParams.get('mode');
  if (mode === 'timelinevolraw') {
    if (modes.volume === 'fail') return new Response(`${THROTTLE_PREFIX} to one every 5 seconds`, { status: 429 });
    const day = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    const days = eachDay(day(url.searchParams.get('startdatetime')!), day(url.searchParams.get('enddatetime')!)).filter(
      (d) => !(modes.gap && modes.gap !== 'none' && d === '2026-09-20'),
    );
    return new Response(
      JSON.stringify({ timeline: [{ series: 'Article Count', data: days.map((d, i) => ({ date: `${d.replaceAll('-', '')}T000000Z`, value: 3 + (i % 5) })) }] }),
    );
  }
  if (modes.artlist === 'fail') return new Response('oops', { status: 500 });
  // A one-day search: nothing found when the gap day is a true zero.
  if (modes.gap === 'zero' && url.searchParams.get('startdatetime')!.slice(0, 8) === url.searchParams.get('enddatetime')!.slice(0, 8)) {
    return new Response('{}');
  }
  return new Response(
    JSON.stringify({
      articles: [1, 2, 3, 4].map((n) => ({ title: `Story ${n} ${url.searchParams.get('startdatetime')}`, url: `https://news${n}.test/a`, domain: `news${n}.test` })),
    }),
  );
}

function fakeHttp(modes: Modes): HttpClient {
  let t = 0;
  const deps: HttpDeps = {
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
    fetch: async (raw) => {
      t += 100;
      const url = new URL(raw);
      if (url.host === 'archive-api.open-meteo.com') return weatherReply(modes, url);
      if (url.host === 'quickstats.nass.usda.gov') return nassReply(modes, url);
      if (url.host === 'api.gdeltproject.org') return gdeltReply(modes, url);
      return new Response('?', { status: 404 });
    },
  };
  return new HttpClient(deps);
}

const dirs: string[] = [];
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'ph-live-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const run = (modes: Modes, outDir: string) => runPipeline({ http: fakeHttp(modes), now: RUN, outDir, nassKey: FAKE_KEY });

describe('runPipeline', () => {
  it('writes three files that pass both parsers when every source works', async () => {
    const dir = tmp();
    const { outputs } = await run(ALL_OK, dir);
    expect(readdirSync(dir).sort()).toEqual([...LIVE_FILES].sort());
    parseReportFile(JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')));
    parseSourcesFile(JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8')));
    const years = outputs.report.seasons.map((s) => s.year);
    expect(years).toEqual([2012, 2016, 2019, 2020, 2026]);
    expect(outputs.report.updatedLabel).toBe('Dec 3, 2026 · 6:00 AM');
    expect(outputs.report.generatedAt).toBe('2026-12-03T12:00:00.000Z');
    // News: none before 2017, present from 2019, with links.
    const bySeason = Object.fromEntries(outputs.report.seasons.map((s) => [s.year, s]));
    expect(bySeason[2012].news).toBeNull();
    expect(bySeason[2016].news).toBeNull();
    expect(bySeason[2019].news).not.toBeNull();
    expect(bySeason[2026].observations[3].links?.length).toBeGreaterThan(0);
    // Top-level history is the current season's.
    expect(outputs.report.history).toEqual(bySeason[2026].history);
    expect(outputs.sources.sources.map((s) => s.status)).toEqual(['retrieved', 'retrieved', 'retrieved']);
    // 2026 yield is not published in this fake NASS.
    expect(outputs.report.history.yield.at(-1)).toBeNull();
  });

  it('writes nothing and rejects when weather fails', async () => {
    const dir = tmp();
    await expect(run({ ...ALL_OK, weather: 'fail' }, dir)).rejects.toThrow(/Weather failed/);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('writes nothing when the weather unit is not inch', async () => {
    const dir = tmp();
    await expect(run({ ...ALL_OK, weather: 'badunit' }, dir)).rejects.toThrow(/inch/);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('keeps going without NASS: price and yield are null and the source is unavailable', async () => {
    const { outputs } = await run({ ...ALL_OK, nass: 'fail' }, tmp());
    expect(outputs.sources.sources[1].status).toBe('unavailable');
    expect(outputs.report.history.price.every((v) => v === null)).toBe(true);
    expect(outputs.report.history.yield.every((v) => v === null)).toBe(true);
    const market = outputs.report.seasons[0].observations[2];
    expect(market.headline).toBe('Corn price is not available');
    expect(market.detail).toContain('we could not reach USDA NASS');
  });

  it('shows suppressed NASS values as not available, never as zero', async () => {
    const { outputs } = await run({ ...ALL_OK, nass: 'suppressed' }, tmp());
    expect(outputs.report.history.price.every((v) => v === null)).toBe(true);
    expect(outputs.report.seasons[0].observations[2].detail).toContain('USDA NASS hides this value');
  });

  it('scores on weather alone and says so when GDELT fails', async () => {
    const { outputs } = await run({ ...ALL_OK, volume: 'fail', artlist: 'fail' }, tmp());
    expect(outputs.sources.sources[2].status).toBe('unavailable');
    for (const s of outputs.report.seasons) {
      expect(s.news).toBeNull();
      expect(s.risk.score).toBe(s.soil.gauge);
    }
    expect(outputs.report.seasons[2].observations[3].headline).toBe('News was unavailable for this run');
    expect(outputs.report.seasons[0].observations[3].headline).toBe('No news archive for 2012');
  });

  it('falls back to article counts when the volume request is refused', async () => {
    const { outputs } = await run({ ...ALL_OK, volume: 'fail' }, tmp());
    expect(outputs.sources.sources[2].status).toBe('retrieved');
    expect(outputs.report.seasons[4].news).not.toBeNull();
    expect(outputs.runLog.notes.join(' ')).toContain('Falling back to one article search per window');
  });

  it('keeps the news score and notes missing links when only article links fail', async () => {
    const { outputs } = await run({ ...ALL_OK, artlist: 'fail' }, tmp());
    expect(outputs.report.seasons[4].news).not.toBeNull();
    expect(outputs.report.seasons[4].observations[3].links).toBeUndefined();
    expect(outputs.report.seasons[4].observations[3].detail).toContain('Article links were not available');
  });

  it('logs each request without the key', async () => {
    const { outputs } = await run(ALL_OK, tmp());
    expect(outputs.runLog.requests.length).toBeGreaterThan(4);
    for (const r of outputs.runLog.requests) {
      expect(r.url).not.toContain(FAKE_KEY);
      expect(r).toHaveProperty('status');
      expect(r).toHaveProperty('durationMs');
      expect(r).toHaveProperty('failure');
    }
  });

  it('counts a left-out day as zero when a one-day article search finds nothing, and says so', async () => {
    const { outputs } = await run({ ...ALL_OK, gap: 'zero' }, tmp());
    const now = outputs.report.seasons.at(-1)!;
    expect(now.news).not.toBeNull();
    expect(now.observations[3].detail).toContain('1 day in this window had no matching articles.');
    expect(outputs.runLog.newsChecks).toMatchObject({ season: 2026, leftOutDays: ['2026-09-20'], result: 'passed' });
    expect(outputs.runLog.notes.join(' ')).toContain('found nothing for any of the 1 left-out day (2026-09-20), so they count as zero');
  });

  it('gives no news reading when a left-out day has articles', async () => {
    const { outputs } = await run({ ...ALL_OK, gap: 'article' }, tmp());
    const now = outputs.report.seasons.at(-1)!;
    expect(now.news).toBeNull();
    expect(now.risk.score).toBe(now.soil.gauge);
    expect(now.observations[3].headline).toBe('News could not be confirmed for this window');
    expect(outputs.runLog.newsChecks?.result).toBe('article-found');
    expect(now.risk.text).toContain("GDELT's daily counts were incomplete");
    expect(outputs.sources.sources[2].status).toBe('retrieved');
    // earlier seasons are not affected
    expect(outputs.report.seasons[2].news).not.toBeNull();
  });

  it('gives no news reading when the one-day check fails', async () => {
    const { outputs } = await run({ ...ALL_OK, gap: 'zero', artlist: 'fail' }, tmp());
    const now = outputs.report.seasons.at(-1)!;
    expect(now.news).toBeNull();
    expect(outputs.runLog.newsChecks?.result).toBe('rate-limited');
    expect(now.risk.text).toContain('GDELT rate-limited our news checks for this window, so this season has no news signal.');
    expect(now.observations[3].detail).toBe(
      'GDELT left 1 day out of its daily counts and rate-limited our checks of that day, so this season uses weather only.',
    );
  });

  it('asks GDELT about the current season first: its window, the one-day checks, its links, then the long series', async () => {
    const { outputs } = await run({ ...ALL_OK, gap: 'zero' }, tmp());
    const gdelt = outputs.runLog.requests.filter((r) => r.url.includes('gdeltproject')).map((r) => new URL(r.url).searchParams);
    const label = (p: URLSearchParams) => `${p.get('mode')} ${p.get('startdatetime')!.slice(0, 8)}-${p.get('enddatetime')!.slice(0, 8)}`;
    expect(gdelt.slice(0, 4).map(label)).toEqual([
      'timelinevolraw 20260916-20260929',
      'artlist 20260920-20260920',
      'artlist 20260916-20260929',
      'timelinevolraw 20170101-20260929',
    ]);
  });

  it('a run after Sep 30 gives the final reading and no past due dates', async () => {
    const { outputs } = await run(ALL_OK, tmp());
    const now = outputs.report.seasons.at(-1)!;
    expect(now.risk.text.endsWith('The growing season closed on Sep 30, so this is its final reading.')).toBe(true);
    expect(now.risk.pill.endsWith('· final reading')).toBe(true);
    expect(outputs.report.actions.every((a) => !a.due.startsWith('By '))).toBe(true);
  });

  it('a run in July keeps the weekly wording and dates', async () => {
    const { outputs } = await runPipeline({ http: fakeHttp(ALL_OK), now: new Date('2026-07-20T15:00:00Z'), outDir: tmp(), nassKey: FAKE_KEY });
    const now = outputs.report.seasons.at(-1)!;
    expect(now.asOf).toBe('Jul 20, 2026');
    expect(now.risk.text).not.toContain('final reading');
    expect(now.risk.pill).not.toContain('final reading');
    const dated = outputs.report.actions.filter((a) => a.due.startsWith('By '));
    for (const a of dated) expect(a.due).toBe('By Jul 23');
  });

  it('for any mix of source results, writes parseable files or nothing, and never the key', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('ok', 'fail', 'badunit') as fc.Arbitrary<Modes['weather']>,
        fc.constantFrom('ok', 'fail', 'suppressed') as fc.Arbitrary<Modes['nass']>,
        fc.constantFrom('ok', 'fail') as fc.Arbitrary<Modes['volume']>,
        fc.constantFrom('ok', 'fail') as fc.Arbitrary<Modes['artlist']>,
        async (weather, nass, volume, artlist) => {
          const dir = tmp();
          let wrote = true;
          try {
            await run({ weather, nass, volume, artlist }, dir);
          } catch {
            wrote = false;
          }
          if (!wrote) {
            expect(readdirSync(dir)).toEqual([]);
            expect(weather).not.toBe('ok');
            return;
          }
          for (const name of LIVE_FILES) {
            const text = readFileSync(join(dir, name), 'utf8');
            expect(text).not.toContain(FAKE_KEY);
            JSON.parse(text);
          }
          parseReportFile(JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')));
          parseSourcesFile(JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8')));
        },
      ),
      { numRuns: 24 },
    );
  });
});

describe('writeLive', () => {
  async function good(): Promise<Outputs> {
    return (await run(ALL_OK, tmp())).outputs;
  }

  it('refuses an invalid report and leaves the folder untouched', async () => {
    const out = await good();
    out.report.seasons[0].risk.zone = out.report.seasons[0].risk.zone === 'low' ? 'high' : 'low';
    const dir = tmp();
    expect(() => writeLive(dir, out)).toThrow();
    expect(readdirSync(dir)).toEqual([]);
  });

  it('refuses output that holds the key', async () => {
    const out = await good();
    out.report._note = `oops ${FAKE_KEY}`;
    const dir = tmp();
    expect(() => writeLive(dir, out, [FAKE_KEY])).toThrow(/API key/);
    expect(existsSync(join(dir, 'report.json'))).toBe(false);
  });

  it('removes the key from the run log text', async () => {
    const out = await good();
    out.runLog.notes.push(`leak ${FAKE_KEY}`);
    expect(prepare(out, [FAKE_KEY])['run-log.json']).not.toContain(FAKE_KEY);
  });

  it('leaves no temp files after a good write', async () => {
    const out = await good();
    const dir = tmp();
    writeLive(dir, out);
    expect(readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });
});

describe('dates used by the fake', () => {
  it('addDays is available', () => {
    expect(addDays('2026-01-01', 1)).toBe('2026-01-02');
  });
});

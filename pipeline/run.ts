// The pipeline. `npm run pipeline` fetches the three sources, applies the fusion rules and writes
// src/data/live/{report,sources,run-log}.json. Weather failure or invalid output exits non-zero and writes nothing.
import { fileURLToPath } from 'node:url';
import type { History, ReportFile, SourcesFile } from '../src/data/report-types';
import { chicagoParts } from './dates';
import {
  FusionError,
  asOfLabel,
  buildActions,
  buildSeason,
  pricePercentFor,
  type NewsInput,
  type SeasonInputs,
} from './fusion';
import {
  GdeltSession,
  GDELT_FIRST_DAY,
  NEWS_QUERY,
  fetchArticles,
  fetchVolume,
  inArchive,
  newsReading,
  newsReadingWith,
  newsWindow,
  newsWindowsFor,
  volumeParams,
  type ArticleLink,
  type NewsReading,
} from './gdelt';
import { HttpClient } from './http';
import {
  fetchPrices,
  fetchYields,
  nassDisplayUrl,
  priceParams,
  priceReading,
  yieldParams,
  yieldReading,
  type NassResult,
} from './nass';
import { fetchWeather, sumWindow, weatherUrl, type Weather } from './open-meteo';
import { redact } from './redact';
import { buildSeasons, historyYears, priceMonth, rainWindow, HISTORY_START, type SeasonSpec } from './seasons';
import { writeLive, type Outputs, type RunLog } from './write';

export interface RunOptions {
  http: HttpClient;
  /** The moment of the run. */
  now: Date;
  /** Where the live files go. */
  outDir: string;
  /** The GDELT query. Defaults to NEWS_QUERY. */
  newsQuery?: string;
  /** NASS key. Defaults to the environment. */
  nassKey?: string;
  /** Called with progress lines (never with a key). */
  log?: (line: string) => void;
}

const SUBDIR = new URL('../src/data/live/', import.meta.url);
export const DEFAULT_OUT_DIR = fileURLToPath(SUBDIR);

const endpointOf = (url: string): string => url.replace(/^https?:\/\//, '').replace('key=REDACTED&', '');

/** Fetches news counts. One volume request, or one artlist per window if the volume request is refused. */
async function loadNewsCounts(
  session: GdeltSession,
  query: string,
  seasons: SeasonSpec[],
  lastYear: number,
  notes: string[],
  log: (l: string) => void,
): Promise<Map<number, NewsReading | null> | 'failed'> {
  const withNews = seasons.filter((s) => inArchive(newsWindow(s.asOf)[0]));
  const result = new Map<number, NewsReading | null>();
  if (withNews.length === 0) return result;
  const lastTo = withNews.reduce((m, s) => (newsWindow(s.asOf)[1] > m ? newsWindow(s.asOf)[1] : m), GDELT_FIRST_DAY);
  try {
    log(`GDELT: daily volume ${GDELT_FIRST_DAY} to ${lastTo}`);
    const days = await fetchVolume(session, query, GDELT_FIRST_DAY, lastTo);
    for (const s of withNews) {
      const reading = newsReading(days, s.asOf, lastYear, [GDELT_FIRST_DAY, lastTo]);
      result.set(s.year, reading);
      if (reading && reading.otherGapDays > 0) {
        notes.push(
          `Usual news level for ${s.year}: ${reading.otherGapDays} days that GDELT left out of its daily series, inside the other-year windows, count as zero articles. They were not checked one by one.`,
        );
      }
    }
    return result;
  } catch (err) {
    notes.push(`GDELT volume request failed (${redact(err instanceof Error ? err.message : 'error')}). Falling back to one article search per window.`);
  }
  // Fallback: unique titles per window, one request each. Capped at 250 per window.
  try {
    const counts = new Map<string, number | null>();
    for (const s of withNews) {
      for (const [from, to] of newsWindowsFor(s.asOf, lastYear)) {
        const k = `${from}|${to}`;
        if (counts.has(k) || to > lastTo) continue;
        log(`GDELT: article search ${from} to ${to}`);
        const r = await fetchArticles(session, query, from, to);
        counts.set(k, r.unique);
        if (r.capped) notes.push(`GDELT article search ${from} to ${to} hit the 250 record cap, so that count is a lower bound.`);
      }
    }
    for (const s of withNews) result.set(s.year, newsReadingWith((f, t) => counts.get(`${f}|${t}`) ?? null, s.asOf, lastYear));
    return result;
  } catch (err) {
    notes.push(`GDELT article search failed (${redact(err instanceof Error ? err.message : 'error')}). News is unavailable for this run.`);
    return 'failed';
  }
}

/** Runs the pipeline and returns what it wrote. Throws on weather failure or invalid output. */
export async function runPipeline(opts: RunOptions): Promise<{ files: string[]; outputs: Outputs }> {
  const { http, now, outDir } = opts;
  const log = opts.log ?? (() => {});
  const nassKey = opts.nassKey ?? process.env.NASS_API_KEY;
  const newsQuery = opts.newsQuery ?? NEWS_QUERY;
  const started = Date.now();
  const notes: string[] = [];
  const run = chicagoParts(now);
  const retrieved = asOfLabel(run.date);

  // 1. Weather. Without it nothing can be scored.
  log(`Open-Meteo: daily weather ${HISTORY_START}-01-01 to ${run.date}`);
  let weather: Weather;
  try {
    weather = await fetchWeather(http, `${HISTORY_START}-01-01`, run.date);
  } catch (err) {
    throw new Error(`Weather failed, so no report was written: ${redact(err instanceof Error ? err.message : 'error')}`);
  }

  const seasons = buildSeasons(run.date, weather.lastDay);
  const lastYear = seasons[seasons.length - 1].year;
  const years = historyYears(lastYear);

  // 2. Market. A failure here leaves price and yield empty. The score still runs.
  log('NASS: Iowa price and Story County yield');
  const prices: NassResult = await fetchPrices(http, HISTORY_START, lastYear, nassKey);
  const yields: NassResult = await fetchYields(http, HISTORY_START, lastYear, nassKey);
  const marketOk = prices.ok && yields.ok;
  for (const r of [prices, yields]) if (!r.ok) notes.push(`NASS failed: ${redact(r.detail)}.`);

  // 3. News counts, then article links per season.
  const session = new GdeltSession(http);
  const counts = await loadNewsCounts(session, newsQuery, seasons, lastYear, notes, log);
  const newsOk = counts !== 'failed';
  const links = new Map<number, ArticleLink[] | null>();
  const newsFor = async (s: SeasonSpec): Promise<NewsInput> => {
    const [from, to] = newsWindow(s.asOf);
    if (!inArchive(from)) return { state: 'before-2017' };
    if (counts === 'failed') return { state: 'failed' };
    const reading = counts.get(s.year);
    if (!reading || reading.median === null) return { state: 'no-baseline' };
    // Days GDELT left out of this season's own window count as zero only if a one-day article search finds nothing.
    if (reading.gapDays.length > 0) {
      const list = reading.gapDays.join(', ');
      try {
        for (const day of reading.gapDays) {
          log(`GDELT: checking left-out day ${day}`);
          const found = (await fetchArticles(session, newsQuery, day, day)).unique;
          if (found > 0) {
            notes.push(`${s.year}: GDELT left ${day} out of its daily counts, but an article search found ${found} articles that day. The news reading for ${s.year} was not used.`);
            return { state: 'incomplete', gapDays: reading.gapDays.length };
          }
        }
        notes.push(`${s.year}: GDELT left out ${reading.gapDays.length} days of the news window (${list}). A one-day article search found nothing for each, so they count as zero.`);
      } catch (err) {
        notes.push(`${s.year}: could not check the days GDELT left out (${list}): ${redact(err instanceof Error ? err.message : 'error')}. The news reading for ${s.year} was not used.`);
        return { state: 'incomplete', gapDays: reading.gapDays.length };
      }
    }
    try {
      log(`GDELT: articles ${from} to ${to}`);
      links.set(s.year, (await fetchArticles(session, newsQuery, from, to)).links);
    } catch (err) {
      links.set(s.year, null);
      notes.push(`Article links for ${s.year} were not available: ${redact(err instanceof Error ? err.message : 'error')}.`);
    }
    return {
      state: 'ok',
      count: reading.count,
      median: reading.median,
      yearsUsed: reading.yearsUsed,
      from,
      to,
      gapDays: reading.gapDays.length,
      links: links.get(s.year) ?? null,
    };
  };

  // 4. One report per season, each with its own history on the same calendar dates.
  const reports = [];
  let currentHistory: History | undefined;
  let currentPricePercent: number | null = null;
  for (const spec of seasons) {
    const month = priceMonth(spec.asOf);
    const history: History = {
      years,
      rain: years.map((y) => sumWindow(weather, 'rain', ...rainWindow(spec.asOf, y))),
      price: years.map((y) => priceReading(prices, y, month).value),
      yield: years.map((y) => yieldReading(yields, y).value),
    };
    const price = priceReading(prices, spec.year, month);
    const inputs: SeasonInputs = {
      spec,
      history,
      price,
      yield: yieldReading(yields, spec.year),
      et: sumWindow(weather, 'et', ...rainWindow(spec.asOf, spec.year)),
      news: await newsFor(spec),
      retrieved,
      lastYear,
      newsQuery,
    };
    reports.push(buildSeason(inputs));
    if (spec.tone === 'now') {
      currentHistory = history;
      currentPricePercent = pricePercentFor(history, spec.year, price.value);
    }
  }
  const current = reports.find((r) => r.tone === 'now');
  if (!current || !currentHistory) throw new FusionError('No current season was built.');

  const report: ReportFile = {
    _note: `Real data from Open-Meteo, USDA NASS and GDELT, built by the data pipeline on ${retrieved}. Every number is in sources.json and run-log.json.`,
    updatedLabel: run.label,
    generatedAt: now.toISOString(),
    seasons: reports,
    history: currentHistory,
    actions: buildActions({ asOf: seasons[seasons.length - 1].asOf, season: current, pricePercent: currentPricePercent }),
  };

  const newsTo = newsWindow(seasons[seasons.length - 1].asOf)[1];
  const sources: SourcesFile = {
    _note: `Source statuses for the run on ${retrieved}. Endpoints are the real queries, without the API key.`,
    sources: [
      {
        id: 'weather',
        name: 'Open-Meteo Historical Weather',
        provides: `Daily rainfall and evapotranspiration for Story County, ${HISTORY_START} to ${lastYear}.`,
        endpoint: endpointOf(weatherUrl(`${HISTORY_START}-01-01`, run.date)),
        status: 'retrieved',
      },
      {
        id: 'market',
        name: 'USDA NASS QuickStats',
        provides: 'Corn price received (Iowa) and corn yield per acre (Story County).',
        endpoint: `${endpointOf(nassDisplayUrl(priceParams(HISTORY_START)))} and ${endpointOf(nassDisplayUrl(yieldParams(HISTORY_START)))}`,
        status: marketOk ? 'retrieved' : 'unavailable',
      },
      {
        id: 'news',
        name: 'GDELT news index',
        provides: 'News about corn pests, storms and drought in Iowa, counted by day.',
        endpoint: endpointOf(session.displayUrl(volumeParams(newsQuery, GDELT_FIRST_DAY, newsTo))),
        status: newsOk ? 'retrieved' : 'unavailable',
      },
    ],
  };

  const runLog: RunLog = {
    generatedAt: now.toISOString(),
    runDate: run.date,
    durationMs: Date.now() - started,
    sources: { weather: 'retrieved', market: marketOk ? 'retrieved' : 'unavailable', news: newsOk ? 'retrieved' : 'unavailable' },
    notes: [`GDELT scheme used: ${session.scheme}.`, `Weather grid point: ${weather.grid.latitude}, ${weather.grid.longitude}. Last archive day: ${weather.lastDay}.`, ...notes],
    requests: http.log,
  };

  const outputs: Outputs = { report, sources, runLog };
  const files = writeLive(outDir, outputs, nassKey ? [nassKey] : []);
  return { files, outputs };
}

// Command line entry. Skipped when the file is imported by tests.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const http = new HttpClient();
  runPipeline({ http, now: new Date(), outDir: DEFAULT_OUT_DIR, log: (l) => process.stderr.write(`${redact(l)}\n`) })
    .then(({ files }) => {
      process.stdout.write(`Wrote ${files.length} files in src/data/live/\n`);
    })
    .catch((err: unknown) => {
      process.stderr.write(`${redact(err instanceof Error ? err.message : 'The pipeline failed.')}\n`);
      process.exit(1);
    });
}

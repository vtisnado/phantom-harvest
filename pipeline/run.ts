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
  type SeasonInputs,
} from './fusion';
import { GdeltSession, GDELT_FIRST_DAY, NEWS_QUERY, newsWindow, volumeParams } from './gdelt';
import { DEFAULT_CACHE_PATH, cacheText, emptyCache, loadCache } from './gdelt-cache';
import { loadNews } from './news';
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
import { buildSeasons, historyYears, isClosed, priceMonth, rainWindow, seasonEnd, HISTORY_START } from './seasons';
import { writeLive, type Outputs, type RunLog } from './write';

export interface RunOptions {
  http: HttpClient;
  /** The moment of the run. */
  now: Date;
  /** Where the live files go. */
  outDir: string;
  /** The GDELT query. Defaults to NEWS_QUERY. */
  newsQuery?: string;
  /** GDELT history cache file. Without it the run starts from an empty cache and saves nothing. */
  cachePath?: string;
  /** NASS key. Defaults to the environment. */
  nassKey?: string;
  /** Called with progress lines (never with a key). */
  log?: (line: string) => void;
}

const SUBDIR = new URL('../src/data/live/', import.meta.url);
export const DEFAULT_OUT_DIR = fileURLToPath(SUBDIR);

const endpointOf = (url: string): string => url.replace(/^https?:\/\//, '').replace('key=REDACTED&', '');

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

  // 3. News (pipeline/news.ts): the current season first, past periods from the cache,
  //    GDELT only for what is missing.
  const session = new GdeltSession(http);
  const current = seasons[seasons.length - 1];
  const cache = opts.cachePath ? loadCache(opts.cachePath) : emptyCache();
  const news = await loadNews({ session, query: newsQuery, seasons, lastYear, runDate: run.date, cache, notes, log });
  const newsOk = news.status === 'retrieved';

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
      news: news.inputs.get(spec.year) ?? { state: 'failed' },
      retrieved,
      lastYear,
      newsQuery,
      ...(spec.tone === 'now' && isClosed(run.date, spec.year) ? { closedOn: seasonEnd(spec.year) } : {}),
    };
    reports.push(buildSeason(inputs));
    if (spec.tone === 'now') {
      currentHistory = history;
      currentPricePercent = pricePercentFor(history, spec.year, price.value);
    }
  }
  const currentReport = reports.find((r) => r.tone === 'now');
  if (!currentReport || !currentHistory) throw new FusionError('No current season was built.');

  const report: ReportFile = {
    _note: `Real data from Open-Meteo, USDA NASS and GDELT, built by the data pipeline on ${retrieved}. Every number is in sources.json and run-log.json.`,
    updatedLabel: run.label,
    generatedAt: now.toISOString(),
    seasons: reports,
    history: currentHistory,
    actions: buildActions({
      asOf: current.asOf,
      season: currentReport,
      pricePercent: currentPricePercent,
      runDate: run.date,
      closed: isClosed(run.date, current.year),
    }),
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
        ...(news.sourceDetail ? { detail: news.sourceDetail } : {}),
      },
    ],
  };

  const runLog: RunLog = {
    generatedAt: now.toISOString(),
    runDate: run.date,
    durationMs: Date.now() - started,
    sources: { weather: 'retrieved', market: marketOk ? 'retrieved' : 'unavailable', news: newsOk ? 'retrieved' : 'unavailable' },
    ...(news.check ? { newsChecks: news.check } : {}),
    newsCache: news.cacheLog,
    notes: [`GDELT scheme used: ${session.scheme}.`, `Weather grid point: ${weather.grid.latitude}, ${weather.grid.longitude}. Last archive day: ${weather.lastDay}.`, ...notes],
    requests: http.log,
  };

  const outputs: Outputs = { report, sources, runLog };
  // The cache is written with the live files, only when it changed, and only if everything passes.
  const extra =
    opts.cachePath && cacheText(news.cache) !== cacheText(cache) ? [{ path: opts.cachePath, text: cacheText(news.cache) }] : [];
  const files = writeLive(outDir, outputs, nassKey ? [nassKey] : [], extra);
  return { files, outputs };
}

// Command line entry. Skipped when the file is imported by tests.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const http = new HttpClient();
  runPipeline({
    http,
    now: new Date(),
    outDir: DEFAULT_OUT_DIR,
    cachePath: DEFAULT_CACHE_PATH,
    log: (l) => process.stderr.write(`${redact(l)}\n`),
  })
    .then(({ files }) => {
      process.stdout.write(`Wrote ${files.length} files: ${files.map((f) => f.replace(/^.*?(src|pipeline)\//, '$1/')).join(', ')}\n`);
    })
    .catch((err: unknown) => {
      process.stderr.write(`${redact(err instanceof Error ? err.message : 'The pipeline failed.')}\n`);
      process.exit(1);
    });
}

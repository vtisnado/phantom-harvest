// The GDELT step of a run. Order, while the rate limit is still fresh:
//   1. the current season's window, a one-day article search for each day GDELT left out, its links;
//   2. the long daily series, only if a past season or a window for the current usual level is not cached;
//   3. links for past seasons that have none yet.
// Past periods come from pipeline/cache/gdelt-history.json (see gdelt-cache.ts). Only complete,
// successful responses enter the cache; a failed or throttled request never changes it.
import { addDays, parts, type Iso } from './dates';
import type { NewsInput } from './fusion';
import {
  GDELT_FIRST_DAY,
  GdeltSession,
  fetchArticles,
  fetchVolume,
  inArchive,
  median,
  missingDays,
  newsReading,
  newsWindow,
  newsWindowsFor,
  type ArticleLink,
  type DailyCounts,
} from './gdelt';
import { cachedSeason, cachedWindow, windowKey, type CachedSeason, type GdeltCache } from './gdelt-cache';
import { redact } from './redact';
import type { SeasonSpec } from './seasons';
import type { NewsCheckLog } from './write';

export interface NewsCacheLog {
  /** Past seasons read from the cache. */
  seasonsFromCache: number[];
  /** Windows of earlier years read from the cache for the current season's usual level. */
  windowsFromCache: number;
  /** What this run added to the cache. */
  added: string[];
}

export interface NewsStep {
  inputs: Map<number, NewsInput>;
  status: 'retrieved' | 'unavailable';
  /** For the source board, when GDELT failed on this run but some seasons still show saved news. */
  sourceDetail?: string;
  check?: NewsCheckLog;
  cacheLog: NewsCacheLog;
  /** The cache after this run. Equal to the input when nothing new and complete came back. */
  cache: GdeltCache;
}

const errText = (err: unknown): string => redact(err instanceof Error ? err.message : 'error');
const yearOf = (d: Iso): number => parts(d).y;
const listYears = (ys: number[]): string =>
  ys.length <= 1 ? ys.join('') : `${ys.slice(0, -1).join(', ')} and ${ys[ys.length - 1]}`;

type GapResult = { result: 'passed' | 'none-needed' } | { result: 'article-found' | 'rate-limited'; detail: string };

/** One-day article search for each left-out day. Zero articles on every day means they count as zero. */
async function checkGaps(session: GdeltSession, query: string, days: Iso[], log: (l: string) => void): Promise<GapResult> {
  if (days.length === 0) return { result: 'none-needed' };
  for (const day of days) {
    log(`GDELT: checking left-out day ${day}`);
    try {
      const found = (await fetchArticles(session, query, day, day)).unique;
      if (found > 0) return { result: 'article-found', detail: `An article search found ${found} articles on ${day}, a day GDELT left out of its daily counts.` };
    } catch (err) {
      return { result: 'rate-limited', detail: `The check of ${day} failed: ${errText(err)}.` };
    }
  }
  return { result: 'passed' };
}

export async function loadNews(args: {
  session: GdeltSession;
  query: string;
  seasons: SeasonSpec[];
  lastYear: number;
  runDate: Iso;
  cache: GdeltCache;
  notes: string[];
  log: (line: string) => void;
}): Promise<NewsStep> {
  const { session, query, seasons, lastYear, runDate, notes, log } = args;
  const cache: GdeltCache = structuredClone(args.cache);
  const cacheLog: NewsCacheLog = { seasonsFromCache: [], windowsFromCache: 0, added: [] };
  const inputs = new Map<number, NewsInput>();
  const links = new Map<number, ArticleLink[] | null>();
  for (const s of seasons) if (!inArchive(newsWindow(s.asOf)[0])) inputs.set(s.year, { state: 'before-2017' });

  const current = seasons[seasons.length - 1];
  const [curFrom, curTo] = newsWindow(current.asOf);
  const past = seasons.filter((s) => s !== current && inArchive(newsWindow(s.asOf)[0]));

  // 1. The current season first. Never cached.
  let check: NewsCheckLog | undefined;
  let curCount: number | null = null;
  if (inArchive(curFrom)) {
    const window = `${curFrom} to ${curTo}`;
    try {
      log(`GDELT: daily volume ${window} (current season)`);
      const days = await fetchVolume(session, query, curFrom, curTo);
      const left = missingDays(days, curFrom, curTo);
      const gaps = await checkGaps(session, query, left, log);
      check = { season: current.year, window, leftOutDays: left, result: gaps.result, detail: '' };
      if (gaps.result === 'passed') {
        check.detail = `A one-day article search found nothing for any of the ${left.length} left-out ${left.length === 1 ? 'day' : 'days'} (${left.join(', ')}), so they count as zero.`;
      } else if (gaps.result === 'none-needed') {
        check.detail = 'GDELT gave a value for every day of the window.';
      } else if (gaps.result === 'article-found' || gaps.result === 'rate-limited') {
        check.detail = gaps.detail;
        inputs.set(current.year, { state: 'incomplete', gapDays: left.length, reason: gaps.result });
      }
      if (gaps.result === 'passed' || gaps.result === 'none-needed') {
        curCount = [...days.entries()].filter(([d]) => d >= curFrom && d <= curTo).reduce((n, [, v]) => n + v, 0);
        try {
          log(`GDELT: articles ${window}`);
          links.set(current.year, (await fetchArticles(session, query, curFrom, curTo)).links);
        } catch (err) {
          links.set(current.year, null);
          notes.push(`Article links for ${current.year} were not available: ${errText(err)}.`);
        }
      }
    } catch (err) {
      check = { season: current.year, window, leftOutDays: [], result: 'volume-failed', detail: `The daily volume for the current window failed: ${errText(err)}.` };
      inputs.set(current.year, { state: 'failed' });
    }
    notes.push(`News checks for ${current.year}: ${check.result}. ${check.detail}`);
  }

  // 2. Past periods: the cache first, GDELT only for what is missing.
  const otherWindows = inArchive(curFrom) ? newsWindowsFor(current.asOf, lastYear).filter(([f]) => yearOf(f) !== current.year) : [];
  const needWindows = curCount === null ? [] : otherWindows.filter(([f, t]) => !cachedWindow(cache, query, f, t));
  const needSeasons = past.filter((s) => !cachedSeason(cache, query, s.year, s.asOf));
  let series: DailyCounts | undefined;
  const range: [Iso, Iso] = [GDELT_FIRST_DAY, curTo];
  if (needWindows.length > 0 || needSeasons.length > 0) {
    try {
      log(`GDELT: daily volume ${range[0]} to ${range[1]} (for ${needSeasons.length} past seasons and ${needWindows.length} earlier-year windows not in the cache)`);
      series = await fetchVolume(session, query, ...range);
    } catch (err) {
      notes.push(`GDELT long daily series failed (${errText(err)}). Past periods missing from the cache have no news reading on this run.`);
    }
  }

  // 2a. Earlier-year windows for the current usual level. Left-out days count as zero.
  if (series) {
    let zeroDays = 0;
    for (const [f, t] of needWindows) {
      const s = series;
      let count = 0;
      for (let d = f; d <= t; d = addDays(d, 1)) count += s.get(d) ?? 0;
      const leftOutDays = missingDays(s, f, t).length;
      zeroDays += leftOutDays;
      cache.windows[windowKey(f, t)] = { query, from: f, to: t, count, leftOutDays, retrieved: runDate };
      cacheLog.added.push(`window ${f} to ${t}`);
    }
    if (zeroDays > 0) {
      notes.push(`Usual news level for ${current.year}: ${zeroDays} days that GDELT left out of its daily series, inside the earlier-year windows, count as zero articles. They were not checked one by one.`);
    }
  }

  // 2b. Past seasons.
  for (const s of past) {
    const [from, to] = newsWindow(s.asOf);
    const hit = cachedSeason(cache, query, s.year, s.asOf);
    if (hit) {
      cacheLog.seasonsFromCache.push(s.year);
      continue;
    }
    if (!series) {
      inputs.set(s.year, { state: 'failed' });
      continue;
    }
    const reading = newsReading(series, s.asOf, lastYear, range);
    if (!reading || reading.median === null) {
      inputs.set(s.year, { state: 'no-baseline' });
      continue;
    }
    if (reading.otherGapDays > 0) {
      notes.push(`Usual news level for ${s.year}: ${reading.otherGapDays} days that GDELT left out of its daily series, inside the other-year windows, count as zero articles. They were not checked one by one.`);
    }
    const gaps = await checkGaps(session, query, reading.gapDays, log);
    if (gaps.result === 'article-found' || gaps.result === 'rate-limited') {
      notes.push(`${s.year}: ${gaps.detail} The news reading for ${s.year} was not used.`);
      inputs.set(s.year, { state: 'incomplete', gapDays: reading.gapDays.length, reason: gaps.result });
      continue;
    }
    const entry: CachedSeason = {
      query,
      asOf: s.asOf,
      from,
      to,
      count: reading.count,
      median: reading.median,
      yearsUsed: reading.yearsUsed,
      gapDays: reading.gapDays.length,
      links: null,
      retrieved: runDate,
      linksRetrieved: null,
    };
    // Complete only when every other-year window of this season was inside the series.
    const complete = newsWindowsFor(s.asOf, lastYear).every(([f, t]) => yearOf(f) === s.year || (f >= range[0] && t <= range[1]));
    if (complete) {
      cache.seasons[String(s.year)] = entry;
      cacheLog.added.push(`season ${s.year}`);
    } else {
      notes.push(`${s.year}: the same dates in ${lastYear} have not happened yet, so this reading is used for this run but not saved.`);
    }
    links.set(s.year, null);
    inputs.set(s.year, toInput(entry));
  }

  // 3. Links for past seasons that have none yet.
  for (const s of past) {
    const entry = cachedSeason(cache, query, s.year, s.asOf);
    const input = inputs.get(s.year);
    const usable = entry ? (!input || input.state === 'ok') : input?.state === 'ok';
    if (!usable) continue;
    const have = entry ? entry.links : null;
    if (have === null) {
      const [from, to] = newsWindow(s.asOf);
      try {
        log(`GDELT: articles ${from} to ${to}`);
        const got = (await fetchArticles(session, query, from, to)).links;
        if (entry) {
          cache.seasons[String(s.year)] = { ...entry, links: got, linksRetrieved: runDate };
          cacheLog.added.push(`links ${s.year}`);
        } else if (input?.state === 'ok') {
          inputs.set(s.year, { ...input, links: got });
        }
      } catch (err) {
        notes.push(`Article links for ${s.year} were not available: ${errText(err)}.`);
      }
    }
    const final = cachedSeason(cache, query, s.year, s.asOf);
    if (final) inputs.set(s.year, toInput(final));
  }

  // 4. The current season's usual level, from the earlier-year windows.
  if (curCount !== null) {
    const counts: number[] = [];
    let missing = 0;
    for (const [f, t] of otherWindows) {
      const w = cachedWindow(cache, query, f, t);
      if (w) {
        counts.push(w.count);
        if (!needWindows.some(([nf]) => nf === f)) cacheLog.windowsFromCache += 1;
      } else missing += 1;
    }
    const usual = median(counts);
    if (missing > 0) {
      inputs.set(current.year, { state: 'failed' });
      notes.push(`${current.year}: the usual level needs ${missing} earlier-year windows that GDELT did not return and the cache does not have, so this season has no news reading.`);
    } else if (usual === null) {
      inputs.set(current.year, { state: 'no-baseline' });
    } else {
      inputs.set(current.year, {
        state: 'ok',
        count: curCount,
        median: usual,
        yearsUsed: counts.length,
        from: curFrom,
        to: curTo,
        gapDays: check?.leftOutDays.length ?? 0,
        links: links.get(current.year) ?? null,
      });
    }
  }

  // Status: unavailable when GDELT failed or rate-limited any reading this run needed.
  const isFailure = (n: NewsInput | undefined): boolean => n?.state === 'failed' || (n?.state === 'incomplete' && n.reason === 'rate-limited');
  const failedYears = seasons.filter((s) => isFailure(inputs.get(s.year))).map((s) => s.year);
  const newsYears = seasons.filter((s) => inputs.get(s.year)?.state === 'ok').map((s) => s.year);
  const status = failedYears.length > 0 ? 'unavailable' : 'retrieved';
  // A failed season says whether other seasons still show saved news.
  for (const y of failedYears) {
    const n = inputs.get(y);
    if (n?.state === 'failed') inputs.set(y, { state: 'failed', othersHaveNews: newsYears.length > 0 });
  }
  const sourceDetail =
    status === 'unavailable' && newsYears.length > 0
      ? `GDELT limited or refused our requests on this run, so ${listYears(failedYears)} ${failedYears.length === 1 ? 'has' : 'have'} no news signal. ${listYears(newsYears)} ${newsYears.length === 1 ? 'shows' : 'show'} news saved from earlier GDELT runs, each with its own retrieval date. We never guess a value when a source fails.`
      : undefined;
  if (cacheLog.seasonsFromCache.length > 0) {
    notes.push(`News for ${listYears(cacheLog.seasonsFromCache)} came from pipeline/cache/gdelt-history.json, with the retrieval dates stored there.`);
  }
  return { inputs, status, ...(sourceDetail ? { sourceDetail } : {}), ...(check ? { check } : {}), cacheLog, cache };
}

/** A cached or new past-season reading as fusion input, with its own retrieval dates. */
function toInput(e: CachedSeason): NewsInput {
  return {
    state: 'ok',
    count: e.count,
    median: e.median,
    yearsUsed: e.yearsUsed,
    from: e.from,
    to: e.to,
    gapDays: e.gapDays,
    links: e.links,
    retrievedOn: e.retrieved,
    linksRetrievedOn: e.linksRetrieved,
  };
}

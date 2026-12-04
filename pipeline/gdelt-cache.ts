// GDELT history cache: news for past periods never changes, so it must not depend on today's rate limit.
// pipeline/cache/gdelt-history.json keeps every complete GDELT result for a past period:
//   seasons: the news reading of each past season (count, usual level, links), by year
//   windows: per-year counts of earlier years used in the current season's usual level, by "from|to"
// Rules:
//   - Each entry keeps the query and the date it was retrieved. An entry with another query is ignored,
//     and a successful run with the new query replaces it (the cache is rebuilt).
//   - Only a complete, successful response enters the cache. A throttled or failed request never
//     overwrites or removes a cached value.
//   - The current season is never cached.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ArticleLink } from './gdelt';
import type { Iso } from './dates';

export const DEFAULT_CACHE_PATH = fileURLToPath(new URL('./cache/gdelt-history.json', import.meta.url));

export interface CachedSeason {
  query: string;
  /** The season's reading date; an entry for another date is ignored. */
  asOf: Iso;
  from: Iso;
  to: Iso;
  count: number;
  median: number;
  yearsUsed: number;
  /** Days of the window GDELT left out, all confirmed as zero by one-day searches. */
  gapDays: number;
  /** Up to 3 links, or null while no run has got them. */
  links: ArticleLink[] | null;
  retrieved: Iso;
  linksRetrieved: Iso | null;
}

export interface CachedWindow {
  query: string;
  from: Iso;
  to: Iso;
  /** Articles in the window; days GDELT left out count as zero. */
  count: number;
  leftOutDays: number;
  retrieved: Iso;
}

export interface GdeltCache {
  _note: string;
  seasons: Record<string, CachedSeason>;
  windows: Record<string, CachedWindow>;
}

export const CACHE_NOTE =
  'GDELT results for past periods, kept so a rate-limited run does not lose them. Written only by the pipeline, only from complete, successful responses. Each entry keeps its query and retrieval date.';

export const emptyCache = (): GdeltCache => ({ _note: CACHE_NOTE, seasons: {}, windows: {} });

export const windowKey = (from: Iso, to: Iso): string => `${from}|${to}`;

const isIso = (v: unknown): v is Iso => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isLinks = (v: unknown): v is ArticleLink[] | null =>
  v === null ||
  (Array.isArray(v) &&
    v.length <= 3 &&
    v.every((l) => typeof l?.title === 'string' && l.title !== '' && typeof l?.url === 'string' && /^https?:\/\//.test(l.url)));

/** Throws a plain message when the file is not a valid cache. A broken cache is never silently dropped. */
export function parseCache(input: unknown): GdeltCache {
  const fail = (what: string): never => {
    throw new Error(`pipeline/cache/gdelt-history.json: ${what}`);
  };
  const c = input as GdeltCache;
  if (!c || typeof c !== 'object' || typeof c.seasons !== 'object' || typeof c.windows !== 'object') fail('must have seasons and windows');
  for (const [year, s] of Object.entries(c.seasons)) {
    const ok =
      /^\d{4}$/.test(year) &&
      typeof s.query === 'string' &&
      isIso(s.asOf) && isIso(s.from) && isIso(s.to) && isIso(s.retrieved) &&
      isCount(s.count) && isCount(s.median) && s.median > 0 && Number.isInteger(s.yearsUsed) && s.yearsUsed > 0 &&
      Number.isInteger(s.gapDays) && s.gapDays >= 0 &&
      isLinks(s.links) && (s.linksRetrieved === null || isIso(s.linksRetrieved));
    if (!ok) fail(`season ${year} is malformed`);
  }
  for (const [key, w] of Object.entries(c.windows)) {
    const ok =
      typeof w.query === 'string' && isIso(w.from) && isIso(w.to) && key === windowKey(w.from, w.to) &&
      isCount(w.count) && Number.isInteger(w.leftOutDays) && w.leftOutDays >= 0 && isIso(w.retrieved);
    if (!ok) fail(`window ${key} is malformed`);
  }
  return { _note: CACHE_NOTE, seasons: { ...c.seasons }, windows: { ...c.windows } };
}

export function loadCache(path: string): GdeltCache {
  if (!existsSync(path)) return emptyCache();
  return parseCache(JSON.parse(readFileSync(path, 'utf8')));
}

/** A cached season for this query and reading date, or undefined. */
export function cachedSeason(cache: GdeltCache, query: string, year: number, asOf: Iso): CachedSeason | undefined {
  const e = cache.seasons[String(year)];
  return e && e.query === query && e.asOf === asOf ? e : undefined;
}

export function cachedWindow(cache: GdeltCache, query: string, from: Iso, to: Iso): CachedWindow | undefined {
  const e = cache.windows[windowKey(from, to)];
  return e && e.query === query ? e : undefined;
}

/** Stable JSON with sorted keys, so the committed file only changes when a value changes. */
export function cacheText(cache: GdeltCache): string {
  const sortKeys = <T>(o: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  return `${JSON.stringify({ _note: CACHE_NOTE, seasons: sortKeys(cache.seasons), windows: sortKeys(cache.windows) }, null, 2)}\n`;
}

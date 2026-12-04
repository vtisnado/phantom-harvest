// GDELT DOC 2.0 news index. No key. Strict limits: one request per 10 s at the most (see http.ts).
// Daily article counts come from one `timelinevolraw` request. Article links come from `artlist`.
import { HttpClient, HttpError } from './http';
import { addDays, daysBetween, parts, type Iso } from './dates';

export const GDELT_HOST = 'api.gdeltproject.org';
export const GDELT_PATH = '/api/v2/doc/doc';

/** Waits before each retry after a throttle reply: 20 s, 40 s, 80 s. */
export const GDELT_THROTTLE_WAITS = [20_000, 40_000, 80_000] as const;

/** GDELT's article search starts in January 2017. */
export const GDELT_FIRST_DAY: Iso = '2017-01-01';

/** The news query. Chosen at the calibration stop. */
export const NEWS_QUERY =
  '(corn OR maize) (drought OR pest OR pests OR rootworm OR derecho OR hail OR flooding OR "crop damage") Iowa sourcelang:english -futures -CBOT';

/** Days counted before the reading date. */
export const NEWS_WINDOW_DAYS = 14;

export type Scheme = 'https' | 'http';

/** Remembers which scheme worked. GDELT's TLS fails from some machines, so HTTP is the fallback. */
export class GdeltSession {
  scheme: Scheme = 'https';
  constructor(readonly http: HttpClient) {}

  private url(params: Record<string, string>, scheme: Scheme): string {
    const u = new URL(`${scheme}://${GDELT_HOST}${GDELT_PATH}`);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    return u.toString();
  }

  /** Builds the URL for display, with the scheme in use. */
  displayUrl(params: Record<string, string>): string {
    return this.url(params, this.scheme);
  }

  async getJson(params: Record<string, string>): Promise<any> {
    const opts = { json: true, throttleWaits: GDELT_THROTTLE_WAITS, timeoutMs: 60_000 } as const;
    try {
      const res = await this.http.get(this.url(params, this.scheme), opts);
      return JSON.parse(res.body);
    } catch (err) {
      if (this.scheme === 'https' && err instanceof HttpError && (err.kind === 'tls' || err.kind === 'network')) {
        this.scheme = 'http';
        const res = await this.http.get(this.url(params, 'http'), opts);
        return JSON.parse(res.body);
      }
      throw err;
    }
  }
}

const stamp = (d: Iso, end: boolean): string => d.replaceAll('-', '') + (end ? '235959' : '000000');

export function volumeParams(query: string, from: Iso, to: Iso): Record<string, string> {
  return { query, mode: 'timelinevolraw', format: 'json', startdatetime: stamp(from, false), enddatetime: stamp(to, true) };
}

export function articleParams(query: string, from: Iso, to: Iso): Record<string, string> {
  return {
    query,
    mode: 'artlist',
    format: 'json',
    maxrecords: '250',
    sort: 'hybridrel',
    startdatetime: stamp(from, false),
    enddatetime: stamp(to, true),
  };
}

export type DailyCounts = Map<Iso, number>;

/** Parses a timelinevolraw reply into day to count. Fails if it is not one value per day. */
export function parseVolume(j: any): DailyCounts {
  const series = j?.timeline?.[0]?.data;
  if (!Array.isArray(series) || series.length === 0) throw new HttpError('GDELT: the volume reply has no daily data', 'invalid');
  const out: DailyCounts = new Map();
  for (const p of series) {
    const m = /^(\d{4})(\d{2})(\d{2})T/.exec(String(p?.date));
    if (!m || typeof p.value !== 'number' || !Number.isFinite(p.value)) {
      throw new HttpError('GDELT: a daily value is malformed', 'invalid');
    }
    const day = `${m[1]}-${m[2]}-${m[3]}`;
    if (out.has(day)) throw new HttpError('GDELT: the volume is not one value per day', 'invalid');
    out.set(day, p.value);
  }
  return out;
}

export async function fetchVolume(session: GdeltSession, query: string, from: Iso, to: Iso): Promise<DailyCounts> {
  return parseVolume(await session.getJson(volumeParams(query, from, to)));
}

/**
 * Sum of counts from `from` to `to`, both included. null if any day is missing,
 * so a window the archive does not fully cover never gives a partial number.
 */
export function windowCount(days: DailyCounts, from: Iso, to: Iso): number | null {
  if (from > to) return null;
  let total = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const v = days.get(d);
    if (v === undefined) return null;
    total += v;
  }
  return total;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** The 14 days before the reading date, as [from, to]. */
export function newsWindow(asOf: Iso): [Iso, Iso] {
  return [addDays(asOf, -NEWS_WINDOW_DAYS), addDays(asOf, -1)];
}

export interface NewsReading {
  /** Articles in the 14 days before the reading date. Days GDELT left out count as 0 here. */
  count: number;
  /** Median of the same window in every other covered year from 2017 on. null if there is none. */
  median: number | null;
  /** How many other years went into the median. */
  yearsUsed: number;
  /** Days of this season's own window that GDELT left out of its daily series. They must be checked one by one. */
  gapDays: Iso[];
  /** Days left out inside the other-year windows. Counted as 0 without a check. */
  otherGapDays: number;
}

/** Counts articles in a window, or null when the window is not covered. */
export type WindowCounter = (from: Iso, to: Iso) => number | null;

/** The windows (from, to) a season's reading needs: its own and the same dates in every other year from 2017. */
export function newsWindowsFor(asOf: Iso, lastYear: number): Array<[Iso, Iso]> {
  const [from, to] = newsWindow(asOf);
  const out: Array<[Iso, Iso]> = [];
  for (let y = 2017; y <= lastYear; y++) out.push([`${y}${from.slice(4)}`, `${y}${to.slice(4)}`]);
  return out;
}

/**
 * Count for one season and the usual level for the same dates in the other years, from any window counter.
 * null when this season's own window is not covered.
 */
export function newsReadingWith(count: WindowCounter, asOf: Iso, lastYear: number): NewsReading | null {
  const [from, to] = newsWindow(asOf);
  const own = count(from, to);
  if (own === null) return null;
  const year = parts(asOf).y;
  const others: number[] = [];
  for (const [f, t] of newsWindowsFor(asOf, lastYear)) {
    if (parts(f).y === year) continue;
    const c = count(f, t);
    if (c !== null) others.push(c);
  }
  return { count: own, median: median(others), yearsUsed: others.length, gapDays: [], otherGapDays: 0 };
}

/** The range a daily volume request covered. A window outside it has no reading. */
export type Range = readonly [from: Iso, to: Iso];

/** Days of a window that the daily series leaves out. */
export function missingDays(days: DailyCounts, from: Iso, to: Iso): Iso[] {
  const out: Iso[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (!days.has(d)) out.push(d);
  return out;
}

/**
 * Reading from one daily series. GDELT leaves out days with no matching articles, so a day inside the
 * requested range with no value counts as 0. Windows outside the range have no reading.
 * The season's own missing days are listed in `gapDays`: the caller must confirm each one (see run.ts).
 * The other-year windows count their missing days as 0 without a check.
 */
export function newsReading(days: DailyCounts, asOf: Iso, lastYear: number, range: Range): NewsReading | null {
  const [from, to] = newsWindow(asOf);
  const inRange = (f: Iso, t: Iso): boolean => f >= range[0] && t <= range[1];
  const sum = (f: Iso, t: Iso): number => {
    let n = 0;
    for (let d = f; d <= t; d = addDays(d, 1)) n += days.get(d) ?? 0;
    return n;
  };
  if (!inRange(from, to)) return null;
  const year = parts(asOf).y;
  const others: number[] = [];
  let otherGapDays = 0;
  for (const [f, t] of newsWindowsFor(asOf, lastYear)) {
    if (parts(f).y === year || !inRange(f, t)) continue;
    others.push(sum(f, t));
    otherGapDays += missingDays(days, f, t).length;
  }
  return {
    count: sum(from, to),
    median: median(others),
    yearsUsed: others.length,
    gapDays: missingDays(days, from, to),
    otherGapDays,
  };
}

export interface ArticleLink {
  title: string;
  url: string;
}

/** Parses an artlist reply into unique-title articles. */
export function parseArticles(j: any): Array<ArticleLink & { domain: string }> {
  if (!Array.isArray(j?.articles)) {
    // GDELT answers `{}` when nothing matches.
    if (j && typeof j === 'object' && Object.keys(j).length === 0) return [];
    throw new HttpError('GDELT: the article reply has no article list', 'invalid');
  }
  const seen = new Set<string>();
  const out: Array<ArticleLink & { domain: string }> = [];
  for (const a of j.articles) {
    if (typeof a?.title !== 'string' || typeof a?.url !== 'string') continue;
    const title = a.title.trim();
    if (!title || seen.has(title.toLowerCase())) continue;
    let protocol: string;
    try {
      protocol = new URL(a.url).protocol;
    } catch {
      continue;
    }
    if (protocol !== 'http:' && protocol !== 'https:') continue;
    seen.add(title.toLowerCase());
    out.push({ title, url: a.url, domain: String(a.domain ?? new URL(a.url).hostname) });
  }
  return out;
}

export interface ArticleResult {
  /** Unique titles returned (at most 250, the GDELT cap). */
  unique: number;
  capped: boolean;
  links: ArticleLink[];
}

/** One artlist request for a window. Up to 3 links, from different sites when possible. */
export async function fetchArticles(session: GdeltSession, query: string, from: Iso, to: Iso): Promise<ArticleResult> {
  const j = await session.getJson(articleParams(query, from, to));
  const all = parseArticles(j);
  const picked: Array<ArticleLink & { domain: string }> = [];
  for (const a of all) if (picked.length < 3 && !picked.some((p) => p.domain === a.domain)) picked.push(a);
  for (const a of all) if (picked.length < 3 && !picked.includes(a)) picked.push(a);
  return {
    unique: all.length,
    capped: Array.isArray(j?.articles) && j.articles.length >= 250,
    links: picked.map(({ title, url }) => ({ title, url })),
  };
}

/** True when GDELT can have data for the whole window. */
export function inArchive(from: Iso): boolean {
  return daysBetween(GDELT_FIRST_DAY, from) >= 0;
}

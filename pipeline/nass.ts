// USDA NASS QuickStats. Needs NASS_API_KEY, sent only as a query parameter.
// Two series: Iowa monthly corn price, and Story County yearly corn yield.
import { HttpClient, HttpError } from './http';
import { redact } from './redact';

export const NASS_HOST = 'quickstats.nass.usda.gov';
export const NASS_ENDPOINT = `https://${NASS_HOST}/api/api_GET/`;
export const STORY_COUNTY_ANSI = '169';

/** NASS codes for "value hidden or not there". Each maps to null. */
const SUPPRESSED = new Set(['(D)', '(Z)', '(NA)', '(X)', '(S)', '(H)', '(L)']);

/**
 * NASS sends numbers as text ("1,234.5") and hides values with codes like "(D)".
 * Returns a finite number, or null. Never NaN, never 0 for a missing value.
 */
export function parseNassValue(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (text === '' || SUPPRESSED.has(text.toUpperCase())) return null;
  const plain = text.replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(plain) ? Number(plain) : null;
}

/** Why a value is missing. These texts are shown to the farmer. */
export type NassReason = 'suppressed' | 'not-published' | 'unreachable' | 'no-key';

export const NASS_REASON_TEXT: Readonly<Record<NassReason, string>> = {
  suppressed: 'USDA NASS hides this value',
  'not-published': 'USDA NASS has not published this value yet',
  unreachable: 'we could not reach USDA NASS',
  'no-key': 'no NASS key was set for this run',
};

export interface NassRow {
  year: number;
  /** "JAN".."DEC" for monthly rows, "YEAR" for annual rows. */
  period: string;
  value: number | null;
}

export type NassResult = { ok: true; rows: NassRow[] } | { ok: false; reason: 'unreachable' | 'no-key'; detail: string };

export interface NassReading {
  value: number | null;
  reason: NassReason | null;
}

const MONTH_CODES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// NASS ignores a year__LE limit, so only year__GE is sent and the upper end is cut here.
export function priceParams(fromYear: number): Record<string, string> {
  return {
    source_desc: 'SURVEY',
    commodity_desc: 'CORN',
    statisticcat_desc: 'PRICE RECEIVED',
    short_desc: 'CORN, GRAIN - PRICE RECEIVED, MEASURED IN $ / BU',
    agg_level_desc: 'STATE',
    state_alpha: 'IA',
    freq_desc: 'MONTHLY',
    year__GE: String(fromYear),
  };
}

export function yieldParams(fromYear: number): Record<string, string> {
  return {
    source_desc: 'SURVEY',
    commodity_desc: 'CORN',
    statisticcat_desc: 'YIELD',
    short_desc: 'CORN, GRAIN - YIELD, MEASURED IN BU / ACRE',
    agg_level_desc: 'COUNTY',
    state_alpha: 'IA',
    county_ansi: STORY_COUNTY_ANSI,
    year__GE: String(fromYear),
  };
}

/** The real URL, with the key. Never log it without `redact`. */
export function nassUrl(params: Record<string, string>, key: string): string {
  const u = new URL(NASS_ENDPOINT);
  u.searchParams.set('key', key);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set('format', 'JSON');
  return u.toString();
}

/** The same URL for display: key removed. */
export function nassDisplayUrl(params: Record<string, string>): string {
  return redact(nassUrl(params, 'KEYPLACEHOLDER')).replace('KEYPLACEHOLDER', 'REDACTED');
}

export function parseNassRows(body: string): NassRow[] {
  let j: any;
  try {
    j = JSON.parse(body);
  } catch {
    throw new HttpError('NASS: the reply was not JSON', 'invalid');
  }
  if (!Array.isArray(j?.data)) throw new HttpError('NASS: the reply has no data list', 'invalid');
  return j.data.map((r: any): NassRow => {
    const year = Number(r?.year);
    if (!Number.isInteger(year) || typeof r?.reference_period_desc !== 'string') {
      throw new HttpError('NASS: a row has no year or period', 'invalid');
    }
    return { year, period: r.reference_period_desc.toUpperCase(), value: parseNassValue(r.Value) };
  });
}

async function fetchSeries(
  http: HttpClient,
  params: Record<string, string>,
  toYear: number,
  key: string | undefined,
): Promise<NassResult> {
  if (!key) return { ok: false, reason: 'no-key', detail: NASS_REASON_TEXT['no-key'] };
  try {
    const res = await http.get(nassUrl(params, key), { json: true });
    return { ok: true, rows: parseNassRows(res.body).filter((r) => r.year <= toYear) };
  } catch (err) {
    const detail = err instanceof HttpError ? err.message : 'unexpected error';
    return { ok: false, reason: 'unreachable', detail: redact(detail) };
  }
}

export const fetchPrices = (http: HttpClient, fromYear: number, toYear: number, key = process.env.NASS_API_KEY) =>
  fetchSeries(http, priceParams(fromYear), toYear, key);

export const fetchYields = (http: HttpClient, fromYear: number, toYear: number, key = process.env.NASS_API_KEY) =>
  fetchSeries(http, yieldParams(fromYear), toYear, key);

function toReading(rows: NassRow[], year: number, period: string): NassReading {
  const hits = rows.filter((r) => r.year === year && r.period === period);
  if (hits.length === 0) return { value: null, reason: 'not-published' };
  // If NASS ever sends two rows for one period, a missing value in any of them wins: we do not pick one.
  if (hits.some((h) => h.value === null)) return { value: null, reason: 'suppressed' };
  return { value: hits[0].value, reason: null };
}

/** Price for a calendar month (1 to 12). Missing values carry a reason. */
export function priceReading(result: NassResult, year: number, month: number): NassReading {
  if (!result.ok) return { value: null, reason: result.reason };
  return toReading(result.rows, year, MONTH_CODES[month - 1]);
}

/** Annual yield. Missing values carry a reason. */
export function yieldReading(result: NassResult, year: number): NassReading {
  if (!result.ok) return { value: null, reason: result.reason };
  return toReading(result.rows, year, 'YEAR');
}

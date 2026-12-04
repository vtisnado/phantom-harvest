// The three MCP tools as plain functions, so tests can call them without stdio.
// Each returns parsed values plus the request URL with the key removed.
import { HttpClient } from '../http';
import { redact } from '../redact';
import { addDays, eachDay, type Iso } from '../dates';
import { fetchWeather, sumWindow, weatherUrl } from '../open-meteo';
import {
  NASS_REASON_TEXT,
  fetchPrices,
  fetchYields,
  nassDisplayUrl,
  priceParams,
  yieldParams,
} from '../nass';
import {
  GDELT_FIRST_DAY,
  GdeltSession,
  articleParams,
  fetchArticles,
  fetchVolume,
  volumeParams,
} from '../gdelt';

const MAX_DAILY_ROWS = 120;

export interface ToolResult {
  [key: string]: unknown;
}

export async function getWeather(http: HttpClient, start: Iso, end: Iso): Promise<ToolResult> {
  const w = await fetchWeather(http, start, end);
  const days = eachDay(start, end <= w.lastDay ? end : w.lastDay);
  const idx = new Map(w.dates.map((d, i) => [d, i]));
  const rows = days.map((d) => ({ date: d, rainInch: w.rain[idx.get(d)!] ?? null, et0Inch: w.et[idx.get(d)!] ?? null }));
  return {
    requestUrl: weatherUrl(start, end),
    gridPoint: w.grid,
    lastDayWithDataInRange: w.lastDay,
    unit: 'inch',
    totalRainInch: sumWindow(w, 'rain', start, end),
    totalEt0Inch: sumWindow(w, 'et', start, end),
    note: 'Totals are null when the range runs past the last archive day.',
    daily: rows.length <= MAX_DAILY_ROWS ? rows : `omitted (${rows.length} days). Ask for at most ${MAX_DAILY_ROWS} days to see them.`,
  };
}

export async function getMarket(http: HttpClient, kind: 'price' | 'yield', fromYear: number, toYear: number): Promise<ToolResult> {
  const params = kind === 'price' ? priceParams(fromYear) : yieldParams(fromYear);
  const result = kind === 'price' ? await fetchPrices(http, fromYear, toYear) : await fetchYields(http, fromYear, toYear);
  const requestUrl = nassDisplayUrl(params);
  if (!result.ok) {
    return { requestUrl, available: false, reason: result.reason, explanation: NASS_REASON_TEXT[result.reason], detail: result.detail };
  }
  return {
    requestUrl,
    available: true,
    unit: kind === 'price' ? '$ / BU (Iowa, monthly)' : 'BU / ACRE (Story County, yearly)',
    rows: result.rows
      .sort((a, b) => a.year - b.year)
      .map((r) => ({ year: r.year, period: r.period, value: r.value, note: r.value === null ? 'suppressed by NASS' : undefined })),
    note: 'A period with no row has not been published. Missing values are never filled in.',
  };
}

export async function getNews(http: HttpClient, query: string, start: Iso, end: Iso): Promise<ToolResult> {
  if (start < GDELT_FIRST_DAY) {
    return { available: false, explanation: `GDELT's article search starts on ${GDELT_FIRST_DAY}. Earlier dates are refused.` };
  }
  const session = new GdeltSession(http);
  const volume = await fetchVolume(session, query, start, end);
  const articles = await fetchArticles(session, query, start, end);
  const counts = [...volume.entries()].sort(([a], [b]) => a.localeCompare(b));
  return {
    requestUrls: [session.displayUrl(volumeParams(query, start, end)), session.displayUrl(articleParams(query, start, end))],
    scheme: session.scheme,
    totalArticles: counts.reduce((s, [, v]) => s + v, 0),
    daily: counts.length <= MAX_DAILY_ROWS ? counts.map(([date, count]) => ({ date, count })) : `omitted (${counts.length} days)`,
    uniqueTitles: articles.unique,
    cappedAt250: articles.capped,
    sampleLinks: articles.links,
  };
}

/** Wraps a tool call: JSON text on success, a redacted plain message on failure. */
export async function runTool(fn: () => Promise<ToolResult>): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    return { content: [{ type: 'text', text: redact(JSON.stringify(await fn(), null, 2)) }] };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unexpected error';
    return { isError: true, content: [{ type: 'text', text: redact(`The source failed: ${message}. No value was guessed.`) }] };
  }
}

export { addDays };

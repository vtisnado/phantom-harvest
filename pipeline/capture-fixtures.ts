// Records one real response per source into pipeline/__fixtures__/, with the key removed.
// Run once, by hand, in Docker:  docker compose run --rm app npx tsx pipeline/capture-fixtures.ts
// Tests read these files and never touch the network.
import { mkdirSync, writeFileSync } from 'node:fs';
import { HttpClient, THROTTLE_PREFIX, realDeps, type RecordedResponse } from './http';
import { redact } from './redact';
import { fetchWeather } from './open-meteo';
import { fetchPrices, fetchYields } from './nass';
import { GDELT_THROTTLE_WAITS, GdeltSession, NEWS_QUERY, articleParams, fetchArticles, fetchVolume, volumeParams } from './gdelt';

const DIR = new URL('./__fixtures__/', import.meta.url);
mkdirSync(DIR, { recursive: true });

let label = '';
const saved: string[] = [];
const recorder = (rec: RecordedResponse): void => {
  const name = `${label}.json`;
  writeFileSync(new URL(name, DIR), `${redact(JSON.stringify(rec, null, 1))}\n`);
  saved.push(`${name} (status ${rec.status}, ${rec.body.length} chars)`);
};
const http = new HttpClient({ ...realDeps, recorder });
const only = process.argv[2];
const step = async (name: string, fn: () => Promise<unknown>): Promise<void> => {
  if (only && !name.includes(only)) return;
  label = name;
  try {
    await fn();
  } catch (err) {
    saved.push(`${name}: FAILED ${redact(err instanceof Error ? err.message : String(err))}`);
  }
};

await step('open-meteo-2020-summer', () => fetchWeather(http, '2020-06-01', '2020-08-31'));
await step('nass-price-2019-2020', () => fetchPrices(http, 2019, 2020));
await step('nass-yield-2012-2026', () => fetchYields(http, 2012, 2026));
await step('nass-no-key', async () => {
  // Re-check: without a key NASS answers 401. Raw request on purpose, the module refuses to send it.
  await http.get('https://quickstats.nass.usda.gov/api/api_GET/?commodity_desc=CORN&year=2020&format=JSON').catch(() => undefined);
});

const gdelt = new GdeltSession(http);
await step('gdelt-volume-2020-summer', () => fetchVolume(gdelt, NEWS_QUERY, '2020-07-01', '2020-08-14'));
await step('gdelt-artlist-2020-derecho', () => fetchArticles(gdelt, NEWS_QUERY, '2020-07-31', '2020-08-14'));
await step('gdelt-before-2017', async () => {
  // Re-check: an earlier start is refused with plain text.
  await http.get(gdelt.displayUrl(volumeParams(NEWS_QUERY, '2016-12-01', '2016-12-14')), { timeoutMs: 60_000, throttleWaits: GDELT_THROTTLE_WAITS }).catch(() => undefined);
});
await step('gdelt-throttled', async () => {
  // Re-check: two requests in a row. The client has no pacing gap for this raw probe.
  const raw = new HttpClient({ ...realDeps, recorder }, {});
  const url = gdelt.displayUrl(articleParams(NEWS_QUERY, '2020-08-01', '2020-08-02'));
  await raw.get(url).catch(() => undefined);
  const second = await fetch(url);
  const text = await second.text();
  if (text.startsWith(THROTTLE_PREFIX)) recorder({ url: redact(url), status: second.status, body: text });
  else saved.push('gdelt-throttled: second request was not throttled this time (nothing recorded for the throttle)');
});

process.stdout.write(`${saved.join('\n')}\n`);
process.stdout.write(`scheme used for GDELT: ${gdelt.scheme}\n`);
process.stdout.write(`request log:\n${http.log.map((r) => `${r.status ?? '-'} ${r.durationMs}ms ${r.failure ?? ''} ${r.url.slice(0, 110)}`).join('\n')}\n`);

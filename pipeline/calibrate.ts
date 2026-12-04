// Calibration helper (task 13). For each news query it fetches the daily volume once and prints, for the
// seasons that have news, the count, the usual level and the news gauge, under two rules for days that
// GDELT leaves out of its daily series:
//   strict: a window with any missing day has no reading
//   gaps-as-zero: a missing day counts as 0 articles
//   docker compose run --rm app npx tsx pipeline/calibrate.ts
import { HttpClient } from './http';
import { NEWS_QUERY, GDELT_FIRST_DAY, GdeltSession, fetchVolume, median, newsWindowsFor, newsWindow, type DailyCounts } from './gdelt';
import { eachDay, parts, type Iso } from './dates';
import { newsGauge, NEWS_SCALE, riskScore } from './fusion';
import { valueToZone } from '../src/lib/gauge';
import { redact } from './redact';

const QUERIES: Record<string, string> = {
  base: NEWS_QUERY,
  'base -futures -CBOT': `${NEWS_QUERY} -futures -CBOT`,
};

// Soil gauges from the Dec 3, 2026 real run (rain vs the 2012 to 2026 average, scale 3 dry / 2 wet).
const SOIL: Record<number, number> = { 2019: 78, 2020: 72, 2026: 100 };
const SEASONS: Array<[number, Iso]> = [[2019, '2019-07-15'], [2020, '2020-08-14'], [2026, '2026-09-30']];

const out = (line: string): void => {
  process.stdout.write(`${redact(line)}\n`);
};

function count(days: DailyCounts, from: Iso, to: Iso, gapsAsZero: boolean): { n: number | null; gaps: number } {
  let n = 0;
  let gaps = 0;
  for (const d of eachDay(from, to)) {
    const v = days.get(d);
    if (v === undefined) gaps++;
    else n += v;
  }
  return { n: gaps > 0 && !gapsAsZero ? null : n, gaps };
}

const only = process.argv[2];
for (const [label, query] of Object.entries(QUERIES)) {
  if (only && !label.includes(only)) continue;
  out(`\n=== ${label} ===\nquery: ${query}\nnews scale: ${NEWS_SCALE}`);
  const http = new HttpClient();
  const session = new GdeltSession(http);
  const days = await fetchVolume(session, query, GDELT_FIRST_DAY, '2026-09-29');
  out(`daily series: ${days.size} days with a value, ${eachDay(GDELT_FIRST_DAY, '2026-09-29').length - days.size} days left out (scheme ${session.scheme})`);
  for (const gapsAsZero of [false, true]) {
    out(`-- ${gapsAsZero ? 'gaps-as-zero' : 'strict'}`);
    out('year  window            count (gap days)  usual (years)  ratio  newsGauge (zone)  soil  risk (zone)');
    for (const [year, asOf] of SEASONS) {
      const [from, to] = newsWindow(asOf);
      const own = count(days, from, to, gapsAsZero);
      const others: number[] = [];
      for (const [f, t] of newsWindowsFor(asOf, 2026)) {
        if (parts(f).y === year) continue;
        const c = count(days, f, t, gapsAsZero);
        if (c.n !== null) others.push(c.n);
      }
      const usual = median(others);
      if (own.n === null || usual === null) {
        out(`${year}  ${from} to ${to}  no reading (${own.gaps} gap days)  usual ${usual ?? 'n/a'} (${others.length})  -  -  soil ${SOIL[year]}  risk = soil ${SOIL[year]} (${valueToZone(SOIL[year])})`);
        continue;
      }
      const g = newsGauge(own.n, usual);
      const risk = riskScore(SOIL[year], g);
      out(`${year}  ${from} to ${to}  ${own.n} (${own.gaps})  ${usual} (${others.length})  ${(own.n / usual).toFixed(2)}  ${g} (${valueToZone(g)})  ${SOIL[year]}  ${risk} (${valueToZone(risk)})`);
    }
  }
}

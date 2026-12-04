import { reactive } from 'vue';
import raw from '../fixtures/seasons.sample.json';
import type { History, SeasonReport } from '../data/report-types';
import sourcesRaw from '../fixtures/sources.sample.json';
import { parseReportFile, parseSourcesFile } from './parse-report';

/**
 * Where the data comes from. The data pipeline writes real files to src/data/live/.
 * When both exist they are used. PUBLIC_DATA_SOURCE=fixture forces the sample
 * fixtures (tests and the round 1 to 4 browser checks do this). Only the fixtures
 * are labelled as sample data.
 */
const live = import.meta.glob('../data/live/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const liveReport = live['../data/live/report.json'];
const liveSources = live['../data/live/sources.json'];
const forceFixture = import.meta.env.PUBLIC_DATA_SOURCE === 'fixture';
const useLive = !forceFixture && liveReport !== undefined && liveSources !== undefined;

// Invalid data throws here, so a build never ships a guessed value.
const file = parseReportFile(useLive ? liveReport : raw);
const sourcesFile = parseSourcesFile(useLive ? liveSources : sourcesRaw);

/** "Now" is the one season tagged with tone "now" (the parser guarantees exactly one). */
const currentYear = file.seasons.find((s) => s.tone === 'now')!.year;

/** One stop per season, in year order, for the time machine. */
const seasonStops = file.seasons
  .map((s) => ({ year: s.year, event: s.event, tone: s.tone, label: s.label, asOf: s.asOf }))
  .sort((a, b) => a.year - b.year);

/**
 * One reactive store shared by every Astro island on the page. Vite puts this
 * module in a single chunk, so all islands import the same instance.
 */
export const store = reactive({
  /** Selected season. Starts on the current year. Never saved, so a reload starts there again. */
  year: currentYear,
  /** Grows on every season change. Instruments watch it to replay their motion. */
  replayToken: 0,
  actions: file.actions,
  updatedLabel: file.updatedLabel,
  /** Source retrieval status, in file order. */
  sources: sourcesFile.sources,
  /** The seasons the time machine offers, in year order. */
  seasonStops,
  isSample: !useLive,
  /** performance.now() value until which the arcs surge. */
  surgeUntil: 0,
  get currentYear(): number {
    return currentYear;
  },
  /** True while a past season is selected. */
  get isReplaying(): boolean {
    return this.year !== currentYear;
  },
  /** The history charts as they read on the selected season's date. Falls back to the file's history. */
  get history(): History {
    return this.season.history ?? file.history;
  },
  /** Reading date of the current season, for the hero note. */
  get currentAsOf(): string {
    return file.seasons.find((s) => s.tone === 'now')!.asOf;
  },
  get season(): SeasonReport {
    const found = file.seasons.find((s) => s.year === this.year);
    if (!found) throw new Error(`No season for year ${this.year}`);
    return found;
  },
});

/** Make the arcs surge for `ms` milliseconds. */
export function surge(ms = 900): void {
  store.surgeUntil = performance.now() + ms;
}

/**
 * Select a season. Sets the year, grows the replay token and surges the arcs for
 * 1.2 s. Selecting the year that is already selected does nothing.
 */
export function selectYear(year: number): void {
  if (year === store.year) return;
  if (!file.seasons.some((s) => s.year === year)) throw new Error(`No season for year ${year}`);
  store.year = year;
  store.replayToken += 1;
  surge(1200);
}

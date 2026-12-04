import { reactive } from 'vue';
import raw from '../fixtures/seasons.sample.json';
import type { SeasonReport } from '../data/report-types';
import sourcesRaw from '../fixtures/sources.sample.json';
import { parseReportFile, parseSourcesFile } from './parse-report';

/**
 * Where the data comes from. The pipeline round switches this line and the
 * import above. While it is 'fixture', the page labels everything as sample data.
 */
const DATA_SOURCE: 'fixture' | 'pipeline' = 'fixture';

// Invalid data throws here, so a build never ships a guessed value.
const file = parseReportFile(raw);
const sourcesFile = parseSourcesFile(sourcesRaw);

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
  history: file.history,
  actions: file.actions,
  updatedLabel: file.updatedLabel,
  /** Source retrieval status, in file order. */
  sources: sourcesFile.sources,
  /** The seasons the time machine offers, in year order. */
  seasonStops,
  isSample: DATA_SOURCE === 'fixture',
  /** performance.now() value until which the arcs surge. */
  surgeUntil: 0,
  get currentYear(): number {
    return currentYear;
  },
  /** True while a past season is selected. */
  get isReplaying(): boolean {
    return this.year !== currentYear;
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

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

/**
 * One reactive store shared by every Astro island on the page. Vite puts this
 * module in a single chunk, so all islands import the same instance.
 */
export const store = reactive({
  /** Selected season. Only 2026 is shown in round 2. */
  year: 2026,
  history: file.history,
  actions: file.actions,
  updatedLabel: file.updatedLabel,
  /** Source retrieval status, in file order. */
  sources: sourcesFile.sources,
  isSample: DATA_SOURCE === 'fixture',
  /** performance.now() value until which the arcs surge. */
  surgeUntil: 0,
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

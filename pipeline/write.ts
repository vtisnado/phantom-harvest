// Writes the live files. Nothing is written unless both data files pass the same parsers the page uses
// and no file holds the API key. Files are written as temp files first, then renamed.
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReportFile, SourcesFile } from '../src/data/report-types';
import { parseReportFile, parseSourcesFile } from '../src/lib/parse-report';
import type { RequestRecord } from './http';
import { redact } from './redact';

export interface RunLog {
  generatedAt: string;
  runDate: string;
  durationMs: number;
  /** Where each source ended up. */
  sources: Record<'weather' | 'market' | 'news', 'retrieved' | 'unavailable'>;
  /** Plain-words notes: fallbacks used, links missing, caps hit. */
  notes: string[];
  /** The one-day checks of the days GDELT left out of the current season's news window. */
  newsChecks?: NewsCheckLog;
  requests: RequestRecord[];
}

export interface NewsCheckLog {
  season: number;
  window: string;
  leftOutDays: string[];
  /** passed: every left-out day had no articles. none-needed: no day was left out. */
  result: 'passed' | 'none-needed' | 'article-found' | 'rate-limited' | 'volume-failed';
  detail: string;
}

export interface Outputs {
  report: ReportFile;
  sources: SourcesFile;
  runLog: RunLog;
}

export const LIVE_FILES = ['report.json', 'sources.json', 'run-log.json'] as const;

/** Throws if the output is invalid or holds a secret. Returns the three files as text. */
export function prepare(out: Outputs, extraSecrets: readonly string[] = []): Record<(typeof LIVE_FILES)[number], string> {
  parseReportFile(out.report);
  parseSourcesFile(out.sources);
  const texts = {
    'report.json': `${JSON.stringify(out.report, null, 2)}\n`,
    'sources.json': `${JSON.stringify(out.sources, null, 2)}\n`,
    // The run log is redacted on the way out, as a second line of defence.
    'run-log.json': `${redact(JSON.stringify(out.runLog, null, 2), extraSecrets)}\n`,
  };
  for (const [name, text] of Object.entries(texts)) {
    if (redact(text, extraSecrets) !== text) throw new Error(`${name} contains the API key. Nothing was written.`);
  }
  return texts;
}

/** Validates, then writes all three files. On any error, no live file is changed. */
export function writeLive(dir: string, out: Outputs, extraSecrets: readonly string[] = []): string[] {
  const texts = prepare(out, extraSecrets);
  mkdirSync(dir, { recursive: true });
  const temps: string[] = [];
  try {
    for (const name of LIVE_FILES) {
      const tmp = join(dir, `${name}.tmp`);
      writeFileSync(tmp, texts[name]);
      temps.push(tmp);
    }
  } catch (err) {
    for (const t of temps) rmSync(t, { force: true });
    throw err;
  }
  for (const name of LIVE_FILES) renameSync(join(dir, `${name}.tmp`), join(dir, name));
  return LIVE_FILES.map((n) => join(dir, n));
}

// Writes the live files. Nothing is written unless both data files pass the same parsers the page uses
// and no file holds the API key. Files are written as temp files first, then renamed.
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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
  /** What came from the GDELT history cache and what this run added to it. */
  newsCache?: { seasonsFromCache: number[]; windowsFromCache: number; added: string[] };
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

/** Validates, then writes all three files and any extra file (the GDELT cache). On any error, no file is changed. */
export function writeLive(
  dir: string,
  out: Outputs,
  extraSecrets: readonly string[] = [],
  extra: ReadonlyArray<{ path: string; text: string }> = [],
): string[] {
  const texts = prepare(out, extraSecrets);
  for (const e of extra) {
    if (redact(e.text, extraSecrets) !== e.text) throw new Error(`${e.path} contains the API key. Nothing was written.`);
  }
  const targets = [...LIVE_FILES.map((n) => ({ path: join(dir, n), text: texts[n] })), ...extra];
  mkdirSync(dir, { recursive: true });
  const temps: string[] = [];
  try {
    for (const f of targets) {
      mkdirSync(dirname(f.path), { recursive: true });
      writeFileSync(`${f.path}.tmp`, f.text);
      temps.push(`${f.path}.tmp`);
    }
  } catch (err) {
    for (const tmp of temps) rmSync(tmp, { force: true });
    throw err;
  }
  for (const f of targets) renameSync(`${f.path}.tmp`, f.path);
  return targets.map((f) => f.path);
}

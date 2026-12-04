// Used by the refresh workflow: did the data change beyond the run time?
// Compares report.json, sources.json and the GDELT history cache in the working tree with the committed
// versions, ignoring `updatedLabel` and `generatedAt`. Prints "true" or "false".
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const IGNORED = ['updatedLabel', 'generatedAt'];

/** The JSON text without the fields that change on every run. */
export function normalize(text: string): string {
  const data = JSON.parse(text) as Record<string, unknown>;
  for (const key of IGNORED) delete data[key];
  return JSON.stringify(data);
}

/** True when there is no earlier version, or the two differ beyond the ignored fields. */
export function differs(committed: string | null, current: string): boolean {
  if (committed === null) return true;
  return normalize(committed) !== normalize(current);
}

function committedText(path: string): string | null {
  try {
    return execFileSync('git', ['show', `HEAD:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = ['src/data/live/report.json', 'src/data/live/sources.json', 'pipeline/cache/gdelt-history.json'];
  const changed = files.some((f) => existsSync(f) && differs(committedText(f), readFileSync(f, 'utf8')));
  process.stdout.write(`${changed}\n`);
}

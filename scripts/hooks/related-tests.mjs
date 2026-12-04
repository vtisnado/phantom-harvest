// Agent hook "Run related tests" (.kiro/hooks/run-related-tests.json).
// Reads the hook event JSON on stdin, finds the saved TypeScript file under src/lib/ or pipeline/,
// runs only the tests related to it (vitest related), and reports the result in plain words.
// Runs inside the Docker app service, like every other command.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';

/** Appends one line to .cache/hooks.log (gitignored) so a run can be checked later. No secrets in it. */
function logLine(text) {
  try {
    mkdirSync('.cache', { recursive: true });
    appendFileSync('.cache/hooks.log', `${new Date().toISOString()} ${text.trim().replace(/\n+/g, ' | ')}\n`);
  } catch {
    // logging is best effort
  }
}

const say = (text) => {
  process.stdout.write(text);
  logLine(text);
};


const input = readFileSync(0, 'utf8');
const PATH_RE = /(?:^|\/)((?:src\/lib|pipeline)\/[^"\s]+\.ts)$/;

/** Every string value in the event JSON (or the raw text if it is not JSON). */
function strings(text) {
  try {
    const out = [];
    const walk = (v) => {
      if (typeof v === 'string') out.push(v);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(JSON.parse(text));
    return out;
  } catch {
    return text.split(/\s+/);
  }
}

const file = strings(input).map((s) => PATH_RE.exec(s)?.[1]).find((p) => p && existsSync(p));
if (!file) {
  say('Run related tests: no saved TypeScript file under src/lib/ or pipeline/ in this event, so nothing ran.\n');
  process.exit(0);
}

const run = spawnSync('npx', ['vitest', 'related', file, '--run', '--reporter=json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
let report;
try {
  report = JSON.parse(run.stdout.slice(run.stdout.indexOf('{')));
} catch {
  say(`Run related tests for ${file}: the test run did not finish (exit ${run.status}). Run "docker compose run --rm app npx vitest related ${file} --run" to see why.\n`);
  process.exit(0);
}

const files = report.testResults ?? [];
if (report.numTotalTests === 0) {
  say(`Run related tests for ${file}: no test imports this file, so nothing ran.\n`);
  process.exit(0);
}
const failed = files.flatMap((f) =>
  (f.assertionResults ?? [])
    .filter((a) => a.status === 'failed')
    .map((a) => `  - ${f.name.replace(/^\/app\//, '')}: ${a.fullName}. ${String(a.failureMessages?.[0] ?? '').split('\n')[0]}`),
);
const names = files.map((f) => f.name.replace(/^\/app\//, '')).join(', ');
if (failed.length === 0 && report.success) {
  say(`Run related tests for ${file}: all ${report.numPassedTests} tests passed in ${files.length} files (${names}).\n`);
} else {
  say(
    `Run related tests for ${file}: ${report.numFailedTests} of ${report.numTotalTests} tests failed.\n${failed.join('\n') || '  A test file could not run. Run the command by hand to see the error.'}\n`,
  );
}

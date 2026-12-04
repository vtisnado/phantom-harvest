// Agent hook "Key guard" (.kiro/hooks/key-guard.json), on Stop: when the agent finishes.
// Reads a NUL-separated list of tracked, staged and new unignored files on stdin
// (from `git ls-files -z --cached --others --exclude-standard`
// on the host; the container has no git), and scans each one for the NASS key and for strings that
// look like API keys. It reports only the file name and line number, never the matched text.
// Runs inside the Docker app service, which gets NASS_API_KEY from .env.
// Exit 0 and no output when clean. Exit 1 with the findings on stderr, which keeps the agent working.
import { appendFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';

/** Appends one line to .cache/hooks.log (gitignored) so a run can be checked later. No secrets in it. */
function logLine(text) {
  try {
    mkdirSync('.cache', { recursive: true });
    appendFileSync('.cache/hooks.log', `${new Date().toISOString()} ${text.trim().replace(/\n+/g, ' | ')}\n`);
  } catch {
    // logging is best effort
  }
}


const BINARY = /\.(png|jpe?g|gif|webp|ico|glb|woff2?|ttf|pdf|zip)$/i;

/** Patterns for strings that look like credentials. Each is named; the match itself is never shown. */
const PATTERNS = [
  ['key= query value', /[?&]key=(?!REDACTED\b)[A-Za-z0-9_-]{8,}/],
  ['API key or token assignment', /\b(?:api[_-]?key|secret|token|password)\b["']?\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i],
  // Env-file style only (start of a line), so code that sets a fake key in a test does not match.
  ['NASS_API_KEY with a value', /^\s*(?:export\s+)?NASS_API_KEY\s*=\s*\S+/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

const key = process.env.NASS_API_KEY ?? '';
const forms = key.length >= 4 ? [...new Set([key, encodeURIComponent(key)])] : [];
const files = readFileSync(0, 'utf8').split('\0').filter(Boolean);
const findings = [];
let scanned = 0;

for (const file of files) {
  if (BINARY.test(file)) continue;
  let text;
  try {
    if (!statSync(file).isFile()) continue;
    text = readFileSync(file, 'utf8');
  } catch {
    continue; // deleted in the working tree
  }
  scanned += 1;
  text.split('\n').forEach((line, i) => {
    if (forms.some((f) => line.includes(f))) findings.push(`${file}:${i + 1} (the NASS key)`);
    for (const [name, re] of PATTERNS) if (re.test(line)) findings.push(`${file}:${i + 1} (${name})`);
  });
}

if (findings.length > 0) {
  const msg =
    `Key guard: ${findings.length} possible ${findings.length === 1 ? 'secret' : 'secrets'} in ${scanned} scanned files. ` +
    `Remove them before any commit:\n${findings.map((f) => `  - ${f}`).join('\n')}\n`;
  process.stderr.write(msg);
  logLine(msg);
  process.exit(1);
}
const ok = `Key guard: no key and nothing that looks like a key in ${scanned} tracked and staged files (NASS key ${key ? 'checked' : 'not set, pattern scan only'}).`;
logLine(ok);
if (process.argv.includes('--verbose')) process.stdout.write(`${ok}\n`);

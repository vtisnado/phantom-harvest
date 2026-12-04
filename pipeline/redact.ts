// One place that removes secrets from any text leaving the process:
// logs, errors, the run log, recorded fixtures and MCP output.

const MASK = 'REDACTED';

/** Secrets to remove. The environment is read on each call, so tests can set a fake one. */
function secrets(extra: readonly string[]): string[] {
  const fromEnv = process.env.NASS_API_KEY;
  return [...extra, ...(fromEnv ? [fromEnv] : [])].filter((s) => s.length >= 4);
}

/**
 * Removes the key value (plain and URL-encoded) and any `key=` query value.
 * `extra` adds more secrets, for tests.
 */
export function redact(text: string, extra: readonly string[] = []): string {
  let out = text;
  for (const secret of secrets(extra)) {
    for (const form of new Set([secret, encodeURIComponent(secret)])) {
      out = out.split(form).join(MASK);
    }
  }
  return out.replace(/([?&;\s"'])key=[^&\s"'#]*/gi, `$1key=${MASK}`);
}

/** Deep-redacts every string in a JSON-like value. */
export function redactDeep<T>(value: T, extra: readonly string[] = []): T {
  return JSON.parse(redact(JSON.stringify(value), extra)) as T;
}

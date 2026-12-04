// The one HTTP client used by every source module.
// It paces requests per host, retries throttled replies, removes secrets from
// everything it logs or throws, and can record responses for test fixtures.
import { redact } from './redact';

export interface RequestRecord {
  /** URL with the key removed. */
  url: string;
  status: number | null;
  durationMs: number;
  /** Plain-words reason, or null when the request worked. */
  failure: string | null;
}

export interface RecordedResponse {
  url: string;
  status: number;
  body: string;
}

export interface HttpDeps {
  fetch: (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;
  /** Milliseconds, any monotonic origin. Tests pass a fake clock. */
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  /** Called with every response body, already redacted. Used to capture fixtures. */
  recorder?: (rec: RecordedResponse) => void;
}

export type FailureKind = 'network' | 'tls' | 'status' | 'throttled' | 'invalid' | 'timeout';

export class HttpError extends Error {
  constructor(
    message: string,
    readonly kind: FailureKind,
    readonly status: number | null = null,
  ) {
    super(redact(message));
    this.name = 'HttpError';
  }
}

export interface GetOptions {
  /** Waits before each retry of a throttled reply, in ms. Default: none. */
  throttleWaits?: readonly number[];
  /** Require a JSON body. */
  json?: boolean;
  timeoutMs?: number;
}

/** GDELT answers HTTP 200 with this text when it throttles. */
export const THROTTLE_PREFIX = 'Please limit requests';

/** Minimum gap between two requests to the same host, in ms. GDELT asks for one request per 5 s. We keep 10 s. */
export const MIN_GAP_MS: Readonly<Record<string, number>> = {
  'api.gdeltproject.org': 10_000,
};

export const realDeps: HttpDeps = {
  fetch: (url, init) => fetch(url, init),
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** True when the error looks like a TLS handshake or certificate failure. */
export function isTlsError(err: unknown): boolean {
  const text = (() => {
    const e = err as { code?: string; cause?: { code?: string; message?: string }; message?: string };
    return `${e?.code ?? ''} ${e?.cause?.code ?? ''} ${e?.cause?.message ?? ''} ${e?.message ?? ''}`;
  })();
  return /SSL|TLS|CERT|EPROTO|handshake/i.test(text);
}

export class HttpClient {
  readonly log: RequestRecord[] = [];
  private readonly lastSent = new Map<string, number>();

  constructor(
    private readonly deps: HttpDeps = realDeps,
    private readonly gaps: Readonly<Record<string, number>> = MIN_GAP_MS,
  ) {}

  /** Waits until at least the host's minimum gap has passed since its last request. */
  private async pace(host: string): Promise<void> {
    const gap = this.gaps[host] ?? 0;
    const last = this.lastSent.get(host);
    if (gap > 0 && last !== undefined) {
      const wait = last + gap - this.deps.now();
      if (wait > 0) await this.deps.sleep(wait);
    }
    this.lastSent.set(host, this.deps.now());
  }

  /** One GET with pacing and throttle retries. Throws `HttpError` with a plain-words message. */
  async get(url: string, opts: GetOptions = {}): Promise<{ status: number; body: string }> {
    const host = new URL(url).host;
    const waits = opts.throttleWaits ?? [];
    for (let attempt = 0; ; attempt++) {
      await this.pace(host);
      const started = this.deps.now();
      const entry: RequestRecord = { url: redact(url), status: null, durationMs: 0, failure: null };
      this.log.push(entry);
      const finish = (failure: string | null): void => {
        entry.durationMs = Math.max(0, this.deps.now() - started);
        entry.failure = failure ? redact(failure) : null;
      };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30_000);
      let res: Response;
      let body: string;
      try {
        res = await this.deps.fetch(url, { signal: controller.signal });
        body = await res.text();
      } catch (err) {
        const aborted = (err as { name?: string })?.name === 'AbortError';
        const kind: FailureKind = aborted ? 'timeout' : isTlsError(err) ? 'tls' : 'network';
        const reason = aborted ? 'the request timed out' : kind === 'tls' ? 'the secure connection failed' : 'could not connect';
        finish(reason);
        throw new HttpError(`${host}: ${reason}`, kind);
      } finally {
        clearTimeout(timer);
      }
      entry.status = res.status;
      this.deps.recorder?.({ url: redact(url), status: res.status, body: redact(body) });

      if (body.startsWith(THROTTLE_PREFIX)) {
        finish('the source asked us to slow down');
        if (attempt < waits.length) {
          await this.deps.sleep(waits[attempt]);
          continue;
        }
        throw new HttpError(`${host}: the source kept asking us to slow down`, 'throttled', res.status);
      }
      if (!res.ok) {
        finish(`HTTP ${res.status}`);
        throw new HttpError(`${host}: HTTP ${res.status}`, 'status', res.status);
      }
      if (opts.json) {
        try {
          JSON.parse(body);
        } catch {
          finish('the reply was not JSON');
          throw new HttpError(`${host}: the reply was not JSON`, 'invalid', res.status);
        }
      }
      finish(null);
      return { status: res.status, body };
    }
  }
}

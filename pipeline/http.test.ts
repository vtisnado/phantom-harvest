import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { HttpClient, HttpError, THROTTLE_PREFIX, type HttpDeps } from './http';

/** Fake clock: sleeping moves time forward, requests take 50 ms. */
function fake(replies: Array<{ status?: number; body: string } | 'fail'>) {
  let t = 1_000_000;
  const sent: Array<{ at: number; url: string }> = [];
  let i = 0;
  const deps: HttpDeps = {
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
    fetch: async (url) => {
      sent.push({ at: t, url });
      t += 50;
      const r = replies[Math.min(i++, replies.length - 1)];
      if (r === 'fail') throw new Error('connect ECONNREFUSED');
      return new Response(r.body, { status: r.status ?? 200 });
    },
  };
  return { deps, sent };
}

const GDELT = 'https://api.gdeltproject.org/api/v2/doc/doc?query=corn';

describe('HttpClient', () => {
  it('returns the body of a good reply and logs the request', async () => {
    const { deps } = fake([{ body: '{"a":1}' }]);
    const http = new HttpClient(deps);
    const res = await http.get('https://example.test/x?key=SECRET1&y=2', { json: true });
    expect(res.body).toBe('{"a":1}');
    expect(http.log[0].url).toBe('https://example.test/x?key=REDACTED&y=2');
    expect(http.log[0].failure).toBeNull();
  });

  it('retries a throttled reply after 20, 40 and 80 seconds', async () => {
    const { deps, sent } = fake([
      { body: `${THROTTLE_PREFIX} to one every 5 seconds` },
      { body: `${THROTTLE_PREFIX} to one every 5 seconds` },
      { body: `${THROTTLE_PREFIX} to one every 5 seconds` },
      { body: '{"ok":true}' },
    ]);
    const http = new HttpClient(deps);
    const res = await http.get(GDELT, { json: true, throttleWaits: [20_000, 40_000, 80_000] });
    expect(res.body).toBe('{"ok":true}');
    expect(sent).toHaveLength(4);
    expect(sent[1].at - sent[0].at).toBeGreaterThanOrEqual(20_000);
    expect(sent[2].at - sent[1].at).toBeGreaterThanOrEqual(40_000);
    expect(sent[3].at - sent[2].at).toBeGreaterThanOrEqual(80_000);
  });

  it('gives up with a plain message when throttling continues', async () => {
    const { deps } = fake([{ body: THROTTLE_PREFIX }]);
    const http = new HttpClient(deps);
    await expect(http.get(GDELT, { throttleWaits: [1, 1, 1] })).rejects.toMatchObject({ kind: 'throttled' });
    expect(http.log).toHaveLength(4);
  });

  it('rejects a body that is not JSON', async () => {
    const { deps } = fake([{ body: 'Invalid query start date.' }]);
    const http = new HttpClient(deps);
    await expect(http.get(GDELT, { json: true })).rejects.toMatchObject({ kind: 'invalid' });
  });

  it('reports a failed connection without the key', async () => {
    const { deps } = fake(['fail']);
    const http = new HttpClient(deps);
    const err = await http.get('https://example.test/?key=SECRET1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).message).not.toContain('SECRET1');
    expect(http.log[0].failure).toBe('could not connect');
  });

  it('reports a bad status', async () => {
    const { deps } = fake([{ status: 401, body: 'unauthorized' }]);
    const http = new HttpClient(deps);
    await expect(http.get('https://example.test/')).rejects.toMatchObject({ kind: 'status', status: 401 });
  });

  it('never sends two GDELT requests less than 10 seconds apart', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom('ok', 'throttle', 'fail', 'bad'), { minLength: 1, maxLength: 12 }),
        async (kinds) => {
          const replies = kinds.map((k) =>
            k === 'ok' ? { body: '{"a":1}' } : k === 'throttle' ? { body: THROTTLE_PREFIX } : k === 'bad' ? { status: 500, body: 'x' } : ('fail' as const),
          );
          const { deps, sent } = fake(replies);
          const http = new HttpClient(deps);
          for (let n = 0; n < kinds.length; n++) {
            await http.get(`${GDELT}&n=${n}`, { json: true, throttleWaits: [20_000, 40_000, 80_000] }).catch(() => undefined);
          }
          for (let n = 1; n < sent.length; n++) {
            expect(sent[n].at - sent[n - 1].at).toBeGreaterThanOrEqual(10_000);
          }
        },
      ),
      { numRuns: 60 },
    );
  });
});

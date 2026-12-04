import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { redact, redactDeep } from './redact';

describe('redact', () => {
  it('removes a key= query value', () => {
    expect(redact('https://x.test/api?key=abc123&year=2020')).toBe('https://x.test/api?key=REDACTED&year=2020');
  });

  it('removes the key from the environment', () => {
    process.env.NASS_API_KEY = 'FAKE-ENV-KEY-9999';
    try {
      expect(redact('failed with FAKE-ENV-KEY-9999 inside')).not.toContain('FAKE-ENV-KEY-9999');
    } finally {
      delete process.env.NASS_API_KEY;
    }
  });

  it('removes a key in plain and URL-encoded form', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z0-9]{12,24}$/), fc.stringMatching(/^[ a-z]{0,10}$/), (key, pad) => {
        const out = redact(`${pad}${key}${pad} ${encodeURIComponent(key)}`, [key]);
        expect(out).not.toContain(key);
      }),
    );
  });

  it('removes the key from nested values', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z0-9]{12,24}$/), (key) => {
        const out = redactDeep({ url: `https://x.test/?key=${key}`, nested: [`token ${key}`] }, [key]);
        expect(JSON.stringify(out)).not.toContain(key);
      }),
    );
  });
});

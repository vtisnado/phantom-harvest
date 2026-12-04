import { describe, expect, it } from 'vitest';
import { differs } from './data-changed';

const file = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ updatedLabel: 'Dec 3, 2026 · 6:00 AM', generatedAt: '2026-12-03T12:00:00.000Z', seasons: [{ year: 2026, score: 60 }], ...over });

describe('differs', () => {
  it('is false when only the run time changed', () => {
    expect(differs(file(), file({ updatedLabel: 'Dec 3, 2026 · 12:00 PM', generatedAt: '2026-12-03T18:00:00.000Z' }))).toBe(false);
  });
  it('is true when a value changed', () => {
    expect(differs(file(), file({ seasons: [{ year: 2026, score: 61 }] }))).toBe(true);
  });
  it('is true when there is no committed version', () => {
    expect(differs(null, file())).toBe(true);
  });
  it('treats sources.json (no time fields) normally', () => {
    expect(differs('{"sources":[1]}', '{"sources":[1]}')).toBe(false);
    expect(differs('{"sources":[1]}', '{"sources":[2]}')).toBe(true);
  });
});

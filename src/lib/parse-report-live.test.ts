import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/seasons.sample.json';
import { parseReportFile, ReportParseError } from './parse-report';

const clone = () => structuredClone(fixture) as any;

function pathOf(mutate: (d: any) => void): string {
  const d = clone();
  mutate(d);
  try {
    parseReportFile(d);
  } catch (e) {
    expect(e).toBeInstanceOf(ReportParseError);
    return (e as ReportParseError).path;
  }
  throw new Error('expected parseReportFile to throw');
}

describe('news can be null', () => {
  it('accepts null news for a season', () => {
    const d = clone();
    d.seasons[0].news = null;
    expect(parseReportFile(d).seasons[0].news).toBeNull();
  });
  it('still rejects a missing news field', () => {
    expect(pathOf((d) => delete d.seasons[0].news)).toBe('seasons[0].news');
  });
  it('still checks the news zone when news is present', () => {
    expect(pathOf((d) => (d.seasons[0].news.zone = d.seasons[0].news.zone === 'low' ? 'high' : 'low'))).toBe('seasons[0].news.zone');
  });
});

describe('per-season history', () => {
  const history = (d: any) => structuredClone(d.history);

  it('accepts a history that includes the season year', () => {
    const d = clone();
    d.seasons[1].history = history(d);
    expect(() => parseReportFile(d)).not.toThrow();
  });
  it('checks lengths with the same rules as the top level', () => {
    expect(pathOf((d) => ((d.seasons[1].history = history(d)), d.seasons[1].history.rain.pop()))).toBe('seasons[1].history.rain');
  });
  it('rejects a history without the season year', () => {
    expect(
      pathOf((d) => {
        d.seasons[1].history = history(d);
        d.seasons[1].history.years = d.seasons[1].history.years.map((y: number) => y + 100);
      }),
    ).toBe('seasons[1].history.years');
  });
  it('keeps a null entry as null', () => {
    const d = clone();
    d.seasons[1].history = history(d);
    d.seasons[1].history.price[0] = null;
    expect(parseReportFile(d).seasons[1].history!.price[0]).toBeNull();
  });
});

describe('observation links', () => {
  const link = { title: 'Derecho flattens Iowa corn', url: 'https://example.com/a' };

  it('accepts up to 3 http or https links', () => {
    const d = clone();
    d.seasons[0].observations[0].links = [link, { ...link, url: 'http://example.com/b' }, link];
    expect(() => parseReportFile(d)).not.toThrow();
  });
  it('rejects a fourth link', () => {
    expect(pathOf((d) => (d.seasons[0].observations[0].links = [link, link, link, link]))).toBe('seasons[0].observations[0].links');
  });
  it('rejects a url that is not http or https', () => {
    expect(pathOf((d) => (d.seasons[0].observations[0].links = [{ ...link, url: 'javascript:alert(1)' }]))).toBe(
      'seasons[0].observations[0].links[0].url',
    );
  });
  it('rejects a link without a title', () => {
    expect(pathOf((d) => (d.seasons[0].observations[0].links = [{ url: link.url }]))).toBe('seasons[0].observations[0].links[0].title');
  });
});

describe('generatedAt', () => {
  it('accepts an ISO time and rejects other text', () => {
    const d = clone();
    d.generatedAt = '2026-12-03T12:00:00.000Z';
    expect(parseReportFile(d).generatedAt).toBe('2026-12-03T12:00:00.000Z');
    expect(pathOf((x) => (x.generatedAt = 'yesterday'))).toBe('generatedAt');
  });
  it('is optional', () => {
    expect(parseReportFile(clone()).generatedAt).toBeUndefined();
  });
});

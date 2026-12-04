import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/seasons.sample.json';
import sourcesFixture from '../fixtures/sources.sample.json';
import { parseReportFile, parseSourcesFile, ReportParseError } from './parse-report';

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

describe('fixture', () => {
  const file = parseReportFile(fixture);

  it('parses into a ReportFile with 5 seasons', () => {
    expect(file.seasons.map((s) => s.year)).toEqual([2012, 2016, 2019, 2020, 2026]);
  });

  it('gives every season exactly 4 observations, each with a source and a citation', () => {
    for (const s of file.seasons) {
      expect(s.observations).toHaveLength(4);
      for (const o of s.observations) {
        expect(['weather', 'market', 'news']).toContain(o.source);
        expect(o.citation.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the missing yield value as null', () => {
    const i = file.history.years.indexOf(2021);
    expect(file.history.yield[i]).toBeNull();
  });

  it('has history from 2012 to 2026 and 4 actions', () => {
    expect(file.history.years[0]).toBe(2012);
    expect(file.history.years.at(-1)).toBe(2026);
    expect(file.actions).toHaveLength(4);
  });
});

describe('parseReportFile errors name the field path', () => {
  it('missing field', () => {
    expect(pathOf((d) => delete d.updatedLabel)).toBe('updatedLabel');
  });
  it('score out of range', () => {
    expect(pathOf((d) => (d.seasons[0].risk.score = 140))).toBe('seasons[0].risk.score');
  });
  it('zone that does not match the value', () => {
    expect(pathOf((d) => (d.seasons[4].soil.zone = 'low'))).toBe('seasons[4].soil.zone');
  });
  it('unknown source', () => {
    expect(pathOf((d) => (d.seasons[1].observations[2].source = 'radio'))).toBe(
      'seasons[1].observations[2].source',
    );
  });
  it('empty citation', () => {
    expect(pathOf((d) => (d.seasons[2].observations[0].citation = '  '))).toBe(
      'seasons[2].observations[0].citation',
    );
  });
  it('history length mismatch', () => {
    expect(pathOf((d) => d.history.rain.pop())).toBe('history.rain');
  });
  it('non-number history entry that is not null', () => {
    expect(pathOf((d) => (d.history.price[3] = '4.2'))).toBe('history.price[3]');
  });
  it('duplicate year', () => {
    expect(pathOf((d) => (d.seasons[1].year = d.seasons[0].year))).toBe('seasons[1].year');
  });
  it('input that is not an object', () => {
    expect(() => parseReportFile(null)).toThrow(ReportParseError);
  });
});

describe('season year must have a bar in the history', () => {
  it('throws with the field path when a season year is not in history.years', () => {
    expect(pathOf((d) => (d.seasons[2].year = 2001))).toBe('seasons[2].year');
  });
});

describe('sources fixture', () => {
  const cloneSources = () => structuredClone(sourcesFixture) as any;

  function sourcesPathOf(mutate: (d: any) => void): string {
    const d = cloneSources();
    mutate(d);
    try {
      parseSourcesFile(d);
    } catch (e) {
      expect(e).toBeInstanceOf(ReportParseError);
      return (e as ReportParseError).path;
    }
    throw new Error('expected parseSourcesFile to throw');
  }

  it('parses into 3 sources in the order weather, market, news, all retrieved', () => {
    const file = parseSourcesFile(sourcesFixture);
    expect(file.sources.map((x) => x.id)).toEqual(['weather', 'market', 'news']);
    expect(file.sources.every((x) => x.status === 'retrieved')).toBe(true);
  });

  it('throws with the field path for a bad id', () => {
    expect(sourcesPathOf((d) => (d.sources[1].id = 'radio'))).toBe('sources[1].id');
  });

  it('throws with the field path for a duplicate id', () => {
    expect(sourcesPathOf((d) => (d.sources[2].id = 'weather'))).toBe('sources[2].id');
  });

  it('names the problem in the message', () => {
    const d = cloneSources();
    d.sources[2].id = 'weather';
    expect(() => parseSourcesFile(d)).toThrow('sources[2].id: duplicate id "weather"');
  });

  it('throws for a bad status', () => {
    expect(sourcesPathOf((d) => (d.sources[0].status = 'ok'))).toBe('sources[0].status');
  });

  it('accepts an optional detail and rejects an empty one', () => {
    expect(sourcesPathOf((d) => (d.sources[2].detail = ''))).toBe('sources[2].detail');
  });

  it('throws for empty text fields', () => {
    expect(sourcesPathOf((d) => (d.sources[0].endpoint = ''))).toBe('sources[0].endpoint');
    expect(sourcesPathOf((d) => (d.sources[1].name = ' '))).toBe('sources[1].name');
    expect(sourcesPathOf((d) => delete d.sources[2].provides)).toBe('sources[2].provides');
  });

  it('throws for an empty list and for input that is not an object', () => {
    expect(sourcesPathOf((d) => (d.sources = []))).toBe('sources');
    expect(() => parseSourcesFile(null)).toThrow(ReportParseError);
  });
});

describe('exactly one "now" season', () => {
  it('rejects a file with no now season, with the field path', () => {
    expect(pathOf((d) => (d.seasons[4].tone = 'warn'))).toBe('seasons');
  });

  it('rejects a file with two now seasons, with the field path', () => {
    expect(pathOf((d) => (d.seasons[0].tone = 'now'))).toBe('seasons');
  });

  it('names the count in the message', () => {
    const d = clone();
    d.seasons[0].tone = 'now';
    expect(() => parseReportFile(d)).toThrow('found 2');
  });
});
